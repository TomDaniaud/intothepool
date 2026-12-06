import {
  type CompetitionFreshness,
  getAccountStats,
  getIndexStats,
  getSyncHealth,
  listAccounts,
  listRecentSyncRuns,
  type SyncHealth,
  type SyncRunSummary,
  todayInParis,
} from "@intothepool/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { RoleSetting, SyncAlertsSetting } from "@/components/account-settings";
import {
  ListRow,
  Notice,
  PageHeader,
  PageTitle,
  SectionTitle,
  StatusBadge,
  Tile,
  Tiles,
} from "@/components/ui";
import { getUserAccount, isAdminAccount } from "@/lib/auth/admin";
import { getCurrentUser } from "@/lib/auth/server";
import { agoLabel, formatClock, humanizeCategories } from "@/lib/format";
import { getDb } from "@/lib/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Administration",
  robots: { index: false, follow: false },
};

const RUNS_SHOWN = 30;
/** Un passage sans fin au-delà de ce délai a été interrompu (le job GitHub dure quelques minutes) */
const STALE_RUN_MS = 60 * 60 * 1000;

const nf = new Intl.NumberFormat("fr-FR");
const fmt = (n: number) => nf.format(n);
const runDate = new Intl.DateTimeFormat("fr-FR", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Paris",
});

function formatDuration(ms: number | null): string {
  if (ms == null) return "—";
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")}`;
}

function RunStatus({ run, now }: { run: SyncRunSummary; now: number }) {
  if (run.blocked) return <StatusBadge tone="partial">Bloqué</StatusBadge>;
  if (run.ok === true) return <StatusBadge tone="done">OK</StatusBadge>;
  if (run.ok === false)
    return (
      <span className="bg-danger px-1 py-px text-[0.625rem] font-extrabold uppercase tracking-wider text-on-ink">
        Échec
      </span>
    );
  return now - run.startedAt.getTime() > STALE_RUN_MS ? (
    <StatusBadge tone="soon">Interrompu</StatusBadge>
  ) : (
    <StatusBadge tone="live">En cours</StatusBadge>
  );
}

function RunRow({ run, now }: { run: SyncRunSummary; now: number }) {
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
    <li className="flex flex-col gap-1 border-b border-line px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-base font-medium">{runDate.format(run.startedAt)}</span>
        <RunStatus run={run} now={now} />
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
    </li>
  );
}

function StatTiles({ items }: { items: Array<{ big: ReactNode; small: string }> }) {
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

/** Au-delà, une compétition en cours n'a pas été relue au dernier passage horaire */
const STALE_COMPETITION_MS = 70 * 60 * 1000;

const ago = (d: Date | null, now: Date) => (d ? agoLabel(d, now) : "jamais");

/** Phrase d'état de la synchro LiveFFN, la plus grave d'abord */
function healthSentence(h: SyncHealth["liveffn"], now: Date): string {
  const last = ago(h.lastFinishedAt, now);
  switch (h.tone) {
    case "blocked":
      return `LiveFFN a refusé l'accès au dernier passage (${last}). Dernier passage réussi : ${ago(h.lastSuccessAt, now)}.`;
    case "failing":
      return `Le dernier passage (${last}) s'est terminé en erreur. Dernier passage réussi : ${ago(h.lastSuccessAt, now)}.`;
    case "late":
      return `Aucun passage terminé depuis ${last.replace("il y a ", "")} : ${h.missedRuns} passage${h.missedRuns > 1 ? "s" : ""} horaire${h.missedRuns > 1 ? "s" : ""} manqué${h.missedRuns > 1 ? "s" : ""}. Vérifier le déclencheur (cron-job.org, GitHub Actions).`;
    case "saturated":
      return `Budget épuisé : le dernier passage (${last}) a utilisé ${h.lastRequests ?? "?"} requêtes sur ${h.budget} et reporté ${h.lastDeferred} compétition${h.lastDeferred > 1 ? "s" : ""}. ${h.saturatedRuns24h} passage${h.saturatedRuns24h > 1 ? "s" : ""} saturé${h.saturatedRuns24h > 1 ? "s" : ""} sur ${h.runs24h} en 24 h, ${h.archived24h} archive${h.archived24h > 1 ? "s" : ""}.`;
    default:
      return `Synchro à jour : dernier passage ${last}, ${h.lastRequests ?? "?"} requêtes sur ${h.budget}.`;
  }
}

function FreshnessRow({ c, now }: { c: CompetitionFreshness; now: Date }) {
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

function SyncHealthSection({ health, now }: { health: SyncHealth; now: Date }) {
  const h = health.liveffn;
  const stale = health.ongoing.filter(
    (c) => !c.lastSyncedAt || now.getTime() - c.lastSyncedAt.getTime() > STALE_COMPETITION_MS,
  ).length;
  return (
    <>
      <SectionTitle aside={<SyncTone tone={h.tone} />}>État de la synchro</SectionTitle>
      <Notice tone={h.tone === "ok" ? "neutral" : "warning"}>{healthSentence(h, now)}</Notice>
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
            small: "En cours non relues < 70 min",
          },
          {
            big: fmt(h.archived24h),
            small: `Archivées 24 h (${fmt(h.toArchive ?? 0)} en attente)`,
          },
          { big: ago(health.extranat.lastSyncedAt, now), small: "Dernier historique Extranat" },
        ]}
      />
      <p className="px-4 pt-2 text-[0.8125rem] text-text-muted">
        Inscrits et programme sont relus chaque heure ; les résultats en direct sont lus sur LiveFFN
        à la demande (cache de 2 min) et gardés en base à cette occasion.
      </p>

      <SectionTitle aside={`${health.ongoing.length} · moins fraîches d'abord`}>
        Compétitions en cours
      </SectionTitle>
      {health.ongoing.length === 0 ? (
        <Notice>Aucune compétition en cours aujourd'hui.</Notice>
      ) : (
        <div className="border-t border-line">
          {health.ongoing.map((c) => (
            <FreshnessRow key={c.id} c={c} now={now} />
          ))}
        </div>
      )}

      <SectionTitle aside="7 derniers jours">Dernières erreurs</SectionTitle>
      {health.errors.length === 0 ? (
        <Notice>Aucune erreur de synchro.</Notice>
      ) : (
        <ul className="border-t border-line">
          {health.errors.map((e, i) => (
            <li
              // biome-ignore lint/suspicious/noArrayIndexKey: liste figée, sans identifiant propre
              key={i}
              className="flex flex-col gap-0.5 border-b border-line px-4 py-3"
            >
              <span className="text-[0.8125rem] text-text-muted">
                {runDate.format(e.at)} · {[e.step, e.id].filter(Boolean).join(" ")}
              </span>
              <span className="truncate text-[0.8125rem] text-danger" title={e.message}>
                {e.message}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function SyncTone({ tone }: { tone: SyncHealth["liveffn"]["tone"] }) {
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

export default async function AdminPage() {
  const user = await getCurrentUser();
  const account = await getUserAccount(user);
  if (!user || !isAdminAccount(account)) notFound();
  const superadmin = account?.role === "superadmin";

  const db = getDb();
  const [runs, index, accounts, accountList, health] = await Promise.all([
    listRecentSyncRuns(db, RUNS_SHOWN),
    getIndexStats(db, todayInParis()),
    getAccountStats(db),
    listAccounts(db),
    getSyncHealth(db, todayInParis()),
  ]);
  const now = Date.now();
  const last = runs.find((r) => r.finishedAt);

  return (
    <main className="pb-10">
      <PageHeader
        back={{ href: "/compte", label: "Compte" }}
        tiles={
          <Tiles columns="repeat(3, minmax(0, 1fr))">
            <Tile
              big={last ? formatClock(last.startedAt) : "—"}
              small="Dernier passage"
              className="bg-ink-raised"
            />
            <Tile
              big={last?.liveffnRequests != null ? fmt(last.liveffnRequests) : "—"}
              small="Requêtes LiveFFN"
              className="bg-ink-raised"
            />
            <Tile big={fmt(index.finishedToArchive)} small="À archiver" className="bg-ink-raised" />
          </Tiles>
        }
      >
        <PageTitle sub={<>Synchro, index et comptes</>}>Administration</PageTitle>
      </PageHeader>

      {/* Alertes de synchro de ce compte (déplacées depuis la page Compte) */}
      {account ? (
        <div className="pt-0.5">
          <SyncAlertsSetting initial={account.syncAlerts} />
        </div>
      ) : null}

      <SyncHealthSection health={health} now={new Date(now)} />

      <SectionTitle>Index</SectionTitle>
      <StatTiles
        items={[
          { big: fmt(index.competitions.active), small: "Compétitions actives" },
          { big: fmt(index.competitions.frozen), small: "Figées" },
          { big: fmt(index.finishedToArchive), small: "Terminées à archiver" },
          { big: fmt(index.swimmers), small: "Nageurs" },
          { big: fmt(index.archivedResults), small: "Résultats archivés" },
          { big: fmt(index.competitions.removed), small: "Retirées de LiveFFN" },
        ]}
      />
      {index.hiddenSwimmers > 0 ? (
        <p className="px-4 pt-2 text-[0.8125rem] text-text-muted">
          {fmt(index.hiddenSwimmers)} nageur{index.hiddenSwimmers > 1 ? "s" : ""} retiré
          {index.hiddenSwimmers > 1 ? "s" : ""} à la demande
        </p>
      ) : null}

      <SectionTitle>Comptes</SectionTitle>
      <StatTiles
        items={[
          { big: fmt(accounts.accountsWithFollows), small: "Comptes avec suivis" },
          { big: fmt(accounts.followedSwimmers), small: "Nageurs suivis" },
          { big: fmt(accounts.pushDevices), small: "Appareils abonnés" },
          { big: fmt(accounts.pushSentLast24h), small: "Notifications 24 h" },
          { big: fmt(accounts.pushSentLast7d), small: "Notifications 7 j" },
          { big: fmt(accounts.pushAccounts), small: "Comptes notifiés" },
        ]}
      />

      <SectionTitle aside={`${accountList.length}`}>Niveaux des comptes</SectionTitle>
      <ul className="border-t border-line">
        {accountList.map((a) => (
          <li key={a.userId} className="flex flex-col gap-2 border-b border-line px-4 py-3">
            <span className="flex flex-col gap-0.5">
              <span className="truncate text-[0.9375rem] font-semibold">{a.email}</span>
              <span className="text-[0.8125rem] text-text-muted">
                {a.name ?? "—"}
                {a.userId === user.id ? " · vous" : ""}
              </span>
            </span>
            {superadmin && a.userId !== user.id ? (
              <RoleSetting userId={a.userId} initial={a.role} />
            ) : (
              <span className="text-[0.8125rem] font-bold uppercase">{a.role}</span>
            )}
          </li>
        ))}
      </ul>

      <SectionTitle aside={`${runs.length} derniers`}>Passages de synchro</SectionTitle>
      {runs.length === 0 ? (
        <Notice>Aucun passage enregistré.</Notice>
      ) : (
        <ul className="border-t border-line">
          {runs.map((run) => (
            <RunRow key={run.id} run={run} now={now} />
          ))}
        </ul>
      )}
    </main>
  );
}
