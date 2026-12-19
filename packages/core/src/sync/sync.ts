/**
 * Synchronisation LiveFFN → base.
 *
 * - liste : compétitions en cours / à venir / récemment terminées ;
 * - index : participants et clubs d'une compétition (alimente la recherche de nageurs) ;
 * - archivage : programme et résultats complets d'une compétition terminée, puis gel définitif.
 */
import { randomUUID } from "node:crypto";
import {
  type ExtranatClient,
  isFfnError,
  type LiveFfnClient,
  liveffnUrls,
  type Result,
} from "@intothepool/ffn";
import { and, eq, inArray, ne, notInArray, or, sql } from "drizzle-orm";
import type { Database } from "../db/client";
import {
  archivePages,
  competitionSwimmers,
  competitions,
  events,
  relayLegs,
  relayTeams,
  results,
  splits,
  swimmers,
} from "../db/schema";
import { eventRace } from "../events";
import { type FfnIssue, purgeFfnIssues } from "../ffn-issues";
import { listFollowedNeedingHistory } from "../follows";
import { getSwimmerHistory, HISTORY_MAX_AGE_MS } from "../history";
import { purgeLocalRankings } from "../rankings";
import { purgeRateLimits } from "../rate-limit";
import { addDays, parisDateTime, todayInParis } from "./dates";
import { createSwimmerMatcher } from "./match";
import { roundKey } from "./rounds";
import {
  inChunks,
  type StructureRow,
  type SwimmerRow,
  structureRow,
  upsertCompetitions,
  upsertStructures,
  upsertSwimmers,
} from "./store";

export interface SyncDeps {
  db: Database;
  liveffn: LiveFfnClient;
  /** Si fourni, l'historique Extranat des nageurs suivis est rafraîchi */
  extranat?: ExtranatClient;
  log?: (message: string) => void;
  /**
   * Requêtes envoyées aux sources depuis le début du passage (fourni par le client HTTP).
   * Sans lui, le budget de requêtes ne s'applique pas : seuls les plafonds par nombre comptent.
   */
  requestCounts?: () => RequestCounts;
  /** Journal des échecs silencieux (résultats écartés à l'archivage…), voir ffn-issues */
  issues?: (issue: FfnIssue) => void;
}

export interface RequestCounts {
  liveffn: number;
  extranat: number;
}

// ---------------------------------------------------------------------------
// Liste des compétitions
// ---------------------------------------------------------------------------

export interface CompetitionListReport {
  live: number;
  finished: number;
  removed: number;
  /**
   * Retraits non appliqués : une liste vide, ou trop de compétitions disparues d'un coup, trahit
   * une page mal lue (maintenance, mise en page changée) plutôt que de vrais retraits
   */
  removalSkipped?: number;
  /** Compétitions terminées (fin passée) et pas encore figées : à archiver */
  toArchive: string[];
}

/** Rang du niveau d'une compétition : internationale 0, nationale 1, régionale 2, départementale 3 */
const levelRank = sql`case ${competitions.level} when 'INTERNATIONAL' then 0 when 'NATIONAL' then 1 when 'REGIONAL' then 2 else 3 end`;

/**
 * Retraits au plus par passage. D'ordinaire 0 à 3 : au-delà, la liste a sans doute été mal lue,
 * et tout retirer masquerait le catalogue (les compétitions terminées ne reviendraient jamais).
 */
export const MAX_REMOVALS_PER_PASS = 10;

/** Les retraits trouvés peuvent-ils être appliqués ? Non si une liste est vide ou s'ils sont trop nombreux */
export function removalAllowed(live: number, finished: number, removals: number): boolean {
  return live > 0 && finished > 0 && removals <= MAX_REMOVALS_PER_PASS;
}

export async function syncCompetitionList({
  db,
  liveffn,
  issues,
}: SyncDeps): Promise<CompetitionListReport> {
  const [live, finished] = await Promise.all([
    liveffn.listCompetitions(),
    liveffn.listFinishedCompetitions(),
  ]);
  await upsertCompetitions(db, [...finished, ...live]);

  // Archive entamée : la compétition reste à finir, même sortie de la liste « récemment terminé »
  const started = sql`exists (select 1 from "archive_pages" as ap where ap.competition_id = "competitions"."id" and ap.ffn_event_id <> ${EMPTY_ARCHIVE_MARK})`;
  // Archive tentée mais vide : retentée chaque jour jusqu'au gel, même sortie de la liste
  const emptyTried = sql`exists (select 1 from "archive_pages" as ap where ap.competition_id = "competitions"."id" and ap.ffn_event_id = ${EMPTY_ARCHIVE_MARK})`;

  // Disparue de LiveFFN sans avoir été figée ni entamée : marquée retirée (ses données restent)
  const seen = [...new Set([...live, ...finished].map((c) => c.id))];
  const gone = await db
    .select({ id: competitions.id })
    .from(competitions)
    .where(
      and(
        eq(competitions.status, "active"),
        seen.length > 0 ? notInArray(competitions.id, seen) : sql`true`,
        sql`not ${started}`,
        sql`not ${emptyTried}`,
      ),
    );
  let removed: { id: string }[] = [];
  let removalSkipped: number | undefined;
  if (gone.length > 0 && removalAllowed(live.length, finished.length, gone.length)) {
    removed = await db
      .update(competitions)
      .set({ status: "removed", updatedAt: sql`now()` })
      .where(
        inArray(
          competitions.id,
          gone.map((c) => c.id),
        ),
      )
      .returning({ id: competitions.id });
  } else if (gone.length > 0) {
    removalSkipped = gone.length;
    issues?.({
      source: "liveffn",
      kind: "SOURCE_CHANGED",
      resource: liveffnUrls.competitions(),
      operation: "listCompetitions",
      message: `Liste des compétitions suspecte (${live.length} en cours/à venir, ${finished.length} terminées) : ${gone.length} retraits non appliqués`,
      details: { live: live.length, finished: finished.length, removals: gone.length },
    });
  }

  const today = todayInParis();
  const finishedIds = finished.filter((c) => c.endDate < today).map((c) => c.id);
  // Archive terminée vide il y a moins d'un jour : pas retentée tout de suite
  const recentlyEmpty = sql`exists (select 1 from "archive_pages" as ap where ap.competition_id = "competitions"."id" and ap.ffn_event_id = ${EMPTY_ARCHIVE_MARK} and ap.archived_at > now() - interval '24 hours')`;
  const notFrozen = await db
    .select({ id: competitions.id })
    .from(competitions)
    .where(
      and(
        eq(competitions.status, "active"),
        or(
          finishedIds.length > 0 ? inArray(competitions.id, finishedIds) : sql`false`,
          started,
          emptyTried,
        ),
        sql`not ${recentlyEmpty}`,
      ),
    )
    .orderBy(
      // Archives entamées d'abord : on finit une compétition avant d'en commencer une autre
      sql`${started} desc`,
      // Puis par niveau : le dimanche soir, ~80 compétitions finissent en même temps (à 85 %
      // départementales) ; les nationales et régionales, les plus consultées, passent devant
      levelRank,
      // Puis les moins récemment tentées : une archive en échec passe en fin de file
      // au lieu de bloquer les suivantes à chaque passage
      sql`${competitions.lastSyncedAt} asc nulls first`,
      competitions.endDate,
    );

  return {
    live: live.length,
    finished: finished.length,
    removed: removed.length,
    ...(removalSkipped ? { removalSkipped } : {}),
    toArchive: notFrozen.map((c) => c.id),
  };
}

// ---------------------------------------------------------------------------
// Index d'une compétition : participants et clubs
// ---------------------------------------------------------------------------

/**
 * Index d'une compétition. La liste des clubs (code FFN, région) ne change pas :
 * `withClubs: false` l'omet lors des réindexations et économise une requête.
 */
export async function indexCompetition(
  { db, liveffn }: SyncDeps,
  competitionId: string,
  { withClubs = true }: { withClubs?: boolean } = {},
): Promise<number> {
  const [participants, clubs] = await Promise.all([
    liveffn.getParticipants(competitionId),
    withClubs ? liveffn.getStructures(competitionId) : Promise.resolve([]),
  ]);

  await upsertStructures(db, [
    ...clubs,
    ...participants.flatMap((p) => (p.structure ? [structureRow(p.structure)] : [])),
  ]);
  await upsertSwimmers(
    db,
    participants.map((p) => ({
      iuf: p.iuf,
      lastName: p.lastName,
      firstName: p.firstName,
      birthYear: p.birthYear,
      structureId: p.structure?.id ?? null,
    })),
  );

  // Liste des inscrits remplacée : les forfaits retirés de LiveFFN disparaissent de l'index
  const iufs = [...new Set(participants.map((p) => p.iuf))];
  if (iufs.length > 0) {
    await db
      .delete(competitionSwimmers)
      .where(
        and(
          eq(competitionSwimmers.competitionId, competitionId),
          notInArray(competitionSwimmers.swimmerIuf, iufs),
        ),
      );
    await inChunks(iufs, 1000, (chunk) =>
      db
        .insert(competitionSwimmers)
        .values(chunk.map((swimmerIuf) => ({ competitionId, swimmerIuf })))
        .onConflictDoNothing(),
    );
  }

  const now = new Date();
  await db
    .update(competitions)
    .set({
      lastSyncedAt: now,
      participantsSyncedAt: now,
      // Nombre annoncé par la liste à cette lecture : relire seulement s'il change
      indexedSwimmers: sql`${competitions.listedSwimmers}`,
    })
    .where(eq(competitions.id, competitionId));
  return iufs.length;
}

// ---------------------------------------------------------------------------
// Programme : tours d'épreuve et paramètres des séries
// ---------------------------------------------------------------------------

/**
 * Enregistre les tours du programme (idempotent). Pour une compétition active, cela permet
 * de retrouver la page des séries d'un engagement sans relire le programme sur LiveFFN.
 */
export async function syncProgramme(
  { db, liveffn }: SyncDeps,
  competitionId: string,
): Promise<number> {
  const programme = await liveffn.getProgramme(competitionId);
  await db
    .update(competitions)
    .set({ programmeSyncedAt: new Date() })
    .where(eq(competitions.id, competitionId));
  const programmeRows = programme.flatMap((session) =>
    session.events.flatMap((e) =>
      e.race
        ? [
            {
              competitionId,
              ffnEventId: e.eventId,
              label: e.label,
              distance: e.race.distance,
              stroke: e.race.stroke,
              gender: e.race.gender,
              isRelay: e.race.relayLegs !== null,
              round: e.round,
              category: e.category,
              startsAt: parisDateTime(session.date, e.time),
              heatsRef: e.heatsRef,
            },
          ]
        : [],
    ),
  );
  if (programmeRows.length > 0) {
    await db
      .insert(events)
      .values(programmeRows)
      .onConflictDoUpdate({
        target: [events.competitionId, events.label],
        set: {
          ffnEventId: sql`coalesce(excluded.ffn_event_id, ${events.ffnEventId})`,
          round: sql`excluded.round`,
          category: sql`excluded.category`,
          startsAt: sql`excluded.starts_at`,
          heatsRef: sql`coalesce(excluded.heats_ref, ${events.heatsRef})`,
          updatedAt: sql`now()`,
        },
      });
  }

  return programmeRows.length;
}

// ---------------------------------------------------------------------------
// Archivage d'une compétition terminée
// ---------------------------------------------------------------------------

export interface ArchiveReport {
  events: number;
  results: number;
  relayTeams: number;
  /** Résultats ignorés faute d'IUF et de correspondance fiable */
  unmatched: number;
  /** Libellés des tours de résultats sans tour correspondant en base (non enregistrés) */
  dropped: string[];
}

/** Ligne de `archive_pages` qui note une archive terminée sans aucun résultat */
export const EMPTY_ARCHIVE_MARK = "-";

/** Requêtes pour entamer une archive : inscrits, programme, index des résultats */
export const ARCHIVE_START_COST = 3;
/** Requêtes pour reprendre une archive entamée : index des résultats */
export const ARCHIVE_RESUME_COST = 1;

/** Où en est l'archive d'une compétition après ce passage */
export interface ArchiveProgress {
  /** Pages de résultats lues pendant ce passage */
  pages: number;
  /** Pages archivées au total (ce passage et les précédents) */
  pagesDone: number;
  /** Pages de l'index des résultats LiveFFN */
  pagesTotal: number;
  /** Toutes les pages sont archivées : la compétition peut être figée */
  complete: boolean;
  /**
   * Pages que le parseur ne reconnaît pas, laissées de côté (retentées au passage suivant) :
   * l'archive incomplète ne l'est pas faute de budget
   */
  unreadable: number;
}

/**
 * Délai après la fin de la compétition au-delà duquel une page de résultats illisible est
 * abandonnée (notée vide) : la compétition peut alors être figée avec les autres pages.
 */
export const UNREADABLE_PAGE_GIVE_UP_DAYS = 3;

/** Une page de résultats en échec est-elle sautée (archive poursuivie) plutôt que fatale ? */
export function skippablePageError(error: unknown): "empty" | "retry" | null {
  if (!isFfnError(error)) return null;
  // Listée mais introuvable : rien à archiver ici
  if (error.code === "NOT_FOUND") return "empty";
  // Le parseur ne reconnaît pas la page : les autres épreuves ne doivent pas attendre
  if (error.code === "SOURCE_CHANGED") return "retry";
  return null;
}

/**
 * Archivage reprenable d'une compétition terminée : chaque page de résultats (une épreuve LiveFFN,
 * tous ses tours) est enregistrée dès sa lecture et notée dans `archive_pages`. Le passage suivant
 * reprend aux pages restantes. `canRead(n)` dit si `n` requêtes de plus tiennent dans le budget :
 * l'archive s'arrête proprement dès qu'il manque. Le gel est l'affaire de `completeArchive`.
 */
export async function archiveCompetition(
  deps: SyncDeps,
  competitionId: string,
  {
    canRead = () => true,
    today = todayInParis(),
  }: { canRead?: (requests: number) => boolean; today?: string } = {},
): Promise<ArchiveReport & ArchiveProgress> {
  const { db, liveffn } = deps;
  const [competition] = await db
    .select()
    .from(competitions)
    .where(eq(competitions.id, competitionId));
  if (!competition) throw new Error(`Compétition ${competitionId} inconnue en base`);

  const progress: ArchiveReport & ArchiveProgress = {
    events: 0,
    results: 0,
    relayTeams: 0,
    unmatched: 0,
    dropped: [],
    pages: 0,
    pagesDone: 0,
    pagesTotal: 0,
    complete: false,
    unreadable: 0,
  };
  const end = competition.endDate ?? competition.startDate ?? today;
  const giveUpUnreadable = end < addDays(today, -UNREADABLE_PAGE_GIVE_UP_DAYS);
  const done = new Set(
    (
      await db
        .select({ ffnEventId: archivePages.ffnEventId })
        .from(archivePages)
        .where(
          and(
            eq(archivePages.competitionId, competitionId),
            ne(archivePages.ffnEventId, EMPTY_ARCHIVE_MARK),
          ),
        )
    ).map((r) => r.ffnEventId),
  );

  if (done.size === 0) {
    if (!canRead(ARCHIVE_START_COST)) return progress;
    // 1. Inscrits (rapprochement des résultats sans IUF) et tours du programme
    await indexCompetition(deps, competitionId, { withClubs: false });
    await syncProgramme(deps, competitionId);
  } else if (!canRead(ARCHIVE_RESUME_COST)) {
    return progress;
  }

  // 2. Pages de résultats pas encore archivées, une par une, tant que le budget le permet
  const index = await liveffn.getResultsIndex(competitionId);
  const ids = [...new Set(index.map((entry) => entry.eventId))];
  progress.pagesTotal = ids.length;
  const dropped = new Set<string>();
  for (const ffnEventId of ids) {
    if (done.has(ffnEventId)) continue;
    if (!canRead(1)) break;
    let results = 0;
    try {
      const page = await liveffn.getResults(competitionId, ffnEventId);
      const stored = await storeResultGroups(
        db,
        competitionId,
        page.groups.map((group) => ({ eventId: page.eventId, group })),
      );
      results = page.groups.reduce((n, g) => n + g.results.length, 0);
      progress.events += stored.events;
      progress.results += stored.results;
      progress.relayTeams += stored.relayTeams;
      progress.unmatched += stored.unmatched;
      for (const label of stored.dropped) dropped.add(label);
    } catch (error) {
      // Échec déjà journalisé par le client. Page introuvable : rien à archiver. Page illisible :
      // sautée, retentée au passage suivant, abandonnée quelques jours après la fin
      const skip = skippablePageError(error);
      if (!skip) throw error;
      if (skip === "retry" && !giveUpUnreadable) {
        progress.unreadable++;
        continue;
      }
    }
    await db
      .insert(archivePages)
      .values({ competitionId, ffnEventId, results })
      .onConflictDoUpdate({
        target: [archivePages.competitionId, archivePages.ffnEventId],
        set: { results, archivedAt: sql`now()` },
      });
    done.add(ffnEventId);
    progress.pages++;
  }
  progress.dropped = [...dropped];
  progress.pagesDone = ids.filter((id) => done.has(id)).length;
  progress.complete = progress.pagesDone === ids.length;

  // Données publiées mais perdues en route : signalées à l'administration
  const report = progress;
  const resource = liveffnResultsResource(competitionId);
  if (report.unmatched > 0) {
    deps.issues?.({
      source: "liveffn",
      kind: "UNMATCHED_RESULTS",
      resource,
      operation: "archive",
      message: `${report.unmatched} résultat${report.unmatched > 1 ? "s" : ""} individuel${report.unmatched > 1 ? "s" : ""} sans IUF ni nageur reconnu, non archivé${report.unmatched > 1 ? "s" : ""} (sur ${report.results})`,
      details: { competitionId, unmatched: report.unmatched, results: report.results },
    });
  }
  if (report.dropped.length > 0) {
    deps.issues?.({
      source: "liveffn",
      kind: "GROUP_DROPPED",
      resource,
      operation: "archive",
      message: `${report.dropped.length} tour${report.dropped.length > 1 ? "s" : ""} de résultats sans tour en base : ${report.dropped.slice(0, 5).join(", ")}${report.dropped.length > 5 ? "…" : ""}`,
      details: { competitionId, dropped: report.dropped.slice(0, 50) },
    });
  }
  return report;
}

/**
 * Au-delà de ce délai après la fin, une archive toujours vide est figée telle quelle. La liste
 * « récemment terminé » de LiveFFN ne garde que 13 à 15 jours (mesuré le 17/12/2026) : le gel
 * vient avant, sinon la compétition sortirait de la liste sans jamais être figée.
 */
export const EMPTY_ARCHIVE_GIVE_UP_DAYS = 10;

/**
 * Archive complète : gèle la compétition, sauf si aucun résultat n'est en base. Une page d'index
 * vide ou que le parseur ne lit plus ne doit pas figer à jamais une compétition sans résultats :
 * elle est notée (journal FFN, marque « vide ») et retentée un jour plus tard, puis figée vide
 * seulement 10 jours après sa fin. Renvoie true si la compétition est figée.
 */
export async function completeArchive(
  deps: SyncDeps,
  competitionId: string,
  { today = todayInParis() }: { today?: string } = {},
): Promise<boolean> {
  const { db } = deps;
  const [[stored], [competition]] = await Promise.all([
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(results)
      .innerJoin(events, eq(events.id, results.eventId))
      .where(eq(events.competitionId, competitionId)),
    db
      .select({ endDate: competitions.endDate, startDate: competitions.startDate })
      .from(competitions)
      .where(eq(competitions.id, competitionId)),
  ]);
  const end = competition?.endDate ?? competition?.startDate ?? today;
  const givenUp = end < addDays(today, -EMPTY_ARCHIVE_GIVE_UP_DAYS);
  if ((stored?.n ?? 0) === 0 && !givenUp) {
    deps.issues?.({
      source: "liveffn",
      kind: "EMPTY_ARCHIVE",
      resource: liveffnResultsResource(competitionId),
      operation: "archive",
      message: `Archive terminée sans aucun résultat : compétition non figée, retentée dans 24 h`,
      details: { competitionId },
    });
    // Pages relues à la prochaine tentative ; la marque retarde celle-ci d'un jour
    await db.delete(archivePages).where(eq(archivePages.competitionId, competitionId));
    await db
      .insert(archivePages)
      .values({ competitionId, ffnEventId: EMPTY_ARCHIVE_MARK, results: 0 });
    return false;
  }
  await freezeCompetition(db, competitionId);
  return true;
}

/** Ressource d'un échec d'archivage : la page d'index des résultats de la compétition */
const liveffnResultsResource = (competitionId: string) => liveffnUrls.resultsIndex(competitionId);

/** Une page de résultats LiveFFN : tous les tours d'une épreuve */
type ResultsPage = Awaited<ReturnType<LiveFfnClient["getResults"]>>;
export type ResultGroupInput = { eventId: string; group: ResultsPage["groups"][number] };

/**
 * Enregistre les classements lus sur LiveFFN : remplace ceux des tours présents dans `groups`,
 * jamais les autres. Un tour sans résultat n'efface rien (pas encore publié, ou page mal lue) :
 * une lecture ratée ne peut pas vider une compétition. En direct ces résultats sont provisoires ;
 * l'archive relit chaque page après la compétition.
 */
export async function storeResultGroups(
  db: Database,
  competitionId: string,
  groups: ResultGroupInput[],
): Promise<ArchiveReport> {
  groups = groups.filter(({ group }) => group.results.length > 0);
  // 3. Tours absents du programme (hors-concours…) créés à partir des résultats
  const existing = await db.select().from(events).where(eq(events.competitionId, competitionId));
  const eventIdByKey = new Map(
    existing.map((e) => [roundKey(eventRace(e), e.round, e.category, e.label), e.id]),
  );
  const missing = groups.filter(
    ({ group }) =>
      group.race &&
      !eventIdByKey.has(roundKey(group.race, group.round, group.category, group.label)),
  );
  if (missing.length > 0) {
    const created = await db
      .insert(events)
      .values(
        dedupeBy(missing, ({ group }) => group.label).map(({ eventId, group }) => ({
          competitionId,
          ffnEventId: eventId,
          label: group.label,
          distance: group.race?.distance ?? 0,
          stroke: group.race?.stroke ?? "NL",
          gender: group.race?.gender ?? "X",
          isRelay: group.race?.relayLegs != null,
          round: group.round,
          category: group.category,
          startsAt: parisDateTime(group.date, group.time),
        })),
      )
      .onConflictDoNothing()
      .returning();
    for (const e of created)
      eventIdByKey.set(roundKey(eventRace(e), e.round, e.category, e.label), e.id);
  }

  // 4. Nageurs et clubs vus dans les résultats (clés étrangères), rapprochement des résultats sans IUF
  const participants = await db
    .select({
      iuf: swimmers.iuf,
      lastName: swimmers.lastName,
      firstName: swimmers.firstName,
      birthYear: swimmers.birthYear,
      structureId: swimmers.structureId,
    })
    .from(competitionSwimmers)
    .innerJoin(swimmers, eq(swimmers.iuf, competitionSwimmers.swimmerIuf))
    .where(eq(competitionSwimmers.competitionId, competitionId));
  const match = createSwimmerMatcher(participants);
  const resolveIuf = (s: Result["swimmer"], structureId: string | null) =>
    s.iuf ??
    match({ lastName: s.lastName, firstName: s.firstName, birthYear: s.birthYear, structureId });

  const structureRows: StructureRow[] = [];
  const swimmerRows: SwimmerRow[] = [];
  for (const { group } of groups) {
    for (const r of group.results) {
      if (r.structure) structureRows.push(structureRow(r.structure));
      const people = r.relayLegs.length > 0 ? r.relayLegs.map((l) => l.swimmer) : [r.swimmer];
      for (const s of people) {
        if (!s.iuf) continue;
        swimmerRows.push({
          iuf: s.iuf,
          lastName: s.lastName,
          firstName: s.firstName,
          birthYear: s.birthYear,
          gender: group.race && group.race.gender !== "X" ? group.race.gender : null,
          structureId: r.structure?.id ?? null,
        });
      }
    }
  }
  await upsertStructures(db, structureRows);
  await upsertSwimmers(db, swimmerRows);

  // 5. Remplacement des résultats (idempotent). Un résultat individuel déjà en base garde son
  // identifiant (les cartes de partage y renvoient) ; les relais sont recréés.
  const touched = groups.flatMap(({ group }) => {
    const id = eventIdByKey.get(roundKey(group.race, group.round, group.category, group.label));
    return id ? [id] : [];
  });
  const eventIds = [...new Set(touched)];
  const existingIds = new Map<string, string>();
  if (eventIds.length > 0) {
    await db.delete(relayTeams).where(inArray(relayTeams.eventId, eventIds));
    const existing = await db
      .select({ id: results.id, eventId: results.eventId, swimmerIuf: results.swimmerIuf })
      .from(results)
      .where(inArray(results.eventId, eventIds));
    for (const r of existing)
      if (r.swimmerIuf) existingIds.set(`${r.eventId}|${r.swimmerIuf}`, r.id);
  }

  const resultRows: (typeof results.$inferInsert)[] = [];
  const splitRows: (typeof splits.$inferInsert)[] = [];
  const teamRows: (typeof relayTeams.$inferInsert)[] = [];
  const legRows: (typeof relayLegs.$inferInsert)[] = [];
  let unmatched = 0;
  const dropped = new Set<string>();

  for (const { group } of groups) {
    const eventId = eventIdByKey.get(
      roundKey(group.race, group.round, group.category, group.label),
    );
    if (!eventId) {
      if (group.results.length > 0) dropped.add(group.label);
      continue;
    }
    for (const r of group.results) {
      const id = randomUUID();
      const base = baseResult(id, eventId, r);
      if (group.race?.relayLegs != null) {
        const teamId = randomUUID();
        teamRows.push({
          id: teamId,
          eventId,
          structureId: r.structure?.id ?? null,
          name: r.structure?.name ?? "Relais",
        });
        for (const leg of r.relayLegs) {
          legRows.push({
            relayTeamId: teamId,
            legOrder: leg.order,
            swimmerIuf: resolveIuf(leg.swimmer, r.structure?.id ?? null),
            swimmerName: `${leg.swimmer.lastName} ${leg.swimmer.firstName}`.trim(),
            legTimeCs: leg.legTimeCs,
          });
        }
        resultRows.push({ ...base, relayTeamId: teamId });
      } else {
        const iuf = resolveIuf(r.swimmer, r.structure?.id ?? null);
        if (!iuf) {
          unmatched++;
          continue;
        }
        resultRows.push({ ...base, swimmerIuf: iuf });
      }
      for (const s of r.splits)
        splitRows.push({ resultId: id, distance: s.distance, cumulativeCs: s.cumulativeCs });
    }
  }

  // Un même nageur ne peut avoir qu'un résultat par tour (doublons éventuels de la source ignorés)
  const uniqueResults = dedupeBy(
    resultRows,
    (r) => `${r.eventId}|${r.swimmerIuf ?? r.relayTeamId}`,
  );
  // Identifiants repris des résultats déjà en base
  const reused = new Map<string, string>();
  for (const r of uniqueResults) {
    const previous = r.swimmerIuf ? existingIds.get(`${r.eventId}|${r.swimmerIuf}`) : undefined;
    if (previous && r.id) {
      reused.set(r.id, previous);
      r.id = previous;
    }
  }
  for (const sp of splitRows) sp.resultId = reused.get(sp.resultId) ?? sp.resultId;
  const keptIds = new Set(uniqueResults.map((r) => r.id));
  const stale = [...existingIds.values()].filter((id) => !keptIds.has(id));
  await inChunks(stale, 500, (chunk) => db.delete(results).where(inArray(results.id, chunk)));
  await inChunks([...reused.values()], 500, (chunk) =>
    db.delete(splits).where(inArray(splits.resultId, chunk)),
  );
  await inChunks(teamRows, 500, (chunk) => db.insert(relayTeams).values(chunk));
  await inChunks(
    dedupeBy(legRows, (l) => `${l.relayTeamId}|${l.legOrder}`),
    500,
    (chunk) => db.insert(relayLegs).values(chunk),
  );
  await inChunks(uniqueResults, 400, (chunk) =>
    db
      .insert(results)
      .values(chunk)
      .onConflictDoUpdate({
        target: results.id,
        set: {
          status: sql`excluded.status`,
          statusDetail: sql`excluded.status_detail`,
          horsConcours: sql`excluded.hors_concours`,
          rank: sql`excluded.rank`,
          timeCs: sql`excluded.time_cs`,
          points: sql`excluded.points`,
          reactionCs: sql`excluded.reaction_cs`,
          qualification: sql`excluded.qualification`,
          remark: sql`excluded.remark`,
          updatedAt: sql`now()`,
        },
      }),
  );
  await inChunks(
    dedupeBy(
      splitRows.filter((s) => keptIds.has(s.resultId)),
      (s) => `${s.resultId}|${s.distance}`,
    ),
    1000,
    (chunk) => db.insert(splits).values(chunk),
  );

  return {
    events: eventIds.length,
    results: uniqueResults.length,
    relayTeams: teamRows.length,
    unmatched,
    dropped: [...dropped],
  };
}

/** Gèle une compétition : elle ne sera plus jamais redemandée à LiveFFN */
export async function freezeCompetition(db: Database, competitionId: string) {
  await db
    .update(competitions)
    .set({ status: "frozen", frozenAt: new Date(), updatedAt: sql`now()` })
    .where(eq(competitions.id, competitionId));
  // Progression de l'archive : inutile une fois figée
  await db.delete(archivePages).where(eq(archivePages.competitionId, competitionId));
}

function baseResult(id: string, eventId: string, r: Result): typeof results.$inferInsert {
  return {
    id,
    eventId,
    status: r.status,
    statusDetail: r.statusDetail,
    horsConcours: r.horsConcours,
    rank: r.rank,
    timeCs: r.timeCs,
    points: r.points,
    qualification: r.qualification,
    remark: r.remark,
  };
}

function dedupeBy<T>(rows: T[], key: (row: T) => string): T[] {
  return [...new Map(rows.map((r) => [key(r), r])).values()];
}

// ---------------------------------------------------------------------------
// Orchestration
// ---------------------------------------------------------------------------

export interface SyncOptions {
  /**
   * Budget de requêtes LiveFFN par passage. Au-delà d'environ 150 requêtes d'affilée
   * (2 s d'écart), LiveFFN a répondu 403 : le budget reste en dessous.
   */
  maxRequests?: number;
  /** Plafond de compétitions indexées par passage */
  maxIndex?: number;
  /**
   * Compétitions archivées (entamées ou reprises) au plus par passage. L'archive est reprenable :
   * elle avance tant que le budget le permet (3 requêtes pour l'entamer, 1 pour la reprendre,
   * puis 1 par épreuve) et reprend au passage suivant.
   */
  maxArchive?: number;
  /**
   * Délai avant réindexation d'une compétition active, selon son urgence :
   * en cours, qui commence dans la semaine, plus lointaine
   */
  reindexAfterMs?: { ongoing: number; soon: number; later: number };
  /** Nageurs suivis dont l'historique Extranat est rafraîchi par passage (2 requêtes chacun) */
  maxHistory?: number;
}

export interface SyncReport {
  list: CompetitionListReport;
  /** `swimmers` : null si seuls le programme a été relu */
  indexed: Array<{ id: string; swimmers: number | null }>;
  /** Compétitions vérifiées sans requête : rien n'avait bougé */
  unchanged: number;
  /**
   * Compétitions archivées et figées pendant ce passage (comptes de ce passage seulement).
   * `dropped` : nombre de tours non enregistrés (le détail est dans le journal FFN)
   */
  archived: Array<ArchiveEntry>;
  /** Archives avancées mais pas terminées (reprises au passage suivant) */
  archiving?: Array<ArchiveEntry>;
  histories: number;
  errors: Array<{ id: string; step: string; message: string }>;
  /** La source a refusé l'accès : le passage s'est arrêté pour ne pas aggraver le blocage */
  blocked: boolean;
  /** Requêtes envoyées aux sources pendant le passage */
  requests?: RequestCounts;
  /** Requêtes LiveFFN envoyées au moment du blocage (pour situer le seuil de la source) */
  blockedAfterRequests?: number;
  /** Compétitions à indexer laissées au passage suivant faute de budget */
  deferred: number;
  /** Compétitions fermées sur LiveFFN : ignorées, ce n'est pas une erreur */
  closed: string[];
  /** Archives terminées sans aucun résultat : non figées, retentées un jour plus tard */
  emptyArchives?: string[];
}

export type ArchiveEntry = { id: string; dropped: number } & Omit<ArchiveReport, "dropped"> &
  Omit<ArchiveProgress, "complete">;

const isBlocked = (error: unknown) => isFfnError(error) && error.code === "BLOCKED";

const HOUR_MS = 60 * 60 * 1000;

/** En cours : à chaque passage horaire ; dans la semaine : toutes les 3 h ; au-delà : chaque jour */
export const DEFAULT_REINDEX_AFTER_MS = {
  ongoing: 50 * 60 * 1000,
  soon: 3 * HOUR_MS,
  later: 24 * HOUR_MS,
};

export const DEFAULT_MAX_REQUESTS = 120;

/** Participants relus au moins une fois par jour, même si la liste annonce le même nombre */
const PARTICIPANTS_MAX_AGE_MS = 24 * HOUR_MS;
/** Programme d'une compétition proche relu au moins toutes les 6 h (horaires ajustés) */
const PROGRAMME_MAX_AGE_MS = 6 * HOUR_MS;
/** Un tour qui commence dans ces heures-là sans séries publiées : programme relu à chaque fois */
const HEATS_PENDING_WINDOW_HOURS = 36;

/**
 * Budget gardé pour indexer les compétitions à venir après l'archivage (au plus ce qu'elles
 * coûtent) : l'archive prend le reste.
 */
const INDEX_RESERVE_AFTER_ARCHIVE = 30;

/** Urgence d'une compétition active : 0 en cours, 1 dans la semaine, 2 plus tard */
export type Urgency = 0 | 1 | 2;

export interface IndexCandidate {
  id: string;
  urgency: Urgency;
  neverIndexed: boolean;
  hasProgramme: boolean;
  /**
   * Participants à relire : le nombre de nageurs annoncé par la liste LiveFFN a changé depuis
   * la dernière lecture (ou est inconnu), ou cette lecture date de plus d'un jour
   */
  participantsChanged: boolean;
  /**
   * Programme à relire (compétition proche) : un tour des prochaines heures attend encore ses
   * séries, ou la dernière lecture est ancienne (horaires ajustés)
   */
  programmeDue: boolean;
}

/**
 * Ce qu'il faut relire pour indexer une compétition : les participants si leur nombre a changé ;
 * les clubs au premier passage seulement ; le programme s'il manque ou s'il est attendu (séries
 * à publier, horaires). Coût nul : rien n'a bougé, aucune requête.
 */
export function indexPlan(c: IndexCandidate): {
  withParticipants: boolean;
  withClubs: boolean;
  withProgramme: boolean;
  cost: number;
} {
  const withParticipants = c.neverIndexed || c.participantsChanged;
  const withClubs = c.neverIndexed;
  const withProgramme = c.neverIndexed || !c.hasProgramme || (c.urgency < 2 && c.programmeDue);
  return {
    withParticipants,
    withClubs,
    withProgramme,
    cost: Number(withParticipants) + Number(withClubs) + Number(withProgramme),
  };
}

export async function runSync(deps: SyncDeps, options: SyncOptions = {}): Promise<SyncReport> {
  const {
    maxRequests = DEFAULT_MAX_REQUESTS,
    maxIndex = 200,
    maxArchive = 20,
    reindexAfterMs = DEFAULT_REINDEX_AFTER_MS,
    maxHistory = 10,
  } = options;
  const log = deps.log ?? (() => {});
  const spent = () => deps.requestCounts?.().liveffn ?? 0;
  const remaining = () => maxRequests - spent();
  const report: SyncReport = {
    list: await syncCompetitionList(deps),
    indexed: [],
    archived: [],
    histories: 0,
    errors: [],
    blocked: false,
    deferred: 0,
    unchanged: 0,
    closed: [],
  };
  const done = () => {
    if (deps.requestCounts) report.requests = deps.requestCounts();
    return report;
  };
  /** Enregistre l'erreur ; renvoie true si la source bloque et qu'il faut tout arrêter */
  const failed = (id: string, step: string, error: unknown) => {
    report.errors.push({ id, step, message: errorMessage(error) });
    if (!isBlocked(error)) return false;
    report.blocked = true;
    report.blockedAfterRequests = spent();
    log(`source bloquée après ${spent()} requêtes : arrêt du passage`);
    return true;
  };
  log(
    `liste : ${report.list.live} en cours/à venir, ${report.list.finished} terminées, ${report.list.removed} retirées${report.list.removalSkipped ? ` (${report.list.removalSkipped} retraits suspects non appliqués)` : ""}`,
  );

  // Compétitions actives à (ré)indexer, par urgence puis niveau ; à égalité, jamais indexées d'abord
  const today = todayInParis();
  const weekAhead = addDays(today, 7);
  const now = Date.now();
  const ongoing = sql`${competitions.startDate} <= ${today} and coalesce(${competitions.endDate}, ${competitions.startDate}) >= ${today}`;
  const soon = sql`${competitions.startDate} <= ${weekAhead}`;
  const staleSince = (ms: number) => sql`${competitions.lastSyncedAt} < ${new Date(now - ms)}`;
  const candidates: IndexCandidate[] = (
    await deps.db
      .select({
        id: competitions.id,
        urgency: sql<number>`case when ${ongoing} then 0 when ${soon} then 1 else 2 end`,
        neverIndexed: sql<boolean>`${competitions.lastSyncedAt} is null`,
        // Noms qualifiés à la main : Drizzle ne préfixe pas les colonnes dans une sous-requête
        hasProgramme: sql<boolean>`exists (select 1 from "events" as e where e.competition_id = "competitions"."id")`,
        participantsChanged: sql<boolean>`(${competitions.listedSwimmers} is null
          or ${competitions.indexedSwimmers} is distinct from ${competitions.listedSwimmers}
          or ${competitions.participantsSyncedAt} is null
          or ${competitions.participantsSyncedAt} < ${new Date(now - PARTICIPANTS_MAX_AGE_MS)})`,
        programmeDue: sql<boolean>`(${competitions.programmeSyncedAt} is null
          or ${competitions.programmeSyncedAt} < ${new Date(now - PROGRAMME_MAX_AGE_MS)}
          or exists (select 1 from "events" as e where e.competition_id = "competitions"."id"
            and e.heats_ref is null
            and e.starts_at between now() - interval '1 hour'
              and now() + make_interval(hours => ${HEATS_PENDING_WINDOW_HOURS})))`,
      })
      .from(competitions)
      .where(
        and(
          eq(competitions.status, "active"),
          sql`(${competitions.lastSyncedAt} is null
            or (${ongoing} and ${staleSince(reindexAfterMs.ongoing)})
            or (not (${ongoing}) and ${soon} and ${staleSince(reindexAfterMs.soon)})
            or (not (${soon}) and ${staleSince(reindexAfterMs.later)}))`,
        ),
      )
      .orderBy(
        sql`case when ${ongoing} then 0 when ${soon} then 1 else 2 end`,
        // À urgence égale, les plus hauts niveaux d'abord (budget juste le lundi matin)
        levelRank,
        sql`${competitions.lastSyncedAt} asc nulls first`,
        competitions.startDate,
      )
      .limit(maxIndex)
  ).map((c) => ({ ...c, urgency: Number(c.urgency) as Urgency }));

  /** Indexe tant que le budget le permet ; renvoie false si la source bloque */
  const indexAll = async (list: IndexCandidate[]) => {
    for (const [position, candidate] of list.entries()) {
      const plan = indexPlan(candidate);
      if (plan.cost > remaining()) {
        report.deferred += list.length - position;
        return true;
      }
      // Rien n'a bougé (même nombre de nageurs, programme à jour) : aucune requête
      if (plan.cost === 0) {
        await deps.db
          .update(competitions)
          .set({ lastSyncedAt: new Date() })
          .where(eq(competitions.id, candidate.id));
        report.unchanged++;
        continue;
      }
      try {
        const swimmers = plan.withParticipants
          ? await indexCompetition(deps, candidate.id, { withClubs: plan.withClubs })
          : null;
        // Programme en base : la page d'un nageur retrouve ses séries sans relire LiveFFN
        if (plan.withProgramme) await syncProgramme(deps, candidate.id);
        if (!plan.withParticipants)
          await deps.db
            .update(competitions)
            .set({ lastSyncedAt: new Date() })
            .where(eq(competitions.id, candidate.id));
        report.indexed.push({ id: candidate.id, swimmers });
      } catch (error) {
        if (isFfnError(error) && error.code === "COMPETITION_CLOSED")
          report.closed.push(candidate.id);
        else if (failed(candidate.id, "index", error)) return false;
        // Une compétition fermée ou en erreur n'est pas retentée immédiatement
        await deps.db
          .update(competitions)
          .set({ lastSyncedAt: new Date() })
          .where(eq(competitions.id, candidate.id));
      }
    }
    return true;
  };

  // 1. Compétitions en cours : ce que les visiteurs consultent en ce moment
  if (!(await indexAll(candidates.filter((c) => c.urgency === 0)))) return done();

  // 2. Archivage, tant que le budget le permet : une compétition terminée ne bouge plus, et
  // l'archive reprend au passage suivant là où celui-ci s'arrête
  const upcoming = candidates.filter((c) => c.urgency > 0);
  const reserve = Math.min(
    INDEX_RESERVE_AFTER_ARCHIVE,
    upcoming.reduce((n, c) => n + indexPlan(c).cost, 0),
  );
  const canRead = (requests: number) => remaining() - requests >= reserve;
  for (const id of report.list.toArchive.slice(0, maxArchive)) {
    if (!canRead(ARCHIVE_RESUME_COST)) break;
    try {
      const archived = await archiveCompetition(deps, id, { canRead, today });
      const { dropped, complete, ...counts } = archived;
      const entry: ArchiveEntry = { id, ...counts, dropped: dropped.length };
      if (!complete) {
        if (archived.pages > 0 || archived.unreadable > 0) {
          report.archiving = [...(report.archiving ?? []), entry];
          log(
            `archive ${id} en cours : ${archived.pagesDone}/${archived.pagesTotal} épreuves, ${archived.results} résultats ce passage${archived.unreadable > 0 ? `, ${archived.unreadable} pages illisibles retentées` : ""}`,
          );
        }
        // Seules des pages illisibles manquent : les compétitions suivantes ne les attendent pas
        if (archived.pagesDone + archived.unreadable === archived.pagesTotal) continue;
        // Budget épuisé : la suite au prochain passage
        break;
      }
      if (await completeArchive(deps, id, { today: todayInParis() })) {
        report.archived.push(entry);
        log(
          `archivée ${id} : ${archived.pagesTotal} épreuves, ${archived.results} résultats ce passage, ${archived.unmatched} sans correspondance`,
        );
      } else {
        report.emptyArchives = [...(report.emptyArchives ?? []), id];
        log(`archive ${id} sans aucun résultat : non figée, retentée dans 24 h`);
        // Retentée après les autres
        await deps.db
          .update(competitions)
          .set({ lastSyncedAt: new Date() })
          .where(eq(competitions.id, id));
      }
    } catch (error) {
      if (isFfnError(error) && error.code === "COMPETITION_CLOSED") report.closed.push(id);
      else if (failed(id, "archive", error)) return done();
      // Retentée après les autres compétitions à archiver
      await deps.db
        .update(competitions)
        .set({ lastSyncedAt: new Date() })
        .where(eq(competitions.id, id));
    }
  }

  // 3. Compétitions à venir, avec le budget restant
  if (!(await indexAll(candidates.filter((c) => c.urgency > 0)))) return done();
  log(
    `indexées : ${report.indexed.length}, inchangées : ${report.unchanged}, reportées : ${report.deferred}, fermées : ${report.closed.length}, erreurs : ${report.errors.length}, archives en attente : ${report.list.toArchive.length - report.archived.length}, en cours : ${report.archiving?.length ?? 0}`,
  );

  // Historique Extranat des nageurs suivis, au plus une fois par semaine chacun
  if (deps.extranat) {
    const stale = await listFollowedNeedingHistory(
      deps.db,
      new Date(Date.now() - HISTORY_MAX_AGE_MS),
      maxHistory,
    );
    for (const iuf of stale) {
      try {
        await getSwimmerHistory({ db: deps.db, extranat: deps.extranat }, iuf, { force: true });
        report.histories++;
      } catch (error) {
        report.errors.push({ id: iuf, step: "history", message: errorMessage(error) });
        if (isBlocked(error)) {
          report.blocked = true;
          log("Extranat bloqué : arrêt des historiques");
          break;
        }
      }
    }
    log(`historiques Extranat rafraîchis : ${report.histories}`);
  }

  // Ménage : compteurs de débit d'hier, vieux incidents, classements locaux anciens
  await purgeRateLimits(deps.db).catch(() => undefined);
  await purgeFfnIssues(deps.db).catch(() => undefined);
  await purgeLocalRankings(deps.db).catch(() => undefined);
  return done();
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}
