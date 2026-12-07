import {
  getAccountStats,
  getIndexStats,
  getSyncHealth,
  listAccounts,
  listFfnIssues,
  listRecentSyncRuns,
  todayInParis,
} from "@intothepool/core";
import type { Metadata } from "next";
import { SyncAlertsSetting } from "@/components/account-settings";
import { Notice, PageHeader, PageTitle, SectionTitle, Tile, Tiles } from "@/components/ui";
import { formatClock } from "@/lib/format";
import { getDb } from "@/lib/server";
import {
  AccountLine,
  ErrorRow,
  FreshnessRow,
  fmt,
  healthSentence,
  IssueRow,
  PREVIEW,
  RunRow,
  requireAdmin,
  StatTiles,
  SyncHealthTiles,
  SyncTone,
} from "./shared";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Administration",
  robots: { index: false, follow: false },
};

/**
 * Administration en aperçu, comme la fiche nageur : chaque liste montre ses premières lignes,
 * toucher son titre ouvre la page complète, avec une recherche.
 */
export default async function AdminPage() {
  const { user, account, superadmin } = await requireAdmin();
  const db = getDb();
  const [runs, index, accounts, accountList, health, issues] = await Promise.all([
    listRecentSyncRuns(db, PREVIEW),
    getIndexStats(db, todayInParis()),
    getAccountStats(db),
    listAccounts(db),
    getSyncHealth(db, todayInParis()),
    listFfnIssues(db, PREVIEW),
  ]);
  const now = new Date();
  const last = runs.find((r) => r.finishedAt);
  const h = health.liveffn;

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
      <div className="pt-0.5">
        <SyncAlertsSetting initial={account.syncAlerts} />
      </div>

      <section>
        <SectionTitle aside={<SyncTone tone={h.tone} />}>Synchro</SectionTitle>
        <Notice tone={h.tone === "ok" ? "neutral" : "warning"}>{healthSentence(h, now)}</Notice>
        <SyncHealthTiles health={health} now={now} />
        <p className="px-4 pt-2 text-[0.8125rem] text-text-muted">
          Inscrits et programme sont relus chaque heure ; les résultats en direct sont lus sur
          LiveFFN à la demande (cache de 2 min) et gardés en base à cette occasion.
        </p>
      </section>

      <section>
        <SectionTitle href="/compte/admin/competitions" aside={`${health.ongoing.length} en cours`}>
          Compétitions en cours
        </SectionTitle>
        {health.ongoing.length === 0 ? (
          <Notice>Aucune compétition en cours aujourd'hui.</Notice>
        ) : (
          // Les moins fraîches d'abord
          health.ongoing.slice(0, PREVIEW).map((c) => <FreshnessRow key={c.id} c={c} now={now} />)
        )}
      </section>

      <section>
        <SectionTitle href="/compte/admin/erreurs" aside="7 derniers jours">
          Erreurs
        </SectionTitle>
        {health.errors.length === 0 ? (
          <Notice>Aucune erreur de synchro.</Notice>
        ) : (
          health.errors
            .slice(0, PREVIEW)
            // biome-ignore lint/suspicious/noArrayIndexKey: liste figée, sans identifiant propre
            .map((e, i) => <ErrorRow key={i} e={e} />)
        )}
      </section>

      <section>
        <SectionTitle href="/compte/admin/sources" aside="30 derniers jours">
          Lectures FFN ratées
        </SectionTitle>
        {issues.length === 0 ? (
          <Notice>Aucune lecture LiveFFN ou Extranat ratée.</Notice>
        ) : (
          issues.map((issue) => <IssueRow key={issue.id} issue={issue} now={now} />)
        )}
      </section>

      <section>
        <SectionTitle href="/compte/admin/passages">Passages de synchro</SectionTitle>
        {runs.length === 0 ? (
          <Notice>Aucun passage enregistré.</Notice>
        ) : (
          runs.map((run) => <RunRow key={run.id} run={run} now={now.getTime()} />)
        )}
      </section>

      <section>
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
      </section>

      <section>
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
      </section>

      <section>
        <SectionTitle
          href="/compte/admin/comptes"
          aside={`${accountList.length} compte${accountList.length > 1 ? "s" : ""}`}
        >
          Niveaux des comptes
        </SectionTitle>
        {accountList.slice(0, PREVIEW).map((a) => (
          <AccountLine key={a.userId} a={a} selfId={user.id} superadmin={superadmin} />
        ))}
      </section>
    </main>
  );
}
