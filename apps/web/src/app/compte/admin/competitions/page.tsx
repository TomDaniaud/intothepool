import { getSyncHealth, todayInParis } from "@intothepool/core";
import type { Metadata } from "next";
import { FilterList } from "@/components/filter-list";
import { PageHeader, PageTitle } from "@/components/ui";
import { getDb } from "@/lib/server";
import { FreshnessRow, freshnessText, requireAdmin } from "../shared";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Compétitions en cours · Administration",
  robots: { index: false, follow: false },
};

export default async function AdminCompetitionsPage() {
  await requireAdmin();
  const { ongoing } = await getSyncHealth(getDb(), todayInParis());
  const now = new Date();
  return (
    <main>
      <PageHeader back={{ href: "/compte/admin", label: "Administration" }}>
        <PageTitle sub="Fraîcheur de chaque compétition, les moins récemment relues d'abord">
          Compétitions en cours
        </PageTitle>
      </PageHeader>
      <FilterList
        label="Filtrer par lieu, nom ou numéro"
        placeholder="Ex. Chartres"
        unit={["compétition", "compétitions"]}
        empty="Aucune compétition ne correspond."
        items={ongoing.map((c) => ({
          key: c.id,
          text: freshnessText(c),
          node: <FreshnessRow c={c} now={now} />,
        }))}
      />
    </main>
  );
}
