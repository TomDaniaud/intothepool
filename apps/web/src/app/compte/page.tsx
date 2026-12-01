import { getSwimmer } from "@intothepool/core";
import type { Metadata } from "next";
import Link from "next/link";
import { SyncAlertsSetting } from "@/components/account-settings";
import { DeleteAccount } from "@/components/delete-account";
import { InstallAppSection } from "@/components/install-app-row";
import { SignOutButton } from "@/components/sign-out-button";
import { Chevron, PageHeader, SectionTitle } from "@/components/ui";
import { getUserAccount, isAdminAccount } from "@/lib/auth/admin";
import { getCurrentUser } from "@/lib/auth/server";
import { displayName } from "@/lib/format";
import { getDb } from "@/lib/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Compte", robots: { index: false, follow: false } };

export default async function AccountPage() {
  const user = await getCurrentUser();
  const account = await getUserAccount(user);
  const admin = isAdminAccount(account);
  const swimmer = account?.swimmerIuf ? await getSwimmer(getDb(), account.swimmerIuf) : null;
  return (
    <main>
      <PageHeader>
        <h1 className="display-l uppercase">Compte</h1>
        <p className="text-[0.9375rem] text-on-ink-secondary">
          {user ? user.email : "La consultation reste libre, sans compte."}
        </p>
      </PageHeader>
      {user ? (
        <div className="flex flex-col">
          <section>
            <SectionTitle>Profil</SectionTitle>
            {/* Nageur ou visiteur : décide des notifications par défaut */}
            <Link
              href="/compte/profil?suite=/compte"
              className={`flex items-center justify-between gap-3 border-y border-line px-4 py-3.5 ${
                account?.profile ? "" : "bg-level-int-tint"
              }`}
            >
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="display-xs uppercase">
                  {account?.profile === "swimmer"
                    ? "Nageur"
                    : account?.profile === "visitor"
                      ? "Visiteur"
                      : "Êtes-vous nageur ?"}
                </span>
                <span className="truncate text-[0.8125rem] text-text-muted">
                  {swimmer
                    ? displayName(swimmer.lastName, swimmer.firstName)
                    : account?.profile === "visitor"
                      ? "Parent, proche, supporter"
                      : "Dites-le pour régler vos notifications"}
                </span>
              </span>
              <Chevron />
            </Link>
          </section>

          <section>
            <SectionTitle>Notifications</SectionTitle>
            <Link
              href="/compte/notifications"
              className="flex items-center justify-between gap-3 border-y border-line px-4 py-3.5"
            >
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="display-xs uppercase">Gérer les notifications</span>
                <span className="text-[0.8125rem] text-text-muted">
                  {account?.profile === "swimmer"
                    ? "Cet appareil, mes courses, nageurs suivis"
                    : "Cet appareil, nageurs suivis, nageur par nageur"}
                </span>
              </span>
              <Chevron />
            </Link>
          </section>

          <InstallAppSection />

          {admin && account ? (
            <section>
              <SectionTitle>Administration</SectionTitle>
              <div className="border-t border-line">
                <SyncAlertsSetting initial={account.syncAlerts} />
                <RowLink href="/compte/admin" label="Page d'administration" />
              </div>
            </section>
          ) : null}

          <nav aria-label="Liens">
            <SectionTitle>Liens</SectionTitle>
            <div className="border-t border-line">
              <RowLink href="/mes-nageurs" label="Mes nageurs" />
              <RowLink href="/nouveautes" label="Nouveautés" />
              <RowLink href="/confidentialite" label="Mentions légales et confidentialité" />
            </div>
          </nav>

          <div className="flex flex-col gap-3 px-4 pt-6">
            <SignOutButton />
            <DeleteAccount />
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4 px-4 pt-5">
          <p className="text-[0.9375rem] text-text-secondary">
            Un compte permet de suivre des nageurs et d'accéder à leur progression.
          </p>
          <Link
            href="/connexion?suite=/compte"
            className="flex min-h-12 items-center justify-center bg-ink px-4 font-bold text-on-ink"
          >
            Se connecter ou créer un compte
          </Link>
          <Link href="/decouvrir" className="text-sm font-semibold underline">
            Découvrir l'app
          </Link>
          <Link href="/nouveautes" className="text-sm font-semibold underline">
            Les nouveautés de l'app
          </Link>
        </div>
      )}
      {user ? null : <InstallAppSection />}
    </main>
  );
}

function RowLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="flex items-center justify-between border-b border-line px-4 py-3.5"
    >
      <span className="display-xs uppercase">{label}</span>
      <Chevron />
    </Link>
  );
}
