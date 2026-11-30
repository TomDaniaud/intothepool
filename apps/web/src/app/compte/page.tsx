import { getSwimmer } from "@intothepool/core";
import type { Metadata } from "next";
import Link from "next/link";
import { SyncAlertsSetting } from "@/components/account-settings";
import { InstallAppSection } from "@/components/install-app-row";
import { NotificationSettings } from "@/components/notification-settings";
import { PushToggle } from "@/components/push-toggle";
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
        <p className="text-[15px] text-on-ink-secondary">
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
                <span className="truncate text-[13px] text-text-muted">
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

          {account && (
            <section>
              <SectionTitle>Notifications</SectionTitle>
              <p className="px-4 pb-3 text-[13px] text-text-secondary">
                {account.profile === "swimmer"
                  ? "Pour les nageurs que vous suivez. En tant que nageur, tout est activé au départ."
                  : account.profile === "visitor"
                    ? "Pour les nageurs que vous suivez. En tant que visiteur, le programme, la veille et les résultats sont activés au départ."
                    : "Pour les nageurs que vous suivez. Les réglages de départ dépendent de votre profil, nageur ou visiteur."}
              </p>
              <div className="border-t border-line">
                <PushToggle />
                <NotificationSettings initial={account.notifications} />
              </div>
            </section>
          )}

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

          <div className="px-4 pt-6">
            <SignOutButton />
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4 px-4 pt-5">
          <p className="text-[15px] text-text-secondary">
            Un compte permet de suivre des nageurs et d'accéder à leur progression.
          </p>
          <Link
            href="/connexion?suite=/compte"
            className="flex min-h-12 items-center justify-center bg-ink px-4 font-bold text-on-ink"
          >
            Se connecter ou créer un compte
          </Link>
          <Link href="/nouveautes" className="text-sm font-semibold underline">
            Les nouveautés de l'app
          </Link>
        </div>
      )}
      {user ? null : (
        <InstallAppSection />
      )}
    </main>
  );
}

function RowLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="flex items-center justify-between border-b border-line px-4 py-3.5">
      <span className="display-xs uppercase">{label}</span>
      <Chevron />
    </Link>
  );
}
