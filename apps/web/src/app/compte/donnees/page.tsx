import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DeleteAccount } from "@/components/delete-account";
import { SettingsGroup, SettingsLink } from "@/components/settings-list";
import { PageHeader } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Compte et données",
  robots: { index: false, follow: false },
};

/** Compte et données : confidentialité, puis la suppression du compte, à l'écart */
export default async function AccountDataPage() {
  const user = await getCurrentUser();
  if (!user) redirect(`/connexion?suite=${encodeURIComponent("/compte/donnees")}`);
  return (
    <main className="pb-8">
      <PageHeader back={{ href: "/compte", label: "Compte" }}>
        <h1 className="display-l mt-1 uppercase">Compte et données</h1>
        <p className="text-[0.9375rem] text-on-ink-secondary">{user.email}</p>
      </PageHeader>
      <SettingsGroup label="Confidentialité">
        <SettingsLink href="/confidentialite" label="Mentions légales et confidentialité" />
      </SettingsGroup>
      <section className="pt-6">
        <h2 className="px-4 pb-2 text-[0.8125rem] font-semibold text-text-muted">
          Supprimer le compte
        </h2>
        <div className="flex flex-col gap-3 border-y border-line bg-surface px-4 py-4">
          <p className="text-[0.875rem] text-text-secondary">
            Votre compte, vos nageurs suivis et vos réglages sont effacés aussitôt, sans retour
            possible. Les résultats publics des nageurs ne sont pas concernés.
          </p>
          <DeleteAccount />
        </div>
      </section>
    </main>
  );
}
