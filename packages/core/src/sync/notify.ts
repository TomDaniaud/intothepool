/**
 * Notifications des nageurs suivis pendant une compétition en cours, à chaque passage de synchro :
 * - « nage bientôt » : sa prochaine course part dans moins de 75 min (série, couloir, heure) ;
 * - « résultat » : son temps et sa place dès que LiveFFN les publie.
 * Seuls les nageurs suivis par un compte qui a activé les notifications coûtent des requêtes,
 * dans la limite d'un budget à part.
 */

import { isFfnError, type LiveFfnClient, type Result } from "@intothepool/ffn";
import { and, eq, gte, lte, sql } from "drizzle-orm";
import type { Database } from "../db/client";
import {
  competitionSwimmers,
  competitions,
  events,
  follows,
  pushSubscriptions,
  swimmers,
} from "../db/schema";
import { getCompetitionEvents, matchEntryToEvent } from "../events";
import { type PushSender, pushOnce } from "../push";
import { parisDateTime, todayInParis } from "./dates";
import { roundKey } from "./rounds";

/** Fenêtre de « nage bientôt » : un peu plus qu'un intervalle entre deux passages */
export const SOON_WINDOW_MS = 75 * 60 * 1000;
/** Un résultat n'est plus annoncé au-delà de 3 h après le départ */
const RESULT_WINDOW_MS = 3 * 60 * 60 * 1000;

export interface NotifyReport {
  swimmers: number;
  sent: number;
  requests: number;
  skipped: number;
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
    .replace(":", "h");
const STROKES: Record<string, string> = {
  NL: "Nage libre",
  DOS: "Dos",
  BRASSE: "Brasse",
  PAP: "Papillon",
  "4N": "4 Nages",
};
const cap = (w: string) => w.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (m) => m.toUpperCase());

export async function notifyFollowers(
  deps: { db: Database; liveffn: LiveFfnClient; log?: (m: string) => void },
  send: PushSender,
  { maxRequests = 30, now = new Date() }: { maxRequests?: number; now?: Date } = {},
): Promise<NotifyReport> {
  const { db, liveffn } = deps;
  const today = todayInParis();
  const report: NotifyReport = { swimmers: 0, sent: 0, requests: 0, skipped: 0 };

  // Nageurs suivis par au moins un compte abonné, engagés dans une compétition en cours
  const rows = await db
    .selectDistinct({
      competitionId: competitions.id,
      startDate: competitions.startDate,
      iuf: swimmers.iuf,
      firstName: swimmers.firstName,
      lastName: swimmers.lastName,
      userId: follows.userId,
    })
    .from(follows)
    .innerJoin(pushSubscriptions, eq(pushSubscriptions.userId, follows.userId))
    .innerJoin(swimmers, eq(swimmers.iuf, follows.swimmerIuf))
    .innerJoin(competitionSwimmers, eq(competitionSwimmers.swimmerIuf, follows.swimmerIuf))
    .innerJoin(competitions, eq(competitions.id, competitionSwimmers.competitionId))
    .where(
      and(
        eq(competitions.status, "active"),
        lte(competitions.startDate, today),
        gte(sql`coalesce(${competitions.endDate}, ${competitions.startDate})`, today),
      ),
    );
  const pairs = new Map<string, (typeof rows)[number] & { users: string[] }>();
  for (const r of rows) {
    const key = `${r.competitionId}/${r.iuf}`;
    const pair = pairs.get(key) ?? { ...r, users: [] };
    pair.users.push(r.userId);
    pairs.set(key, pair);
  }

  const eventsByCompetition = new Map<string, Awaited<ReturnType<typeof getCompetitionEvents>>>();
  const resultsByEvent = new Map<string, Result[] | null>();
  const budgetLeft = () => report.requests < maxRequests;

  for (const pair of pairs.values()) {
    if (!budgetLeft()) {
      report.skipped++;
      continue;
    }
    report.swimmers++;
    const name = cap(pair.firstName);
    const url = `/nageur/${pair.iuf}/${pair.competitionId}`;
    let entries: Awaited<ReturnType<LiveFfnClient["getSwimmerEntries"]>>["entries"];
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
    let compEvents = eventsByCompetition.get(pair.competitionId);
    if (!compEvents) {
      compEvents = await getCompetitionEvents(db, pair.competitionId);
      eventsByCompetition.set(pair.competitionId, compEvents);
    }

    for (const entry of entries) {
      const event = matchEntryToEvent(
        { race: entry.race, at: parisDateTime(entry.date, entry.time) },
        compEvents,
      );
      const at = event?.startsAt ?? parisDateTime(entry.date, entry.time);
      if (!at) continue;
      const race = entry.race
        ? `${entry.race.relayLegs ? "Relais " : ""}${entry.race.distance} ${STROKES[entry.race.stroke] ?? entry.race.stroke}`
        : entry.label;
      const wait = at.getTime() - now.getTime();

      // Nage bientôt
      if (wait > 0 && wait <= SOON_WINDOW_MS) {
        report.sent += await pushOnce(
          db,
          send,
          pair.users,
          `soon:${pair.competitionId}:${pair.iuf}:${entry.label}:${entry.date}T${entry.time}`,
          {
            title: `${name} nage à ${clock(at)}`,
            body: [
              race,
              event?.round,
              entry.heat ? `série ${entry.heat}` : null,
              entry.lane ? `couloir ${entry.lane}` : null,
            ]
              .filter(Boolean)
              .join(" · "),
            url,
            tag: `${pair.iuf}-${pair.competitionId}`,
          },
        );
        continue;
      }

      // Résultat publié
      if (wait > 0 || -wait > RESULT_WINDOW_MS || !event || entry.relayLeg) continue;
      let groupResults = resultsByEvent.get(event.id);
      if (groupResults === undefined) {
        if (!budgetLeft()) continue;
        groupResults = await loadRoundResults(db, liveffn, event.id).catch((error) => {
          if (isFfnError(error) && error.code === "BLOCKED") throw error;
          return null;
        });
        report.requests++;
        resultsByEvent.set(event.id, groupResults);
      }
      const mine = groupResults?.find((r) => r.swimmer.iuf === pair.iuf);
      if (!mine) continue;
      const delta =
        mine.status === "OK" && mine.timeCs !== null && entry.entryTimeCs
          ? mine.timeCs - entry.entryTimeCs
          : null;
      const time =
        mine.status === "OK" && mine.timeCs !== null ? formatCs(mine.timeCs) : mine.status;
      report.sent += await pushOnce(db, send, pair.users, `result:${event.id}:${pair.iuf}`, {
        title: `${name} : ${time}`,
        body: [
          [race, event.round].filter(Boolean).join(" · "),
          mine.rank ? `${mine.rank}${mine.rank === 1 ? "er" : "e"}` : null,
          delta !== null
            ? `${delta <= 0 ? "−" : "+"}${formatCs(Math.abs(delta))} sur l'engagement`
            : null,
          mine.qualification ? `qualifié ${mine.qualification}` : null,
        ]
          .filter(Boolean)
          .join(" · "),
        url,
        tag: `${pair.iuf}-${pair.competitionId}`,
      });
    }
  }
  deps.log?.(
    `notifications : ${report.sent} envoyées, ${report.swimmers} nageurs vérifiés, ${report.requests} requêtes, ${report.skipped} reportés`,
  );
  return report;
}

/** Résultats d'un tour lus sur LiveFFN (null s'ils ne sont pas encore publiés) */
async function loadRoundResults(
  db: Database,
  liveffn: LiveFfnClient,
  eventId: string,
): Promise<Result[] | null> {
  const [event] = await db.select().from(events).where(eq(events.id, eventId));
  if (!event?.ffnEventId) return null;
  try {
    const page = await liveffn.getResults(event.competitionId, event.ffnEventId);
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
    return group && group.results.length > 0 ? group.results : null;
  } catch (error) {
    if (isFfnError(error) && (error.code === "NOT_FOUND" || error.code === "COMPETITION_CLOSED"))
      return null;
    throw error;
  }
}
