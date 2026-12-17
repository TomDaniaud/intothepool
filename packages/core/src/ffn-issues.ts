/**
 * Journal des lectures FFN ratées, pour l'administration.
 *
 * Deux origines :
 * - les erreurs du client `@intothepool/ffn` (requête ou parseur), reçues par son crochet `onError` ;
 * - les « échecs silencieux » détectés ici : la source avait des données, mais l'app ne les a pas
 *   exploitées (tour introuvable dans la page de résultats, résultats sans nageur reconnu…).
 *
 * Les entrées sont agrégées par (source, type, ressource) : une répétition incrémente un compteur
 * et met à jour la dernière occurrence, le volume reste borné par le nombre de ressources lues.
 */
import { type FfnErrorCode, type FfnErrorEvent, PLAFOND_MESSAGE } from "@intothepool/ffn";
import { desc, lt, sql } from "drizzle-orm";
import type { Database } from "./db/client";
import { ffnIssues } from "./db/schema";
import { type RaceFields, roundKey } from "./sync/rounds";

export type FfnIssueSource = FfnErrorEvent["source"];

/** Échecs silencieux : aucune erreur levée, mais des données de la source perdues en route */
export type SilentIssueKind =
  /** La page de résultats a ce tour, mais sous une autre catégorie (ex. C1, C2… pour les Maîtres) */
  | "ROUND_MISMATCH"
  /** Tour passé depuis longtemps, toujours absent de la page de résultats */
  | "ROUND_MISSING"
  /** Résultats individuels écartés à l'archivage : ni IUF ni nageur reconnu */
  | "UNMATCHED_RESULTS"
  /** Tours de résultats sans tour correspondant en base : non enregistrés */
  | "GROUP_DROPPED"
  /** Archive terminée sans aucun résultat en base : compétition non figée, retentée */
  | "EMPTY_ARCHIVE";

export type FfnIssueKind = FfnErrorCode | SilentIssueKind | "UNKNOWN";

/** Où la lecture a eu lieu */
export type FfnIssueContext = "sync" | "web";

export interface FfnIssue {
  source: FfnIssueSource;
  kind: FfnIssueKind;
  /** Clé d'agrégation : URL lue, ou URL + tour pour un échec silencieux */
  resource: string;
  operation?: string | null;
  message: string;
  status?: number | null;
  details?: Record<string, unknown> | null;
}

/** Libellés et gravité des types, pour l'administration */
export const FFN_ISSUE_KINDS: Record<FfnIssueKind, { label: string; expected: boolean }> = {
  NETWORK: { label: "Réseau", expected: false },
  TIMEOUT: { label: "Délai dépassé", expected: false },
  HTTP: { label: "Erreur HTTP", expected: false },
  BLOCKED: { label: "Accès refusé", expected: false },
  // Courants et souvent normaux : page pas encore publiée, compétition fermée
  NOT_FOUND: { label: "Introuvable", expected: true },
  COMPETITION_CLOSED: { label: "Compétition fermée", expected: true },
  SOURCE_CHANGED: { label: "Page non reconnue", expected: false },
  UNKNOWN: { label: "Erreur inattendue", expected: false },
  ROUND_MISMATCH: { label: "Tour non rapproché", expected: false },
  ROUND_MISSING: { label: "Tour absent des résultats", expected: false },
  UNMATCHED_RESULTS: { label: "Résultats sans nageur", expected: false },
  GROUP_DROPPED: { label: "Tours non enregistrés", expected: false },
  EMPTY_ARCHIVE: { label: "Archive sans résultat", expected: false },
};

/** Purge : entrées sans nouvelle occurrence depuis ce délai */
export const FFN_ISSUES_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

const MAX_TEXT = 500;
const cut = (text: string) => (text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT - 1)}…` : text);

/** Convertit un échec signalé par le client FFN en entrée du journal */
export function issueFromError(event: FfnErrorEvent): FfnIssue {
  const { error, source, operation, url } = event;
  const ffn = isFfnErrorLike(error) ? error : null;
  const kind: FfnIssueKind = ffn?.code ?? "UNKNOWN";
  const status = ffn?.status ?? null;
  // Le disjoncteur et le plafond du site refusent toutes les URLs sans toucher au réseau :
  // une seule entrée pour chacun
  const message = error instanceof Error ? error.message : String(error);
  const resource =
    kind === "BLOCKED" && status === null
      ? `${source}:${message === PLAFOND_MESSAGE ? "plafond" : "disjoncteur"}`
      : (url ?? `${source}:${operation}`);
  return {
    source,
    kind,
    resource: cut(resource),
    operation,
    message: cut(message),
    status,
  };
}

/**
 * Reconnaît une FfnError sans `instanceof` : le client peut venir d'une autre copie du paquet
 * (bundle de l'app et de core distincts).
 */
function isFfnErrorLike(error: unknown): error is { code: FfnErrorCode; status?: number } {
  return (
    error instanceof Error &&
    error.name === "FfnError" &&
    typeof (error as { code?: unknown }).code === "string"
  );
}

// ---------------------------------------------------------------------------
// Enregistrement
// ---------------------------------------------------------------------------

const keyOf = (i: FfnIssue) => `${i.source}|${i.kind}|${i.resource}`;

export interface FfnIssueRecorder {
  /** Note un échec (en mémoire) ; les répétitions sont regroupées jusqu'au prochain `flush` */
  record(issue: FfnIssue): void;
  /** Écrit les échecs notés ; ne lève jamais (le journal ne doit pas casser l'appelant) */
  flush(): Promise<void>;
}

/**
 * Enregistreur à mémoire tampon : une écriture par `flush`, quel que soit le nombre d'échecs.
 * Le cron vide le tampon en fin de passage ; l'app web après chaque réponse.
 */
export function createFfnIssueRecorder(
  db: Database,
  context: FfnIssueContext,
  onFlushError: (error: unknown) => void = (error) =>
    console.error("Journal FFN non enregistré", error),
): FfnIssueRecorder {
  let pending = new Map<string, { issue: FfnIssue; count: number; at: Date }>();
  return {
    record(issue) {
      const key = keyOf(issue);
      const previous = pending.get(key);
      pending.set(key, { issue, count: (previous?.count ?? 0) + 1, at: new Date() });
    },
    async flush() {
      if (pending.size === 0) return;
      const batch = [...pending.values()];
      pending = new Map();
      try {
        await upsertFfnIssues(db, context, batch);
      } catch (error) {
        onFlushError(error);
      }
    },
  };
}

/** Ajoute des occurrences au journal (une ligne par clé, compteur incrémenté) */
export async function upsertFfnIssues(
  db: Database,
  context: FfnIssueContext,
  entries: Array<{ issue: FfnIssue; count: number; at: Date }>,
): Promise<void> {
  if (entries.length === 0) return;
  await db
    .insert(ffnIssues)
    .values(
      entries.map(({ issue, count, at }) => ({
        source: issue.source,
        kind: issue.kind,
        resource: issue.resource,
        operation: issue.operation ?? null,
        context,
        message: issue.message,
        status: issue.status ?? null,
        details: issue.details ?? null,
        count,
        firstSeenAt: at,
        lastSeenAt: at,
      })),
    )
    .onConflictDoUpdate({
      target: [ffnIssues.source, ffnIssues.kind, ffnIssues.resource],
      set: {
        count: sql`${ffnIssues.count} + excluded.count`,
        lastSeenAt: sql`greatest(${ffnIssues.lastSeenAt}, excluded.last_seen_at)`,
        operation: sql`excluded.operation`,
        context: sql`excluded.context`,
        message: sql`excluded.message`,
        status: sql`excluded.status`,
        details: sql`excluded.details`,
      },
    });
}

export interface FfnIssueRow {
  id: string;
  source: string;
  kind: string;
  resource: string;
  operation: string | null;
  context: string;
  message: string;
  status: number | null;
  details: unknown;
  count: number;
  firstSeenAt: Date;
  lastSeenAt: Date;
}

/** Entrées du journal, les plus récentes d'abord */
export async function listFfnIssues(db: Database, limit = 200): Promise<FfnIssueRow[]> {
  return db.select().from(ffnIssues).orderBy(desc(ffnIssues.lastSeenAt)).limit(limit);
}

/** Supprime les entrées sans nouvelle occurrence depuis la durée de rétention */
export async function purgeFfnIssues(db: Database, now: Date = new Date()): Promise<void> {
  await db
    .delete(ffnIssues)
    .where(lt(ffnIssues.lastSeenAt, new Date(now.getTime() - FFN_ISSUES_RETENTION_MS)));
}

// ---------------------------------------------------------------------------
// Échecs silencieux
// ---------------------------------------------------------------------------

/** Délai après le départ d'un tour au-delà duquel son absence des résultats est anormale */
export const ROUND_MISSING_AFTER_MS = 3 * 60 * 60 * 1000;

interface RoundRef {
  race: RaceFields;
  round: string | null;
  category: string | null;
  label: string;
  startsAt: Date | null;
}
interface ResultGroupLike {
  race: RaceFields | null;
  round: string | null;
  category: string | null;
  label: string;
  results: readonly unknown[];
}

/**
 * Un tour du programme qu'on ne retrouve pas dans la page de résultats de son épreuve :
 * - même nage et même tour publiés sous d'autres catégories → rapprochement raté (immédiat) ;
 * - rien du tout longtemps après le départ → résultats probablement perdus.
 * Renvoie null quand l'absence est normale (tour récent, pas encore publié).
 */
export function findRoundGap(
  event: RoundRef,
  groups: readonly ResultGroupLike[],
  url: string,
  now: Date = new Date(),
): FfnIssue | null {
  const key = roundKey(event.race, event.round, event.category, event.label);
  const found = groups.find(
    (g) => g.race && roundKey(g.race, g.round, g.category, g.label) === key,
  );
  if (found && found.results.length > 0) return null;

  const sameRound = roundKey(event.race, event.round, null, event.label);
  const siblings = groups.filter(
    (g) => g.race && g.results.length > 0 && roundKey(g.race, g.round, null, g.label) === sameRound,
  );
  const details = {
    label: event.label,
    category: event.category,
    published: groups.map((g) => g.label),
  };
  if (siblings.length > 0) {
    return {
      source: "liveffn",
      kind: "ROUND_MISMATCH",
      resource: cut(`${url}#${event.label}`),
      operation: "getResults",
      message: cut(
        `« ${event.label} » publié sous d'autres catégories : ${siblings.map((g) => g.label).join(", ")}`,
      ),
      details,
    };
  }
  const late =
    event.startsAt !== null && now.getTime() - event.startsAt.getTime() > ROUND_MISSING_AFTER_MS;
  if (late) {
    return {
      source: "liveffn",
      kind: "ROUND_MISSING",
      resource: cut(`${url}#${event.label}`),
      operation: "getResults",
      message: cut(
        `« ${event.label} » toujours absent des résultats ${Math.round((now.getTime() - (event.startsAt?.getTime() ?? 0)) / 3_600_000)} h après le départ (${groups.length} tours publiés)`,
      ),
      details,
    };
  }
  return null;
}
