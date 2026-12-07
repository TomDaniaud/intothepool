import { listFfnIssues } from "@intothepool/core";
import type { Metadata } from "next";
import { FilterList } from "@/components/filter-list";
import { PageHeader, PageTitle } from "@/components/ui";
import { getDb } from "@/lib/server";
import { IssueRow, issueText, requireAdmin } from "../shared";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Lectures FFN ratées · Administration",
  robots: { index: false, follow: false },
};

/** Entrées affichées au plus (les plus récentes) */
const ISSUES_SHOWN = 300;

export default async function AdminSourcesPage() {
  await requireAdmin();
  const issues = await listFfnIssues(getDb(), ISSUES_SHOWN);
  const now = new Date();
  return (
    <main>
      <PageHeader back={{ href: "/compte/admin", label: "Administration" }}>
        <PageTitle sub="Pages LiveFFN et Extranat non chargées ou non exploitées, synchro et lectures en direct. Une ligne par ressource, gardée 30 jours après sa dernière occurrence.">
          Lectures FFN ratées
        </PageTitle>
      </PageHeader>
      <FilterList
        label="Filtrer par type, source, opération ou URL"
        placeholder="Ex. ROUND_MISMATCH, getResults, 95411"
        unit={["entrée", "entrées"]}
        empty="Aucune lecture ratée."
        items={issues.map((issue) => ({
          key: issue.id,
          text: issueText(issue),
          node: <IssueRow issue={issue} now={now} />,
        }))}
      />
    </main>
  );
}
