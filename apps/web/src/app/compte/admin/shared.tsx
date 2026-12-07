/**
 * Briques de l'administration, partagées par l'aperçu (/compte/admin) et les pages complètes
 * de chaque section (passages, compétitions en cours, erreurs, comptes).
 */
import "server-only";
import {
  type AccountRow,
  type CompetitionFreshness,
  FFN_ISSUE_KINDS,
  type FfnIssueKind,
  type FfnIssueRow,
  type SyncErrorEntry,
  type SyncHealth,
  type SyncRunSummary,
} from "@intothepool/core";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { RoleSetting } from "@/components/account-settings";
import { ListRow, StatusBadge, Tile, Tiles } from "@/components/ui";
import { getUserAccount, isAdminAccount } from "@/lib/auth/admin";
import { getCurrentUser } from "@/lib/auth/server";
import { agoLabel, humanizeCategories } from "@/lib/format";

/** Lignes montrées dans l'aperçu d'une section ; le titre ouvre la liste complète */
export const PREVIEW = 3;

/** Compte connecté, ou 404 s'il n'est pas administrateur */
export async function requireAdmin() {
  const user = await getCurrentUser();
  const account = await getUserAccount(user);
  if (!user || !account || !isAdminAccount(account)) notFound();
  return { user, account, superadmin: account.role === "superadmin" };
}

/** Un passage sans fin au-delà de ce délai a été interrompu (le job GitHub dure quelques minutes) */
const STALE_RUN_MS = 60 * 60 * 1000;
/** Au-delà, une compétition en cours n'a pas été relue au dernier passage horaire */
const STALE_COMPETITION_MS = 70 * 60 * 1000;

const nf = new Intl.NumberFormat("fr-FR");
export const fmt = (n: number) => nf.format(n);
export const runDate = new Intl.DateTimeFormat("fr-FR", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Paris",
});
export const ago = (d: Date | null, now: Date) => (d ? agoLabel(d, now) : "jamais");
const plural = (n: number, word: string) => `${fmt(n)} ${word}${n > 1 ? "s" : ""}`;

function formatDuration(ms: number | null): string {
  if (ms == null) return "—";
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")}`;
}

export function StatTiles({ items }: { items: Array<{ big: ReactNode; small: string }> }) {
  return (
    <Tiles columns="repeat(3, minmax(0, 1fr))">
      {items.map((i, n) => (
        <Tile
          key={i.small}
          big={i.big}
          small={i.small}
          // Chaque rangée s'aligne sur la marge de page, pas seulement la première case
          className={`bg-tile ${n % 3 === 0 ? "pl-4" : ""}`}
          smallClassName="text-text-secondary"
        />
      ))}
    </Tiles>
  );
}

// ---------------------------------------------------------------------------
// État de la synchro
// ---------------------------------------------------------------------------

/** Phrase d'état de la synchro LiveFFN, la plus grave d'abord */
export function healthSentence(h: SyncHealth["liveffn"], now: Date): string {
  const last = ago(h.lastFinishedAt, now);
  switch (h.tone) {
    case "blocked":
      return `LiveFFN a refusé l'accès au dernier passage (${last}). Dernier passage réussi : ${ago(h.lastSuccessAt, now)}.`;
    case "failing":
      return `Le dernier passage (${last}) s'est terminé en erreur. Dernier passage réussi : ${ago(h.lastSuccessAt, now)}.`;
    case "late":
      return `Aucun passage terminé depuis ${last.replace("il y a ", "")} : ${plural(h.missedRuns, "passage")} horaire${h.missedRuns > 1 ? "s" : ""} manqué${h.missedRuns > 1 ? "s" : ""}. Vérifier le déclencheur (cron-job.org, GitHub Actions).`;
    case "saturated":
      return `Budget épuisé : le dernier passage (${last}) a utilisé ${h.lastRequests ?? "?"} requêtes sur ${h.budget} et reporté ${plural(h.lastDeferred, "compétition")}. ${plural(h.saturatedRuns24h, "passage")} saturé${h.saturatedRuns24h > 1 ? "s" : ""} sur ${fmt(h.runs24h)} en 24 h, ${plural(h.archived24h, "archive")}.`;
    default:
      return `Synchro à jour : dernier passage ${last}, ${h.lastRequests ?? "?"} requêtes sur ${h.budget}.`;
  }
}

export function SyncTone({ tone }: { tone: SyncHealth["liveffn"]["tone"] }) {
  const labels = {
    ok: ["done", "À jour"],
    saturated: ["partial", "Saturée"],
    late: ["soon", "En retard"],
    failing: ["partial", "Erreurs"],
    blocked: ["partial", "Bloquée"],
  } as const;
  const [badge, label] = labels[tone];
  return <StatusBadge tone={badge}>{label}</StatusBadge>;
}

export function SyncHealthTiles({ health, now }: { health: SyncHealth; now: Date }) {
  const h = health.liveffn;
  const stale = health.ongoing.filter(
    (c) => !c.lastSyncedAt || now.getTime() - c.lastSyncedAt.getTime() > STALE_COMPETITION_MS,
  ).length;
  return (
    <StatTiles
      items={[
        { big: ago(h.lastSuccessAt, now), small: "Dernier passage réussi" },
        {
          big: h.lastRequests != null ? `${fmt(h.lastRequests)}/${h.budget}` : "—",
          small: "Budget LiveFFN",
        },
        { big: `${fmt(h.saturatedRuns24h)}/${fmt(h.runs24h)}`, small: "Passages saturés 24 h" },
        {
          big: `${fmt(stale)}/${fmt(health.ongoing.length)}`,
          small: "Non relues 70 min",
        },
        { big: `${fmt(h.archived24h)}/${fmt(h.toArchive ?? 0)}`, small: "Archivées 24 h" },
        { big: ago(health.extranat.lastSyncedAt, now), small: "Dernier historique Extranat" },
      ]}
    />
  );
}

// ---------------------------------------------------------------------------
// Lignes des listes (aperçu et pages complètes)
// ---------------------------------------------------------------------------

export function FreshnessRow({ c, now }: { c: CompetitionFreshness; now: Date }) {
  const age = c.lastSyncedAt ? now.getTime() - c.lastSyncedAt.getTime() : Infinity;
  const missing = c.startedEvents - c.startedWithResults;
  return (
    <ListRow
      href={`/competition/${c.id}`}
      title={humanizeCategories(c.location ?? c.name)}
      meta={[
        `${c.startedWithResults}/${c.startedEvents} tours commencés avec résultats en base`,
        `dernier résultat ${ago(c.lastResultAt, now)}`,
        `${c.events} tours au programme`,
      ].join(" · ")}
      aside={
        <span className="flex items-center gap-2">
          {missing > 0 ? <StatusBadge tone="partial">{missing} sans résultat</StatusBadge> : null}
          <span className={age > STALE_COMPETITION_MS ? "text-danger" : ""}>
            {c.lastSyncedAt ? agoLabel(c.lastSyncedAt, now).replace("il y a ", "") : "jamais"}
          </span>
        </span>
      }
    />
  );
}
export const freshnessText = (c: CompetitionFreshness) =>
  [c.location, c.name, c.id, c.level].filter(Boolean).join(" ");

export function ErrorRow({ e }: { e: SyncErrorEntry }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-line px-4 py-3">
      <span className="text-[0.8125rem] text-text-muted">
        {runDate.format(e.at)} · {[e.step, e.id].filter(Boolean).join(" ")}
      </span>
      <span className="truncate text-[0.8125rem] text-danger" title={e.message}>
        {e.message}
      </span>
    </div>
  );
}
export const errorText = (e: SyncErrorEntry) =>
  [runDate.format(e.at), e.step, e.id, e.message].filter(Boolean).join(" ");

// ---------------------------------------------------------------------------
// Journal des lectures FFN ratées
// ---------------------------------------------------------------------------

const SOURCE_LABELS: Record<string, string> = { liveffn: "LiveFFN", extranat: "Extranat" };
const kindInfo = (kind: string) =>
  FFN_ISSUE_KINDS[kind as FfnIssueKind] ?? { label: kind, expected: false };

/** URL lue sans l'origine ni les paramètres répétés, pour tenir sur une ligne */
function shortResource(resource: string): string {
  return resource
    .replace(/^https?:\/\/[^/]+(\/cgi-bin|\/webffn)?\//, "")
    .replace(/&langue=fra/, "");
}

export function IssueRow({ issue, now }: { issue: FfnIssueRow; now: Date }) {
  const info = kindInfo(issue.kind);
  const isUrl = /^https?:\/\//.test(issue.resource);
  return (
    <div className="flex flex-col gap-0.5 border-b border-line px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2">
          <StatusBadge tone={info.expected ? "done" : "partial"}>{info.label}</StatusBadge>
          <span className="truncate text-[0.8125rem] text-text-muted">
            {[SOURCE_LABELS[issue.source] ?? issue.source, issue.operation, issue.status]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
        <span className="shrink-0 text-[0.8125rem] font-semibold">
          {issue.count > 1 ? `×${fmt(issue.count)}` : null}
        </span>
      </div>
      <span
        className={`truncate text-[0.8125rem] ${info.expected ? "text-text-secondary" : "text-danger"}`}
        title={issue.message}
      >
        {issue.message}
      </span>
      <span className="truncate text-xs text-text-muted" title={issue.resource}>
        {isUrl ? (
          <a href={issue.resource} target="_blank" rel="noreferrer" className="underline">
            {shortResource(issue.resource)}
          </a>
        ) : (
          issue.resource
        )}
      </span>
      <span className="text-xs text-text-muted">
        {issue.context === "sync" ? "Synchro" : "Lecture en direct"} · dernière fois{" "}
        {agoLabel(issue.lastSeenAt, now)}
        {issue.count > 1 ? ` · depuis le ${runDate.format(issue.firstSeenAt)}` : ""}
      </span>
    </div>
  );
}
export const issueText = (issue: FfnIssueRow) =>
  [
    issue.source,
    SOURCE_LABELS[issue.source],
    issue.kind,
    kindInfo(issue.kind).label,
    issue.operation,
    issue.status,
    issue.context,
    issue.message,
    issue.resource,
  ]
    .filter(Boolean)
    .join(" ");

/** État d'un passage : libellé cherchable et sigle affiché */
function runStatus(run: SyncRunSummary, now: number): { label: string; badge: ReactNode } {
  if (run.blocked)
    return { label: "bloqué", badge: <StatusBadge tone="partial">Bloqué</StatusBadge> };
  if (run.ok === true) return { label: "ok", badge: <StatusBadge tone="done">OK</StatusBadge> };
  if (run.ok === false)
    return {
      label: "échec",
      badge: (
        <span className="bg-danger px-1 py-px text-[0.625rem] font-extrabold uppercase tracking-wider text-on-ink">
          Échec
        </span>
      ),
    };
  return now - run.startedAt.getTime() > STALE_RUN_MS
    ? { label: "interrompu", badge: <StatusBadge tone="soon">Interrompu</StatusBadge> }
    : { label: "en cours", badge: <StatusBadge tone="live">En cours</StatusBadge> };
}

export function RunRow({ run, now }: { run: SyncRunSummary; now: number }) {
  const figures: Array<[string, number | null]> = [
    ["requêtes LiveFFN", run.liveffnRequests],
    ["Extranat", run.extranatRequests],
    ["indexées", run.indexed],
    ["archivées", run.archived],
    ["reportées", run.deferred],
    ["fermées", run.closed],
    ["erreurs", run.errors],
  ];
  return (
    <div className="flex flex-col gap-1 border-b border-line px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-base font-medium">{runDate.format(run.startedAt)}</span>
        {runStatus(run, now).badge}
      </div>
      <p className="text-[0.8125rem] text-text-muted">
        {run.trigger ?? "déclencheur inconnu"} · {formatDuration(run.durationMs)}
        {run.toArchive != null ? ` · ${fmt(run.toArchive)} à archiver ensuite` : ""}
      </p>
      <p className="text-[0.8125rem] text-text-secondary">
        {figures
          .filter(([, n]) => n != null)
          .map(([label, n], i) => (
            <span key={label} className={label === "erreurs" && n ? "text-danger" : ""}>
              {i > 0 ? " · " : ""}
              <span className="font-semibold">{fmt(n ?? 0)}</span> {label}
            </span>
          ))}
      </p>
      {run.blocked ? (
        <p className="text-[0.8125rem] font-semibold text-ink">
          LiveFFN a refusé l'accès
          {run.blockedAfterRequests != null
            ? ` après ${fmt(run.blockedAfterRequests)} requêtes`
            : ""}
        </p>
      ) : null}
      {run.firstError ? (
        <p className="truncate text-xs text-text-muted" title={run.firstError}>
          {run.firstError}
        </p>
      ) : null}
    </div>
  );
}
export const runText = (run: SyncRunSummary, now: number) =>
  [
    runDate.format(run.startedAt),
    run.trigger,
    runStatus(run, now).label,
    run.deferred > 0 ? "saturé reporté" : null,
    run.firstError,
  ]
    .filter(Boolean)
    .join(" ");

export function AccountLine({
  a,
  selfId,
  superadmin,
}: {
  a: AccountRow;
  selfId: string;
  superadmin: boolean;
}) {
  return (
    <div className="flex flex-col gap-2 border-b border-line px-4 py-3">
      <span className="flex flex-col gap-0.5">
        <span className="truncate text-[0.9375rem] font-semibold">{a.email}</span>
        <span className="text-[0.8125rem] text-text-muted">
          {a.name ?? "—"}
          {a.userId === selfId ? " · vous" : ""}
        </span>
      </span>
      {superadmin && a.userId !== selfId ? (
        <RoleSetting userId={a.userId} initial={a.role} />
      ) : (
        <span className="text-[0.8125rem] font-bold uppercase">{a.role}</span>
      )}
    </div>
  );
}
export const accountText = (a: AccountRow) => [a.email, a.name, a.role].filter(Boolean).join(" ");
