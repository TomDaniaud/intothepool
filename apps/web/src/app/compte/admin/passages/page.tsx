import { listRecentSyncRuns } from "@intothepool/core";
import type { Metadata } from "next";
import { FilterList } from "@/components/filter-list";
import { PageHeader, PageTitle } from "@/components/ui";
import { getDb } from "@/lib/server";
import { RunRow, requireAdmin, runText } from "../shared";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Passages de synchro · Administration",
  robots: { index: false, follow: false },
};

/** Une semaine de passages horaires */
const RUNS_SHOWN = 170;

export default async function AdminRunsPage() {
  await requireAdmin();
  const runs = await listRecentSyncRuns(getDb(), RUNS_SHOWN);
  const now = Date.now();
  return (
    <main>
      <PageHeader back={{ href: "/compte/admin", label: "Administration" }}>
        <PageTitle sub="Une semaine de passages, les plus récents d'abord">
          Passages de synchro
        </PageTitle>
      </PageHeader>
      <FilterList
        label="Filtrer par date, déclencheur, état ou erreur"
        placeholder="Ex. bloqué, saturé, sam."
        unit={["passage", "passages"]}
        empty="Aucun passage ne correspond."
        items={runs.map((run) => ({
          key: run.id,
          text: runText(run, now),
          node: <RunRow run={run} now={now} />,
        }))}
      />
    </main>
  );
}
