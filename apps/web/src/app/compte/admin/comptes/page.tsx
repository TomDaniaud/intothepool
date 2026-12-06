import { listAccounts } from "@intothepool/core";
import type { Metadata } from "next";
import { FilterList } from "@/components/filter-list";
import { PageHeader, PageTitle } from "@/components/ui";
import { getDb } from "@/lib/server";
import { AccountLine, accountText, requireAdmin } from "../shared";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Niveaux des comptes · Administration",
  robots: { index: false, follow: false },
};

export default async function AdminAccountsPage() {
  const { user, superadmin } = await requireAdmin();
  const accounts = await listAccounts(getDb());
  return (
    <main>
      <PageHeader back={{ href: "/compte/admin", label: "Administration" }}>
        <PageTitle sub="Niveau de chaque compte, modifiable par un superadministrateur">
          Niveaux des comptes
        </PageTitle>
      </PageHeader>
      <FilterList
        label="Filtrer par e-mail, nom ou niveau"
        placeholder="Ex. admin"
        unit={["compte", "comptes"]}
        empty="Aucun compte ne correspond."
        items={accounts.map((a) => ({
          key: a.userId,
          text: accountText(a),
          node: <AccountLine a={a} selfId={user.id} superadmin={superadmin} />,
        }))}
      />
    </main>
  );
}
