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
import { and, eq, gte, inArray, lte, or, sql } from "drizzle-orm";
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
import {
  type EventSummary,
  eventRace,
  getCompetitionEvents,
  matchEntryToEvent,
  roundResultGroups,
  sameRoundEvents,
} from "../events";
import { readSwimmerEntries } from "../live-store";
import { type Candidate, composeMessages, type Facts, type Who } from "../notifications/compose";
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
import { storeResultGroups } from "./sync";

/** Fenêtre de « nage bientôt » : un peu plus qu'un intervalle entre deux passages horaires */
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
/** « 09:39 » */
const clock = (d: Date) =>
  new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Paris",
  }).format(d);
const weekday = (d: Date) =>
  new Intl.DateTimeFormat("fr-FR", { weekday: "long", timeZone: "Europe/Paris" }).format(d);
const dayMonth = (d: Date) =>
  new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "short",
    timeZone: "Europe/Paris",
  }).format(d);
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
/** Nages abrégées : « 50 Pap », « 200 NL » */
const STROKES: Record<string, string> = {
  NL: "NL",
  DOS: "Dos",
  BRASSE: "Brasse",
  PAP: "Pap",
  "4N": "4 Nages",
};
const cap = (w: string) => w.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (m) => m.toUpperCase());
const upperFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;
const accord = (gender: string | null, m: string, f: string) => (gender === "F" ? f : m);
const ordinal = (rank: number, gender: string | null) =>
  rank === 1 ? accord(gender, "1er", "1re") : `${rank}e`;
/** Accord avec les nageurs concernés : « engagée », « engagés », « engagées » */
const agree = (who: Who, m: string, f: string) => `${who.feminine ? f : m}${who.plural ? "s" : ""}`;
/** « Nora : … », rien pour sa propre fiche (première lettre en capitale) */
const prefixed = (who: Who, text: string) =>
  who.self ? upperFirst(text) : `${who.names} : ${text}`;
const sum = (list: Candidate[], key: "courses" | "records" | "finals" | "podiums" | "relays") =>
  list.reduce((n, c) => n + (c.facts?.[key] ?? 0), 0);
const firstAt = (list: Candidate[]) =>
  list
    .map((c) => c.facts?.at)
    .filter((d): d is Date => d instanceof Date)
    .sort((a, b) => a.getTime() - b.getTime())[0];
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

/** Suivis qui peuvent recevoir une notification : compte abonné, nageur ni coupé ni retiré */
function notifiable(dryRun = false) {
  return and(
    dryRun
      ? sql`true`
      : sql`exists (select 1 from ${pushSubscriptions} where ${pushSubscriptions.userId} = ${follows.userId})`,
    // Nageur coupé dans Mes nageurs : suivi gardé, aucune notification
    eq(follows.muted, false),
    sql`${swimmers.hiddenAt} is null`,
  );
}

/**
 * Le direct a-t-il quelque chose à suivre ce jour-là : un nageur suivi (compte abonné) engagé
 * dans une compétition en cours ? Mêmes règles que `notifyFollowers` en `liveOnly`. Sert à la
 * synchro horaire pour que le passage du direct ne réveille pas la base les autres jours.
 */
export async function hasLiveFollowers(db: Database, day: string): Promise<boolean> {
  const [row] = await db
    .select({ iuf: follows.swimmerIuf })
    .from(follows)
    .innerJoin(swimmers, eq(swimmers.iuf, follows.swimmerIuf))
    .innerJoin(competitionSwimmers, eq(competitionSwimmers.swimmerIuf, follows.swimmerIuf))
    .innerJoin(competitions, eq(competitions.id, competitionSwimmers.competitionId))
    .where(
      and(
        notifiable(),
        eq(competitions.status, "active"),
        lte(competitions.startDate, day),
        gte(sql`coalesce(${competitions.endDate}, ${competitions.startDate})`, day),
      ),
    )
    .limit(1);
  return row !== undefined;
}

export async function notifyFollowers(
  deps: { db: Database; liveffn: LiveFfnClient; log?: (m: string) => void },
  send: PushSender,
  {
    maxRequests = 30,
    now = new Date(),
    dryRun = false,
    everyType = false,
    liveOnly = false,
  }: {
    maxRequests?: number;
    /**
     * Passage du direct (toutes les 5 min) : seulement les compétitions en cours (séries, nage
     * bientôt, résultats, finales, bilan) ; sans nageur suivi en compétition, aucune requête.
     */
    liveOnly?: boolean;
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
  /** « aujourd'hui », « demain », « samedi », « samedi 28 nov. » au-delà d'une semaine */
  const dayLabel = (at: Date) => {
    const d = parisDay(at);
    if (d === today) return "aujourd'hui";
    if (d === tomorrow) return "demain";
    return d <= addDays(today, 6) ? weekday(at) : dayMonth(at);
  };
  /** « à 09:49 », « demain à 09:49 » */
  const when = (at: Date) =>
    parisDay(at) === today ? `à ${clock(at)}` : `${dayLabel(at)} à ${clock(at)}`;
  /** « 09:49 », « demain 09:49 » */
  const stamp = (at: Date) => (parisDay(at) === today ? clock(at) : `${dayLabel(at)} ${clock(at)}`);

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
        notifiable(dryRun),
        or(
          and(
            eq(competitions.status, "active"),
            lte(competitions.startDate, liveOnly ? today : addDays(today, UPCOMING_DAYS)),
            gte(sql`coalesce(${competitions.endDate}, ${competitions.startDate})`, today),
          ),
          liveOnly
            ? sql`false`
            : and(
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
  if (pairs.size === 0) {
    deps.log?.("notifications : aucun nageur suivi concerné, aucune requête");
    return report;
  }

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
  // Direct : budget serré, ordre tiré au sort pour que tous les nageurs passent à leur tour
  const sorted = liveOnly
    ? [...pairs.values()].sort(() => Math.random() - 0.5)
    : [...pairs.values()].sort((a, b) => order(a) - order(b));

  for (const pair of sorted) {
    const swimmerUrl = `/nageur/${pair.iuf}/${pair.competitionId}`;
    const listUrl = "/mes-nageurs";
    const ident = {
      iuf: pair.iuf,
      name: pair.name,
      gender: pair.gender,
      competitionId: pair.competitionId,
      url: swimmerUrl,
    };
    const grouped = { key: pair.competitionId, url: listUrl };

    // Résultats officiels : en base, sans requête
    if (pair.status === "frozen") {
      if (wants(pair, "official").length === 0) continue;
      const facts = await competitionFacts(db, pair);
      if (!facts) continue;
      candidates.push({
        ...ident,
        type: "official",
        key: `official:${pair.competitionId}:${pair.iuf}`,
        users: pair.users.map((u) => u.id),
        facts,
        group: grouped,
        text: (list, who) => {
          const best = list.length === 1 ? list[0]?.facts?.bestRank : null;
          const records = sum(list, "records");
          const courses = sum(list, "courses");
          const relays = sum(list, "relays");
          return {
            title: `Résultats officiels · ${pair.place}`,
            body: prefixed(
              who,
              [
                courses ? plural(courses, "course") : null,
                best ? `meilleure place ${ordinal(best, "F")}` : null,
                records ? plural(records, "record") : null,
                relays ? plural(relays, "relais") : null,
              ]
                .filter(Boolean)
                .join(" · "),
            ),
          };
        },
      });
      continue;
    }

    // Direct : l'engagement, le programme et la veille restent au passage horaire
    if (liveOnly && !ongoing(pair)) continue;

    // Engagé : la ligne d'index vient d'apparaître, après le début du suivi
    const recent = now.getTime() - pair.engagedAt.getTime() <= ENGAGED_WINDOW_MS;
    const engagedUsers = pair.users
      .filter((u) => !liveOnly && recent && pair.engagedAt >= u.since && pair.startDate >= today)
      .map((u) => u.id);
    if (engagedUsers.length > 0) {
      const dates = dateRange(pair.startDate, pair.endDate);
      candidates.push({
        ...ident,
        type: "engaged",
        key: `engaged:${pair.competitionId}:${pair.iuf}`,
        users: engagedUsers,
        group: grouped,
        text: (_list, who) => ({
          title: pair.competitionName,
          body: who.self
            ? `${upperFirst(agree(who, "engagé", "engagée"))} à ${pair.place} ${dates}`
            : `${who.names} ${agree(who, "engagé", "engagée")}, ${dates}`,
        }),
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
      // Fiche reprise de la base si un visiteur l'a lue il y a moins de 2 min
      entries = (
        await readSwimmerEntries(db, liveffn, pair.competitionId, pair.iuf, {
          year: Number(pair.startDate.slice(0, 4)),
          maxAgeMs: 2 * 60_000,
          onFetch: () => report.requests++,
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
    // « Nora nage 4 courses dès samedi »
    if (needProgramme) {
      candidates.push({
        ...ident,
        type: "programme",
        key: programmeKey,
        users: pending(wants(pair, "programme"), programmeKey),
        facts: { courses: lines.length, at: lines[0]?.at ?? undefined },
        group: grouped,
        text: (list, who) => {
          const courses = sum(list, "courses");
          const first = firstAt(list);
          const start = first ? ` ${courses > 1 ? "dès " : ""}${dayLabel(first)}` : "";
          const count = `${plural(courses, "course")}${start}`;
          return {
            title: `Programme de ${pair.place} disponible`,
            body: who.self
              ? upperFirst(count)
              : `${who.names} ${who.plural ? "nagent" : "nage"} ${count}`,
          };
        },
      });
    }

    // Veille du premier jour : « 3 courses, première à 09:39 (50 Pap) »
    if (needEve) {
      const day = lines.filter((l) => parisDay(l.at as Date) === pair.startDate);
      if (day.length > 0) {
        candidates.push({
          ...ident,
          type: "eve",
          key: eveKey,
          users: pending(wants(pair, "eve"), eveKey),
          facts: { courses: day.length, at: day[0]?.at ?? undefined, race: day[0]?.race },
          group: grouped,
          text: (list, who) => {
            const courses = sum(list, "courses");
            const first = firstAt(list);
            const time = first ? clock(first) : "";
            const one = list.length === 1 ? list[0]?.facts?.race : null;
            return {
              title: `Demain à ${pair.place}`,
              body: prefixed(
                who,
                `${courses > 1 ? `${courses} courses, première à ${time}` : `1 course à ${time}`}${
                  one ? ` (${one})` : ""
                }`,
              ),
            };
          },
        });
      }
    }

    if (!isOngoing) continue;

    const base = { ...ident, users: pair.users.map((u) => u.id) };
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
      const finalRound = l.stage > 1;
      const round = event?.round ?? null;
      // « 50 NL », « 50 NL finale A »
      const raceLabel = finalRound && round ? `${l.race} ${lowerFirst(round)}` : l.race;
      const facts = { at, race: raceLabel, round, heat: entry.heat, lane: entry.lane };
      const where = (heat?: number | null, lane?: number | null) =>
        [heat ? `série ${heat}` : null, lane != null ? `couloir ${lane}` : null].filter(
          (s): s is string => s !== null,
        );

      // Nage bientôt (prend le pas sur « séries publiées » et « finale composée »)
      if (wait > 0 && wait <= SOON_WINDOW_MS) {
        candidates.push({
          ...base,
          type: "soon",
          key: `soon:${lineKey}`,
          facts,
          group: { key: `${pair.competitionId}|${at.getTime()}`, url: listUrl },
          text: (list, who) => {
            const f = list[0]?.facts ?? {};
            const spots = where(f.heat, f.lane);
            if (who.self && list.length === 1) {
              return {
                title: `${f.race} à ${clock(at)}`,
                body: upperFirst(spots.join(", ") || pair.place),
              };
            }
            const races = [...new Set(list.map((c) => c.facts?.race))].filter(Boolean);
            return {
              title: `${who.self ? "Départ" : `${who.names} ${who.plural ? "nagent" : "nage"}`} à ${clock(at)}`,
              body: (list.length === 1 ? [f.race, ...spots] : races).join(" · "),
            };
          },
        });
        continue;
      }

      // Composition connue : séries (premier tour) ou finale
      if (wait > 0 && entry.lane !== null) {
        candidates.push({
          ...base,
          type: finalRound ? "finalLane" : "heats",
          key: `${finalRound ? "final" : "heats"}:${lineKey}`,
          facts: { ...facts, race: l.race, courses: 1 },
          group: grouped,
          text: finalRound
            ? (list, who) => {
                const f = list[0]?.facts ?? {};
                if (list.length > 1) {
                  const first = firstAt(list);
                  return {
                    title: `Finales de ${pair.place} composées`,
                    body: prefixed(
                      who,
                      `${list.length} finales, première ${first ? when(first) : ""}`,
                    ),
                  };
                }
                const final = lowerFirst(f.round ?? "finale");
                return {
                  title: who.self
                    ? `${upperFirst(final)} · ${f.race}`
                    : `${who.names} en ${final} · ${f.race}`,
                  body: `Couloir ${f.lane} · ${f.at ? stamp(f.at) : ""}`,
                };
              }
            : (list, who) => {
                const f = list[0]?.facts ?? {};
                const first = firstAt(list);
                return {
                  title: `Séries de ${pair.place} publiées`,
                  body:
                    list.length > 1
                      ? prefixed(
                          who,
                          `${list.length} courses, première ${first ? when(first) : ""}`,
                        )
                      : who.self
                        ? `${f.race} : ${[...where(f.heat, f.lane), f.at ? stamp(f.at) : ""].join(", ")}`
                        : `${who.names} : ${[f.race, ...where(f.heat, f.lane), f.at ? stamp(f.at) : ""].join(", ")}`,
                };
              },
        });
        continue;
      }

      // Résultat, puis qualification
      if (wait > 0 || -wait > RESULT_WINDOW_MS || !event || entry.relayLeg) continue;
      // Résultat déjà en base (lu par un visiteur ou un passage précédent) : aucune requête
      const roundIds = sameRoundEvents(event, compEvents).map((e) => e.id);
      let mine: StoredResult | null = await storedResult(
        db,
        roundIds.length > 0 ? roundIds : [event.id],
        pair.iuf,
      );
      if (!mine) {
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
            ).catch(() => undefined);
            races = null;
          }
        }
        mine = page ? findInPage(page, event, pair.iuf) : null;
      }
      if (!mine) continue;
      const result = await describeResult(
        db,
        pair,
        l,
        raceLabel,
        mine,
        compEvents,
        await swimmerRaces(),
      );
      candidates.push({
        ...base,
        type: "result",
        key: `result:${event.id}:${pair.iuf}`,
        url: result.url,
        text: (_list, who) => (who.self ? result.self : result.followed),
      });

      if (mine.qualification) {
        const age = pair.birthYear ? Number(pair.startDate.slice(0, 4)) - pair.birthYear : null;
        const target = roundsForQualification(event, compEvents, mine.qualification, age)[0];
        if (target) {
          const qualified = `${accord(pair.gender, "qualifié", "qualifiée")} en ${lowerFirst(target.round ?? "finale")}`;
          const body = [l.race, target.startsAt ? stamp(target.startsAt) : null]
            .filter(Boolean)
            .join(" · ");
          candidates.push({
            ...base,
            type: "qualified",
            key: `qualified:${event.id}:${pair.iuf}`,
            text: (_list, who) => ({
              title: who.self ? upperFirst(qualified) : `${pair.name} ${qualified}`,
              body,
            }),
          });
        }
      }
    }

    // Bilan de la journée : toutes ses courses du jour sont parties depuis 45 min
    const todays = lines.filter((l) => parisDay(l.at as Date) === today);
    const lastStart = todays.at(-1)?.at;
    if (hour >= RECAP_HOUR && lastStart && now.getTime() - lastStart.getTime() >= RECAP_DELAY_MS) {
      const facts = await dayFacts(db, pair, today, await swimmerRaces());
      if (facts) {
        candidates.push({
          ...base,
          type: "dayRecap",
          key: `day:${pair.competitionId}:${pair.iuf}:${today}`,
          facts,
          group: grouped,
          text: (list, who) => ({
            title: `Journée à ${pair.place}`,
            body: prefixed(
              who,
              [
                plural(sum(list, "courses"), "course"),
                sum(list, "records") ? plural(sum(list, "records"), "record") : null,
                sum(list, "finals") ? plural(sum(list, "finals"), "finale") : null,
                sum(list, "podiums") ? plural(sum(list, "podiums"), "podium") : null,
              ]
                .filter(Boolean)
                .join(" · "),
            ),
          }),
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
/** « le 21 nov. », « du 21 au 22 nov. », « du 30 nov. au 1 déc. » */
function dateRange(start: string, end: string | null) {
  if (!end || end === start) return `le ${shortDate(start)}`;
  const sameMonth = start.slice(0, 7) === end.slice(0, 7);
  return `du ${sameMonth ? Number(start.slice(8, 10)) : shortDate(start)} au ${shortDate(end)}`;
}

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

/** Ce qu'un message de résultat lit d'un classement */
type StoredResult = Pick<
  Result,
  "status" | "statusDetail" | "timeCs" | "rank" | "points" | "qualification"
>;

/**
 * Résultat du nageur déjà en base pour ce tour, toutes catégories d'âge du tour confondues
 * (Maîtres : résultats rangés sous « … Séries C3 », programme sous « … Séries »)
 */
async function storedResult(
  db: Database,
  eventIds: string[],
  iuf: string,
): Promise<StoredResult | null> {
  const [row] = await db
    .select({
      status: results.status,
      statusDetail: results.statusDetail,
      timeCs: results.timeCs,
      rank: results.rank,
      points: results.points,
      qualification: results.qualification,
    })
    .from(results)
    .where(and(inArray(results.eventId, eventIds), eq(results.swimmerIuf, iuf)))
    .limit(1);
  return row ?? null;
}

/** Résultat du nageur dans une page lue sur LiveFFN : tour exact, puis ses autres catégories */
function findInPage(page: ResultsPage, event: EventSummary, iuf: string) {
  const { group, categories } = roundResultGroups(page.groups, {
    race: eventRace(event),
    round: event.round,
    category: event.category,
    label: event.label,
  });
  return (
    [group, ...categories].flatMap((g) => g?.results ?? []).find((r) => r.swimmer.iuf === iuf) ??
    null
  );
}

const STATUS: Record<string, [string, string]> = {
  DSQ: ["disqualifié", "disqualifiée"],
  DNS: ["forfait", "forfait"],
  DNF: ["abandon", "abandon"],
};

type Text = { title: string; body: string };

/**
 * Message de résultat : temps, place (dans la catégorie du tour), écart à l'engagement ou au
 * tour qualificatif, record personnel et podium. Une disqualification donne son motif.
 * Deux formes : sa propre fiche (sans prénom) et nageur suivi.
 */
async function describeResult(
  db: Database,
  pair: Pair,
  l: Line,
  label: string,
  mine: StoredResult,
  compEvents: EventSummary[],
  races: RaceRecord[],
): Promise<{ self: Text; followed: Text; url: string }> {
  const event = l.event as EventSummary;
  const swimmerUrl = `/nageur/${pair.iuf}/${pair.competitionId}`;
  if (mine.status !== "OK" || mine.timeCs === null) {
    const [m, f] = STATUS[mine.status] ?? [mine.status, mine.status];
    const status = `${label} · ${accord(pair.gender, m, f)}`;
    const body = mine.statusDetail ?? pair.place;
    return {
      self: { title: status, body },
      followed: { title: `${pair.name} · ${status}`, body },
      url: swimmerUrl,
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
    ? `${ordinal(mine.rank, pair.gender)}${podium && event.category ? ` des ${categoryText(event.category)}` : ""}`
    : null;
  const join = (parts: Array<string | null>) => parts.filter(Boolean).join(" · ");
  const url = record && row ? `/carte/${row.id}` : swimmerUrl;
  if (record && previous !== null) {
    // Un record mène à sa carte à partager
    const title = `Record personnel · ${formatCs(time)}`;
    return {
      self: { title, body: join([label, `−${formatCs(previous - time)} sur le record`]) },
      followed: {
        title: `Record personnel pour ${pair.name} · ${formatCs(time)}`,
        body: join([label, place]),
      },
      url,
    };
  }
  const title = `${label} · ${formatCs(time)}`;
  const body = join([place, delta]) || pair.place;
  return {
    self: { title, body },
    followed: { title: `${pair.name} · ${title}`, body },
    url,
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

/** Courses, records, finales et podiums à partir des courses en base */
function raceFacts(
  list: RaceRecord[],
  all: RaceRecord[],
  history: Parameters<typeof previousBest>[2],
): Facts {
  const ranks = list.map((r) => r.rank).filter((r): r is number => r !== null && r > 0);
  return {
    courses: list.length,
    records: list.filter((r) => {
      const p = previousBest(r, all, history);
      return p !== null && r.timeCs < p;
    }).length,
    finals: list.filter(isFinal).length,
    podiums: list.filter((r) => isPodium({ ...r, provisional: false })).length,
    bestRank: ranks.length > 0 ? Math.min(...ranks) : null,
  };
}

async function dayFacts(db: Database, pair: Pair, day: string, races: RaceRecord[]) {
  const list = races.filter((r) => r.competitionId === pair.competitionId && r.date === day);
  if (list.length === 0) return null;
  return raceFacts(list, races, await getStoredHistory(db, pair.iuf));
}

/** Bilan d'une compétition archivée (résultats officiels) ; null sans résultat */
async function competitionFacts(db: Database, pair: Pair): Promise<Facts | null> {
  const [races, history, all] = await Promise.all([
    getSwimmerRaces(db, pair.iuf),
    getStoredHistory(db, pair.iuf),
    getSwimmerResults(db, pair.iuf, pair.competitionId),
  ]);
  if (all.length === 0) return null;
  const list = races.filter((r) => r.competitionId === pair.competitionId);
  return { ...raceFacts(list, races, history), relays: all.filter((r) => r.isRelay).length };
}
