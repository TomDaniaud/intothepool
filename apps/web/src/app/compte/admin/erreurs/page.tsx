import { getSyncHealth, todayInParis } from "@intothepool/core";
import type { Metadata } from "next";
import { FilterList } from "@/components/filter-list";
import { PageHeader, PageTitle } from "@/components/ui";
import { getDb } from "@/lib/server";
import { ErrorRow, errorText, requireAdmin } from "../shared";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Erreurs de synchro · Administration",
  robots: { index: false, follow: false },
};

/** Erreurs affichées au plus (passages des 7 derniers jours) */
const ERRORS_SHOWN = 200;

export default async function AdminErrorsPage() {
  await requireAdmin();
  const { errors } = await getSyncHealth(getDb(), todayInParis(), new Date(), ERRORS_SHOWN);
  return (
    <main>
      <PageHeader back={{ href: "/compte/admin", label: "Administration" }}>
        <PageTitle sub="Passages des 7 derniers jours, les plus récentes d'abord">
          Erreurs
        </PageTitle>
      </PageHeader>
      <FilterList
        label="Filtrer par étape, compétition ou message"
        placeholder="Ex. archive, BLOCKED"
        unit={["erreur", "erreurs"]}
        empty="Aucune erreur."
        items={errors.map((e, i) => ({
          key: String(i),
          text: errorText(e),
          node: <ErrorRow e={e} />,
        }))}
      />
    </main>
  );
}
