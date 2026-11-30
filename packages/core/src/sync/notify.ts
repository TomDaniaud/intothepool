/**
 * Notifications des nageurs suivis, à chaque passage de synchro, de l'engagement à l'archivage :
 *
 * avant    engagé · programme publié · veille (18 h – 22 h, la veille du premier jour)
 * pendant  séries publiées · nage bientôt · résultat (record, podium, disqualification) ·
 *          qualifié en finale · finale composée · bilan de la journée
 * après    résultats officiels (compétition archivée)
 *
 * Chaque type se désactive dans le compte (types.ts). Seuls les nageurs suivis par un compte
 * qui a activé les notifications coûtent des requêtes, dans la limite d'un budget à part :
 * compétitions en cours d'abord, puis veille, puis programme. L'engagement et les résultats
 * officiels se lisent en base, sans requête.
 */

import {
  isFfnError,
  type LiveFfnClient,
  type Result,
  type ResultsPage,
  type SwimmerEntry,
} from "@intothepool/ffn";
import {
  laterRounds,
  parseCategory,
  parseRound,
  roundsForQualification,
} from "@intothepool/ffn/pure";
import { and, eq, gte, lte, or, sql } from "drizzle-orm";
import { getNotificationSettings } from "../accounts";
import {
  capitalizePlace,
  isFinal,
  isPodium,
  previousBest,
  type RaceRecord,
} from "../analysis/moments";
import type { Database } from "../db/client";
import {
  competitionSwimmers,
  competitions,
  events,
  follows,
  pushSubscriptions,
  results,
  swimmers,
} from "../db/schema";
import { type EventSummary, getCompetitionEvents, matchEntryToEvent } from "../events";
import { type Candidate, composeMessages } from "../notifications/compose";
import {
  type NotificationType,
  notificationEnabled,
  resolveNotifications,
  resolveSelfNotifications,
} from "../notifications/types";
import { deliver, type PushSender, reserveKeys, sentKeys } from "../push";
import { getStoredHistory, getSwimmerRaces } from "../races";
import { getSwimmerResults } from "../swimmers";
import { parisDateTime } from "./dates";
import { roundKey } from "./rounds";
import { storeResultGroups } from "./sync";

/** Fenêtre de « nage bientôt » : un peu plus qu'un intervalle entre deux passages */
export const SOON_WINDOW_MS = 75 * 60 * 1000;
/** Un résultat n'est plus annoncé au-delà de 3 h après le départ */
const RESULT_WINDOW_MS = 3 * 60 * 60 * 1000;
/** Un engagement n'est annoncé que s'il vient d'apparaître (pas tout l'historique) */
const ENGAGED_WINDOW_MS = 72 * 3600 * 1000;
/** Les résultats officiels sont annoncés dans les 2 jours qui suivent l'archivage */
const OFFICIAL_WINDOW_MS = 48 * 3600 * 1000;
/** Programme et veille : seulement pour les compétitions des deux semaines à venir */
const UPCOMING_DAYS = 14;
/** Bilan de la journée : à partir de 18 h, 45 min après le départ de sa dernière course */
const RECAP_HOUR = 18;
const RECAP_DELAY_MS = 45 * 60 * 1000;

export interface NotifyReport {
  swimmers: number;
  sent: number;
  requests: number;
  skipped: number;
  /** Mode à blanc : messages qui seraient partis (rien n'est envoyé ni marqué comme envoyé) */
  preview?: Array<{ userId: string; title: string; body: string; url: string }>;
}

const pad = (n: number) => String(n).padStart(2, "0");
export function formatCs(cs: number): string {
  const m = Math.floor(cs / 6000);
  const s = Math.floor((cs % 6000) / 100);
  const c = cs % 100;
  return m > 0 ? `${m}:${pad(s)}.${pad(c)}` : `${s}.${pad(c)}`;
}
const clock = (d: Date) =>
  new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })
    .format(d)
    .replace(":", "h")
    .replace(/^0/, "");
const weekday = (d: Date) =>
  new Intl.DateTimeFormat("fr-FR", { weekday: "long", timeZone: "Europe/Paris" }).format(d);
/** Heure de Paris, 0 à 23 (en-GB : « 09 », alors que fr-FR écrit « 09 h ») */
export const parisHour = (d: Date) =>
  Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      hour12: false,
      timeZone: "Europe/Paris",
    }).format(d),
  ) % 24;
const parisDay = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(d);
const STROKES: Record<string, string> = {
  NL: "Nage libre",
  DOS: "Dos",
  BRASSE: "Brasse",
  PAP: "Papillon",
  "4N": "4 Nages",
};
const cap = (w: string) => w.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (m) => m.toUpperCase());
const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;
const accord = (gender: string | null, m: string, f: string) => (gender === "F" ? f : m);
const ordinal = (rank: number, gender: string | null) =>
  rank === 1 ? accord(gender, "1er", "1re") : `${rank}e`;
function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

interface Pair {
  competitionId: string;
  competitionName: string;
  /** Lieu, sinon nom : « Romans-sur-Isère » */
  place: string;
  status: "active" | "frozen" | "removed";
  startDate: string;
  endDate: string | null;
  poolSize: number | null;
  frozenAt: Date | null;
  iuf: string;
  name: string;
  gender: string | null;
  birthYear: number | null;
  /** Comptes qui suivent le nageur, avec la date du suivi */
  users: Array<{ id: string; since: Date }>;
  engagedAt: Date;
}

interface Line {
  entry: SwimmerEntry;
  event: EventSummary | null;
  at: Date | null;
  race: string;
  stage: number;
}

export async function notifyFollowers(
  deps: { db: Database; liveffn: LiveFfnClient; log?: (m: string) => void },
  send: PushSender,
  {
    maxRequests = 30,
    now = new Date(),
    dryRun = false,
    everyType = false,
  }: {
    maxRequests?: number;
    now?: Date;
    /** Aperçu sans envoi : tous les comptes qui suivent, abonnés ou non, rien n'est marqué */
    dryRun?: boolean;
    /** Aperçu : tous les types activés, quel que soit le réglage des comptes */
    everyType?: boolean;
  } = {},
): Promise<NotifyReport> {
  const { db, liveffn } = deps;
  const today = parisDay(now);
  const tomorrow = addDays(today, 1);
  const hour = parisHour(now);
  const report: NotifyReport = { swimmers: 0, sent: 0, requests: 0, skipped: 0 };

  // Nageurs suivis par un compte abonné, engagés dans une compétition proche, en cours
  // ou archivée depuis peu
  const rows = await db
    .select({
      competitionId: competitions.id,
      competitionName: competitions.name,
      location: competitions.location,
      status: competitions.status,
      startDate: competitions.startDate,
      endDate: competitions.endDate,
      poolSize: competitions.poolSize,
      frozenAt: competitions.frozenAt,
      iuf: swimmers.iuf,
      firstName: swimmers.firstName,
      gender: swimmers.gender,
      birthYear: swimmers.birthYear,
      userId: follows.userId,
      followedAt: follows.createdAt,
      engagedAt: competitionSwimmers.createdAt,
    })
    .from(follows)
    .innerJoin(swimmers, eq(swimmers.iuf, follows.swimmerIuf))
    .innerJoin(competitionSwimmers, eq(competitionSwimmers.swimmerIuf, follows.swimmerIuf))
    .innerJoin(competitions, eq(competitions.id, competitionSwimmers.competitionId))
    .where(
      and(
        dryRun
          ? sql`true`
          : sql`exists (select 1 from ${pushSubscriptions} where ${pushSubscriptions.userId} = ${follows.userId})`,
        // Nageur coupé dans Mes nageurs : suivi gardé, aucune notification
        eq(follows.muted, false),
        sql`${swimmers.hiddenAt} is null`,
        or(
          and(
            eq(competitions.status, "active"),
            lte(competitions.startDate, addDays(today, UPCOMING_DAYS)),
            gte(sql`coalesce(${competitions.endDate}, ${competitions.startDate})`, today),
          ),
          and(
            eq(competitions.status, "frozen"),
            gte(competitions.frozenAt, new Date(now.getTime() - OFFICIAL_WINDOW_MS)),
          ),
        ),
      ),
    );

  const pairs = new Map<string, Pair>();
  for (const r of rows) {
    const key = `${r.competitionId}/${r.iuf}`;
    const pair = pairs.get(key) ?? {
      competitionId: r.competitionId,
      competitionName: r.competitionName,
      place: r.location ? capitalizePlace(r.location) : r.competitionName,
      status: r.status,
      startDate: r.startDate,
      endDate: r.endDate,
      poolSize: r.poolSize,
      frozenAt: r.frozenAt,
      iuf: r.iuf,
      name: cap(r.firstName),
      gender: r.gender,
      birthYear: r.birthYear,
      users: [],
      engagedAt: r.engagedAt,
    };
    pair.users.push({ id: r.userId, since: r.followedAt });
    pairs.set(key, pair);
  }
  if (pairs.size === 0) return report;

  const allUsers = [...new Set(rows.map((r) => r.userId))];
  const settings = await getNotificationSettings(db, allUsers);
  if (everyType && dryRun) {
    for (const id of allUsers) {
      settings.set(id, {
        followed: resolveNotifications("swimmer", {}),
        self: resolveSelfNotifications({}),
        swimmerIuf: null,
      });
    }
  }
  const wants = (pair: Pair, type: NotificationType) =>
    pair.users
      .map((u) => u.id)
      .filter((id) => notificationEnabled(settings.get(id), pair.iuf, type));

  // Clés déjà envoyées : évite de relire LiveFFN pour un programme ou une veille déjà annoncés
  const sent = await sentKeys(
    db,
    [...pairs.values()].flatMap((p) => [
      `programme:${p.competitionId}:${p.iuf}`,
      `eve:${p.competitionId}:${p.iuf}`,
    ]),
  );
  const pending = (users: string[], key: string) => users.filter((u) => !sent.has(`${u}|${key}`));

  // Compétitions dont le programme (horaires) est connu
  const programmeKnown = new Set(
    (
      await db
        .selectDistinct({ id: events.competitionId })
        .from(events)
        .where(
          and(
            sql`${events.startsAt} is not null`,
            sql`${events.competitionId} in ${[...new Set([...pairs.values()].map((p) => p.competitionId))]}`,
          ),
        )
    ).map((r) => r.id),
  );

  const candidates: Candidate[] = [];
  const eventsByCompetition = new Map<string, EventSummary[]>();
  const pageByEvent = new Map<string, ResultsPage | null>();
  const budgetLeft = () => report.requests < maxRequests;

  const competitionEvents = async (id: string) => {
    let list = eventsByCompetition.get(id);
    if (!list) {
      list = await getCompetitionEvents(db, id);
      eventsByCompetition.set(id, list);
    }
    return list;
  };

  // Compétitions en cours d'abord, puis veille, puis programme
  const ongoing = (p: Pair) => p.startDate <= today && (p.endDate ?? p.startDate) >= today;
  const order = (p: Pair) =>
    p.status === "frozen" ? 0 : ongoing(p) ? 1 : p.startDate === tomorrow ? 2 : 3;
  const sorted = [...pairs.values()].sort((a, b) => order(a) - order(b));

  for (const pair of sorted) {
    const swimmerUrl = `/nageur/${pair.iuf}/${pair.competitionId}`;
    const listUrl = "/mes-nageurs";

    // Résultats officiels : en base, sans requête
    if (pair.status === "frozen") {
      if (wants(pair, "official").length === 0) continue;
      const summary = await competitionSummary(db, pair);
      if (!summary) continue;
      candidates.push({
        type: "official",
        key: `official:${pair.competitionId}:${pair.iuf}`,
        users: pair.users.map((u) => u.id),
        iuf: pair.iuf,
        name: pair.name,
        competitionId: pair.competitionId,
        title: `${pair.name} · résultats officiels`,
        body: `${pair.place} : ${summary}`,
        url: swimmerUrl,
        group: {
          key: pair.competitionId,
          title: () => `${pair.place} · résultats officiels`,
          line: `${pair.name} : ${summary}`,
          url: listUrl,
        },
      });
      continue;
    }

    // Engagé : la ligne d'index vient d'apparaître, après le début du suivi
    const recent = now.getTime() - pair.engagedAt.getTime() <= ENGAGED_WINDOW_MS;
    const engagedUsers = pair.users
      .filter((u) => recent && pair.engagedAt >= u.since && pair.startDate >= today)
      .map((u) => u.id);
    if (engagedUsers.length > 0) {
      const dates =
        pair.endDate && pair.endDate !== pair.startDate
          ? `du ${shortDate(pair.startDate)} au ${shortDate(pair.endDate)}`
          : `le ${shortDate(pair.startDate)}`;
      const line = `${pair.name} est ${accord(pair.gender, "engagé", "engagée")}`;
      candidates.push({
        type: "engaged",
        key: `engaged:${pair.competitionId}:${pair.iuf}`,
        users: engagedUsers,
        iuf: pair.iuf,
        name: pair.name,
        competitionId: pair.competitionId,
        title: `${line} à ${pair.place}`,
        body: `${pair.competitionName}, ${dates}`,
        url: swimmerUrl,
        group: {
          key: pair.competitionId,
          title: (names) => `Engagés à ${pair.place} : ${names}`,
          line: `${pair.competitionName}, ${dates}`,
          url: listUrl,
        },
      });
    }

    // Faut-il lire les engagements du nageur sur LiveFFN ?
    const isOngoing = ongoing(pair);
    const programmeKey = `programme:${pair.competitionId}:${pair.iuf}`;
    const eveKey = `eve:${pair.competitionId}:${pair.iuf}`;
    const needProgramme =
      !isOngoing &&
      programmeKnown.has(pair.competitionId) &&
      pending(wants(pair, "programme"), programmeKey).length > 0;
    const needEve =
      pair.startDate === tomorrow &&
      hour >= RECAP_HOUR &&
      hour < 22 &&
      pending(wants(pair, "eve"), eveKey).length > 0;
    if (!isOngoing && !needProgramme && !needEve) continue;
    if (!budgetLeft()) {
      report.skipped++;
      continue;
    }

    report.swimmers++;
    let entries: SwimmerEntry[];
    try {
      report.requests++;
      entries = (
        await liveffn.getSwimmerEntries(pair.competitionId, pair.iuf, {
          year: Number(pair.startDate.slice(0, 4)),
        })
      ).entries;
    } catch (error) {
      if (isFfnError(error) && error.code === "BLOCKED") throw error;
      continue;
    }
    const compEvents = await competitionEvents(pair.competitionId);
    const lines: Line[] = entries
      .map((entry) => {
        const event = matchEntryToEvent(
          { race: entry.race, at: parisDateTime(entry.date, entry.time) },
          compEvents,
        );
        return {
          entry,
          event,
          at: event?.startsAt ?? parisDateTime(entry.date, entry.time),
          race: entry.race
            ? `${entry.race.relayLegs ? "Relais " : ""}${entry.race.distance} ${STROKES[entry.race.stroke] ?? entry.race.stroke}`
            : entry.label,
          stage: event?.roundInfo?.stage ?? 1,
        };
      })
      .filter((l) => l.at !== null)
      .sort((a, b) => (a.at?.getTime() ?? 0) - (b.at?.getTime() ?? 0));
    if (lines.length === 0) continue;

    // Programme publié
    if (needProgramme) {
      const first = lines[0] as Line & { at: Date };
      const days = [...new Set(lines.map((l) => parisDay(l.at as Date)))];
      const summary = `${plural(lines.length, "course")}${
        days.length > 1 ? ` sur ${days.length} jours` : ""
      }, première ${weekday(first.at)} à ${clock(first.at)} (${first.race})`;
      candidates.push({
        type: "programme",
        key: programmeKey,
        users: pending(wants(pair, "programme"), programmeKey),
        iuf: pair.iuf,
        name: pair.name,
        competitionId: pair.competitionId,
        title: `${pair.name} · programme de ${pair.place}`,
        body: cap(summary.slice(0, 1)) + summary.slice(1),
        url: swimmerUrl,
        group: {
          key: pair.competitionId,
          title: () => `Programme publié · ${pair.place}`,
          line: `${pair.name} : ${summary}`,
          url: listUrl,
        },
      });
    }

    // Veille du premier jour
    if (needEve) {
      const day = lines.filter((l) => parisDay(l.at as Date) === pair.startDate);
      if (day.length > 0) {
        const list = day.map((l) => `${l.race} ${clock(l.at as Date)}`).join(" · ");
        candidates.push({
          type: "eve",
          key: eveKey,
          users: pending(wants(pair, "eve"), eveKey),
          iuf: pair.iuf,
          name: pair.name,
          competitionId: pair.competitionId,
          title: `Demain à ${pair.place} : ${pair.name}`,
          body: list,
          url: swimmerUrl,
          group: {
            key: pair.competitionId,
            title: () => `Demain à ${pair.place}`,
            line: `${pair.name} : ${list}`,
            url: listUrl,
          },
        });
      }
    }

    if (!isOngoing) continue;

    const users = pair.users.map((u) => u.id);
    const base = {
      users,
      iuf: pair.iuf,
      name: pair.name,
      competitionId: pair.competitionId,
      url: swimmerUrl,
    };
    let races: RaceRecord[] | null = null;
    const swimmerRaces = async () => {
      races ??= await getSwimmerRaces(db, pair.iuf);
      return races;
    };

    for (const l of lines) {
      const at = l.at as Date;
      const { entry, event } = l;
      const wait = at.getTime() - now.getTime();
      const lineKey = `${pair.competitionId}:${pair.iuf}:${entry.label}:${entry.date}T${entry.time}`;
      const where = [
        entry.heat ? `série ${entry.heat}` : null,
        entry.lane ? `couloir ${entry.lane}` : null,
      ]
        .filter(Boolean)
        .join(", ");

      // Nage bientôt (prend le pas sur « séries publiées » et « finale composée »)
      if (wait > 0 && wait <= SOON_WINDOW_MS) {
        const detail = [l.race, event?.round, where || null].filter(Boolean).join(" · ");
        candidates.push({
          ...base,
          type: "soon",
          key: `soon:${lineKey}`,
          title: `${pair.name} nage à ${clock(at)}`,
          body: detail,
          group: {
            key: `${pair.competitionId}|${at.getTime()}`,
            title: (names) => `${names} nagent à ${clock(at)}`,
            line: `${pair.name} : ${detail}`,
            url: listUrl,
          },
        });
        continue;
      }

      // Composition connue : séries (premier tour) ou finale
      if (wait > 0 && entry.lane) {
        const finalRound = l.stage > 1;
        const when = `${parisDay(at) === today ? "" : `${weekday(at)} `}${clock(at)}`;
        candidates.push({
          ...base,
          type: finalRound ? "finalLane" : "heats",
          key: `${finalRound ? "final" : "heats"}:${lineKey}`,
          title: finalRound
            ? `${pair.name} · ${event?.round ?? "finale"}, couloir ${entry.lane}`
            : `${pair.name} · ${where}`,
          body: `${l.race}${finalRound ? "" : event?.round ? ` · ${event.round}` : ""} · ${when}`,
          group: {
            key: `${pair.competitionId}|${finalRound ? "final" : "heats"}`,
            title: () =>
              finalRound ? `Finales composées · ${pair.place}` : `Séries publiées · ${pair.place}`,
            line: `${pair.name} : ${l.race}${finalRound ? ` ${event?.round ?? ""}` : ""} · ${
              finalRound ? `couloir ${entry.lane}` : where
            } · ${when}`,
            url: listUrl,
          },
        });
        continue;
      }

      // Résultat, puis qualification
      if (wait > 0 || -wait > RESULT_WINDOW_MS || !event || entry.relayLeg) continue;
      let page = pageByEvent.get(event.id);
      if (page === undefined) {
        if (!budgetLeft()) continue;
        report.requests++;
        page = await loadResults(db, liveffn, event).catch((error) => {
          if (isFfnError(error) && error.code === "BLOCKED") throw error;
          return null;
        });
        pageByEvent.set(event.id, page);
        // Les résultats lus sont gardés en base (provisoires jusqu'à l'archivage)
        if (page) {
          await storeResultGroups(
            db,
            pair.competitionId,
            page.groups.map((group) => ({ eventId: page?.eventId ?? "", group })),
            "groups",
          ).catch(() => undefined);
          races = null;
        }
      }
      const group = page ? findGroup(page, event) : null;
      const mine = group?.results.find((r) => r.swimmer.iuf === pair.iuf);
      if (!mine) continue;
      const result = await describeResult(db, pair, l, mine, compEvents, await swimmerRaces());
      candidates.push({
        ...base,
        type: "result",
        key: `result:${event.id}:${pair.iuf}`,
        title: result.title,
        body: result.body,
        url: result.url,
      });

      if (mine.qualification) {
        const age = pair.birthYear ? Number(pair.startDate.slice(0, 4)) - pair.birthYear : null;
        const target = roundsForQualification(event, compEvents, mine.qualification, age)[0];
        if (target) {
          candidates.push({
            ...base,
            type: "qualified",
            key: `qualified:${event.id}:${pair.iuf}`,
            title: `${pair.name} ${accord(pair.gender, "qualifié", "qualifiée")} en ${lowerFirst(target.round ?? "finale")}`,
            body: [
              l.race,
              target.startsAt ? `${weekday(target.startsAt)} à ${clock(target.startsAt)}` : null,
            ]
              .filter(Boolean)
              .join(" · "),
          });
        }
      }
    }

    // Bilan de la journée : toutes ses courses du jour sont parties depuis 45 min
    const todays = lines.filter((l) => parisDay(l.at as Date) === today);
    const lastStart = todays.at(-1)?.at;
    if (hour >= RECAP_HOUR && lastStart && now.getTime() - lastStart.getTime() >= RECAP_DELAY_MS) {
      const summary = await daySummary(db, pair, today, await swimmerRaces());
      if (summary) {
        candidates.push({
          ...base,
          type: "dayRecap",
          key: `day:${pair.competitionId}:${pair.iuf}:${today}`,
          title: `${pair.name} · bilan de la journée`,
          body: `${pair.place} : ${summary}`,
          group: {
            key: pair.competitionId,
            title: () => `Bilan de la journée · ${pair.place}`,
            line: `${pair.name} : ${summary}`,
            url: listUrl,
          },
        });
      }
    }
  }

  // Ce qui a déjà été envoyé à un compte ne repart pas
  const already = await sentKeys(
    db,
    candidates.map((c) => c.key),
  );
  const fresh = candidates
    .map((c) => ({ ...c, users: c.users.filter((u) => !already.has(`${u}|${c.key}`)) }))
    .filter((c) => c.users.length > 0);

  for (const out of composeMessages(fresh, settings, hour)) {
    if (dryRun) {
      report.preview ??= [];
      report.preview.push({ userId: out.userId, ...out.message });
      continue;
    }
    const reserved = await reserveKeys(db, out.userId, out.keys);
    if (reserved.length === 0) continue;
    report.sent += await deliver(db, send, out.userId, out.message);
  }

  deps.log?.(
    `notifications : ${report.sent} envoyées, ${report.swimmers} nageurs vérifiés, ${report.requests} requêtes, ${report.skipped} reportés`,
  );
  return report;
}

const shortDateFormat = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const shortDate = (iso: string) => shortDateFormat.format(new Date(`${iso}T00:00:00Z`));

/** Page de résultats d'une épreuve sur LiveFFN (null si pas encore publiée) */
async function loadResults(
  db: Database,
  liveffn: LiveFfnClient,
  event: EventSummary,
): Promise<ResultsPage | null> {
  const [row] = await db
    .select({ ffnEventId: events.ffnEventId })
    .from(events)
    .where(eq(events.id, event.id));
  if (!row?.ffnEventId) return null;
  try {
    return await liveffn.getResults(event.competitionId, row.ffnEventId);
  } catch (error) {
    if (isFfnError(error) && (error.code === "NOT_FOUND" || error.code === "COMPETITION_CLOSED"))
      return null;
    throw error;
  }
}

/** Le groupe de la page qui correspond au tour (même épreuve, tour et catégorie) */
function findGroup(page: ResultsPage, event: EventSummary) {
  const legs = event.isRelay ? event.label.match(/^(\d+)\s*x/i)?.[1] : undefined;
  const race = {
    distance: event.distance,
    stroke: event.stroke,
    gender: event.gender,
    relayLegs: legs ? Number(legs) : null,
  };
  const key = roundKey(race, event.round, event.category, event.label);
  const group = page.groups.find(
    (g) => g.race && roundKey(g.race, g.round, g.category, g.label) === key,
  );
  return group && group.results.length > 0 ? group : null;
}

const STATUS: Record<string, [string, string]> = {
  DSQ: ["disqualifié", "disqualifiée"],
  DNS: ["forfait", "forfait"],
  DNF: ["abandon", "abandon"],
};

/**
 * Message de résultat : temps, place (dans la catégorie du tour), écart à l'engagement ou au
 * tour qualificatif, record personnel et podium. Une disqualification donne son motif.
 */
async function describeResult(
  db: Database,
  pair: Pair,
  l: Line,
  mine: Result,
  compEvents: EventSummary[],
  races: RaceRecord[],
): Promise<{ title: string; body: string; url: string }> {
  const event = l.event as EventSummary;
  const heading = [l.race, event.round].filter(Boolean).join(" · ");
  if (mine.status !== "OK" || mine.timeCs === null) {
    const [m, f] = STATUS[mine.status] ?? [mine.status, mine.status];
    return {
      title: `${pair.name} : ${accord(pair.gender, m, f)}`,
      body: [heading, mine.statusDetail].filter(Boolean).join(" · "),
      url: `/nageur/${pair.iuf}/${pair.competitionId}`,
    };
  }
  const time = mine.timeCs;
  const at = l.at as Date;
  const pool =
    pair.poolSize === 25 || pair.poolSize === 50 ? (String(pair.poolSize) as "25" | "50") : null;
  const [row] = await db
    .select({ id: results.id })
    .from(results)
    .where(and(eq(results.eventId, event.id), eq(results.swimmerIuf, pair.iuf)));
  const race: RaceRecord = {
    resultId: row?.id ?? `live:${event.id}`,
    competitionId: pair.competitionId,
    competitionName: pair.competitionName,
    location: pair.place,
    level: "",
    poolSize: pool,
    startsAt: at,
    date: parisDay(at),
    distance: event.distance,
    stroke: event.stroke,
    gender: event.gender,
    round: event.round,
    category: event.category,
    rank: mine.rank,
    timeCs: time,
    points: mine.points,
    hasLaterRound: laterRounds(event, compEvents).length > 0,
    provisional: false,
  };
  const previous = previousBest(race, races, await getStoredHistory(db, pair.iuf));
  const record = previous !== null && time < previous;
  const podium = isPodium(race);

  // Référence de l'écart : tour qualificatif pour une finale, sinon l'engagement
  let delta: string | null = null;
  if (l.stage > 1) {
    const qualifying = races
      .filter(
        (r) =>
          r.competitionId === pair.competitionId &&
          r.distance === event.distance &&
          r.stroke === event.stroke &&
          r.date === race.date &&
          r.startsAt !== null &&
          r.startsAt < at,
      )
      .at(-1);
    if (qualifying) delta = signed(time - qualifying.timeCs, `sur ${roundOf(qualifying.round)}`);
  } else if (l.entry.entryTimeCs) {
    delta = signed(time - l.entry.entryTimeCs, "sur l'engagement");
  }

  const place = mine.rank
    ? `${ordinal(mine.rank, pair.gender)}${podium && event.category ? ` · ${categoryText(event.category)}` : ""}`
    : null;
  return {
    title: `${pair.name} : ${formatCs(time)}${record ? " · record personnel" : ""}${
      podium && mine.rank
        ? ` · ${["médaille d'or", "médaille d'argent", "médaille de bronze"][mine.rank - 1]}`
        : ""
    }`,
    body: [
      heading,
      place,
      record && previous !== null ? `−${formatCs(previous - time)} sur son record` : delta,
    ]
      .filter(Boolean)
      .join(" · "),
    // Un record mène à sa carte à partager
    url: record && row ? `/carte/${row.id}` : `/nageur/${pair.iuf}/${pair.competitionId}`,
  };
}

/** « U15 » → « 15 ans et moins » ; catégories nommées (Juniors, C3…) telles quelles */
function categoryText(label: string): string {
  const info = parseCategory(label);
  if (!info || (info.minAge === null && info.maxAge === null)) return label;
  if (info.minAge !== null && info.maxAge !== null) return `${info.minAge}-${info.maxAge} ans`;
  if (info.maxAge !== null) return `${info.maxAge} ans et moins`;
  return `${info.minAge} ans et plus`;
}

/** « Finale B » → « finale B » */
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

const signed = (deltaCs: number, label: string) =>
  `${deltaCs <= 0 ? "−" : "+"}${formatCs(Math.abs(deltaCs))} ${label}`;
function roundOf(round: string | null) {
  const kind = parseRound(round)?.kind;
  if (kind === "semi_final") return "la demi-finale";
  if (kind === "quarter_final") return "le quart de finale";
  return "les séries";
}

/** « 2 courses · 1 record · 1 finale · 1 podium » à partir des courses en base */
function summarize(
  list: RaceRecord[],
  all: RaceRecord[],
  history: Parameters<typeof previousBest>[2],
) {
  if (list.length === 0) return null;
  const records = list.filter((r) => {
    const p = previousBest(r, all, history);
    return p !== null && r.timeCs < p;
  }).length;
  const finals = list.filter(isFinal).length;
  const podiums = list.filter((r) => isPodium({ ...r, provisional: false })).length;
  return [
    plural(list.length, "course"),
    records ? plural(records, "record") : null,
    finals ? plural(finals, "finale") : null,
    podiums ? plural(podiums, "podium") : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

async function daySummary(db: Database, pair: Pair, day: string, races: RaceRecord[]) {
  const list = races.filter((r) => r.competitionId === pair.competitionId && r.date === day);
  return summarize(list, races, await getStoredHistory(db, pair.iuf));
}

/** Bilan d'une compétition archivée (résultats officiels) ; null sans résultat individuel */
async function competitionSummary(db: Database, pair: Pair) {
  const [races, history, all] = await Promise.all([
    getSwimmerRaces(db, pair.iuf),
    getStoredHistory(db, pair.iuf),
    getSwimmerResults(db, pair.iuf, pair.competitionId),
  ]);
  if (all.length === 0) return null;
  const list = races.filter((r) => r.competitionId === pair.competitionId);
  const relays = all.filter((r) => r.isRelay).length;
  const summary = summarize(list, races, history);
  return [summary, relays ? plural(relays, "relais") : null].filter(Boolean).join(" · ") || null;
}
