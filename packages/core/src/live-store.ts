/**
 * Séries et engagements LiveFFN gardés en base, au fil des lectures.
 *
 * Chaque lecture faite pour un visiteur, le fil de Mes nageurs ou les notifications enregistre ce
 * qu'elle a lu : la composition des séries d'un tour (table `heats`) et la fiche d'engagements
 * d'un nageur (table `entry_sheets`). La lecture suivante la reprend tant qu'elle est récente, au
 * lieu de relire LiveFFN ; une compétition figée est servie depuis la base pour toujours. Si
 * LiveFFN échoue, la dernière lecture enregistrée sert de secours. Aucune requête LiveFFN en plus.
 */
import type { HeatsPage, LiveFfnClient, SwimmerEntries } from "@intothepool/ffn";
import { parseRound } from "@intothepool/ffn/pure";
import { and, asc, eq, gt } from "drizzle-orm";
import type { Database } from "./db/client";
import { competitions, entrySheets, events, heats } from "./db/schema";
import { parisDateTime } from "./sync/dates";

/** Durée pendant laquelle une composition de séries lue est reprise telle quelle (≈ cache CDN) */
export const HEATS_MAX_AGE_MS = 5 * 60_000;

/** Une lecture enregistrée peut-elle servir sans relire LiveFFN ? */
export function isFresh(
  readAt: Date | null,
  maxAgeMs: number,
  frozen: boolean,
  now: number = Date.now(),
): boolean {
  if (!readAt) return false;
  return frozen || now - readAt.getTime() < maxAgeMs;
}

/** "2026-12-16T09:40:00Z" → "2026-12-16" à l'heure de Paris */
function parisDate(at: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(at);
}

/** Lecture LiveFFN, avec la dernière lecture enregistrée en secours */
export async function readThrough<T>(
  stored: T | null,
  fresh: boolean,
  fetch: () => Promise<T>,
  save: (value: T) => Promise<unknown>,
): Promise<T> {
  if (stored !== null && fresh) return stored;
  let value: T;
  try {
    value = await fetch();
  } catch (error) {
    if (stored !== null) return stored;
    throw error;
  }
  // L'enregistrement ne doit jamais empêcher de servir la lecture
  await save(value).catch(() => undefined);
  return value;
}

export type HeatsRead =
  | { status: "not_found" }
  | { status: "not_published" }
  | { status: "ok"; page: HeatsPage; frozen: boolean };

/**
 * Composition des séries d'un tour : en base si elle est récente (ou la compétition figée),
 * sinon lue sur LiveFFN et enregistrée. Lève l'erreur LiveFFN s'il n'y a rien en base.
 */
export async function readHeats(
  db: Database,
  liveffn: Pick<LiveFfnClient, "getHeats">,
  eventId: string,
  opts: { maxAgeMs?: number; now?: number } = {},
): Promise<HeatsRead> {
  const [event] = await db
    .select({
      competitionId: events.competitionId,
      label: events.label,
      distance: events.distance,
      stroke: events.stroke,
      gender: events.gender,
      isRelay: events.isRelay,
      round: events.round,
      startsAt: events.startsAt,
      heatsRef: events.heatsRef,
      heatsReadAt: events.heatsReadAt,
      competitionStatus: competitions.status,
    })
    .from(events)
    .innerJoin(competitions, eq(competitions.id, events.competitionId))
    .where(eq(events.id, eventId));
  if (!event) return { status: "not_found" };
  const ref = event.heatsRef;
  if (!ref) return { status: "not_published" };
  const frozen = event.competitionStatus === "frozen";

  let stored: HeatsPage | null = null;
  if (event.heatsReadAt) {
    const rows = await db
      .select({ number: heats.number, time: heats.time, lanes: heats.lanes })
      .from(heats)
      .where(eq(heats.eventId, eventId))
      .orderBy(asc(heats.number));
    const legs = event.isRelay ? Number(event.label.match(/^(\d+)\s*x/i)?.[1]) || null : null;
    stored = {
      label: event.label,
      race: {
        label: event.label,
        distance: event.distance,
        stroke: event.stroke,
        gender: event.gender,
        relayLegs: legs,
      },
      round: event.round,
      roundInfo: parseRound(event.round),
      heats: rows.map((r) => ({ ...r, total: rows.length })),
    };
  }

  const page = await readThrough(
    stored,
    isFresh(event.heatsReadAt, opts.maxAgeMs ?? HEATS_MAX_AGE_MS, frozen, opts.now),
    () => liveffn.getHeats(event.competitionId, ref),
    (p) => saveHeats(db, eventId, event.startsAt, p),
  );
  return { status: "ok", page, frozen };
}

/** Enregistre la composition lue : une ligne par série, les séries disparues sont retirées */
async function saveHeats(db: Database, eventId: string, eventStart: Date | null, page: HeatsPage) {
  const day = eventStart ? parisDate(eventStart) : null;
  for (const heat of page.heats) {
    const values = {
      startsAt: parisDateTime(day, heat.time),
      time: heat.time,
      lanes: heat.lanes,
    };
    await db
      .insert(heats)
      .values({ eventId, number: heat.number, ...values })
      .onConflictDoUpdate({ target: [heats.eventId, heats.number], set: values });
  }
  await db
    .delete(heats)
    .where(and(eq(heats.eventId, eventId), gt(heats.number, page.heats.length)));
  await db.update(events).set({ heatsReadAt: new Date() }).where(eq(events.id, eventId));
}

/**
 * Fiche d'engagements d'un nageur à une compétition : en base si elle a moins de `maxAgeMs`
 * (ou la compétition figée), sinon lue sur LiveFFN et enregistrée. Lève l'erreur LiveFFN
 * (dont COMPETITION_CLOSED) s'il n'y a rien en base.
 */
export async function readSwimmerEntries(
  db: Database,
  liveffn: Pick<LiveFfnClient, "getSwimmerEntries">,
  competitionId: string,
  iuf: string,
  opts: {
    year: number;
    maxAgeMs: number;
    now?: number;
    /** Appelée quand LiveFFN est réellement lu (décompte du budget de requêtes) */
    onFetch?: () => void;
  },
): Promise<SwimmerEntries> {
  const [row] = await db
    .select({
      status: competitions.status,
      sheet: entrySheets.sheet,
      readAt: entrySheets.readAt,
    })
    .from(competitions)
    .leftJoin(
      entrySheets,
      and(eq(entrySheets.competitionId, competitions.id), eq(entrySheets.iuf, iuf)),
    )
    .where(eq(competitions.id, competitionId));

  return readThrough(
    row?.sheet ?? null,
    isFresh(row?.readAt ?? null, opts.maxAgeMs, row?.status === "frozen", opts.now),
    () => {
      opts.onFetch?.();
      return liveffn.getSwimmerEntries(competitionId, iuf, { year: opts.year });
    },
    // Compétition inconnue de la base : rien à rattacher, la lecture est seulement servie
    async (sheet) => {
      if (!row) return;
      const readAt = new Date();
      await db
        .insert(entrySheets)
        .values({ competitionId, iuf, sheet, readAt })
        .onConflictDoUpdate({
          target: [entrySheets.competitionId, entrySheets.iuf],
          set: { sheet, readAt },
        });
    },
  );
}
