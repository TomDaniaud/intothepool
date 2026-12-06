import {
  getAccountStats,
  getIndexStats,
  listAccounts,
  listRecentSyncRuns,
  type SyncRunSummary,
  todayInParis,
} from "@intothepool/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { RoleSetting, SyncAlertsSetting } from "@/components/account-settings";
import { Notice, PageHeader, SectionTitle, StatusBadge, Tile, Tiles } from "@/components/ui";
import { getUserAccount, isAdminAccount } from "@/lib/auth/admin";
import { getCurrentUser } from "@/lib/auth/server";
import { formatClock } from "@/lib/format";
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

export default async function AdminPage() {
  const user = await getCurrentUser();
  const account = await getUserAccount(user);
  if (!user || !isAdminAccount(account)) notFound();
  const superadmin = account?.role === "superadmin";

  const db = getDb();
  const [runs, index, accounts, accountList] = await Promise.all([
    listRecentSyncRuns(db, RUNS_SHOWN),
    getIndexStats(db, todayInParis()),
    getAccountStats(db),
    listAccounts(db),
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
        <h1 className="display-l uppercase">Administration</h1>
        <p className="text-[0.9375rem] text-on-ink-secondary">Synchro, index et comptes</p>
      </PageHeader>

      {/* Alertes de synchro de ce compte (déplacées depuis la page Compte) */}
      {account ? (
        <div className="pt-0.5">
          <SyncAlertsSetting initial={account.syncAlerts} />
        </div>
      ) : null}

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
