import { getSwimmer } from "@intothepool/core";
import type { Metadata } from "next";
import Link from "next/link";
import { InstallAppRow, InstallAppSection } from "@/components/install-app-row";
import { SettingsGroup, SettingsLink } from "@/components/settings-list";
import { SignOutButton } from "@/components/sign-out-button";
import { PageHeader } from "@/components/ui";
import { getUserAccount, isAdminAccount } from "@/lib/auth/admin";
import { getCurrentUser } from "@/lib/auth/server";
import { displayName } from "@/lib/format";
import { getDb } from "@/lib/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Compte", robots: { index: false, follow: false } };

/**
 * Compte, en deux groupes : l'app (qualifications, nouveautés, installation) et les paramètres
 * (notifications, administration, compte et données, déconnexion). La suppression du compte est
 * rangée dans « Compte et données ».
 */
export default async function AccountPage() {
  const user = await getCurrentUser();
  const account = await getUserAccount(user);
  const admin = isAdminAccount(account);
  const swimmer = account?.swimmerIuf ? await getSwimmer(getDb(), account.swimmerIuf) : null;
  const name = user?.name && user.name !== user.email ? user.name : null;

  if (!user) {
    return (
      <main>
        <PageHeader>
          <h1 className="display-l uppercase">Compte</h1>
          <p className="text-[0.9375rem] text-on-ink-secondary">
            La consultation reste libre, sans compte.
          </p>
        </PageHeader>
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
        </div>
        <InstallAppSection />
      </main>
    );
  }

  const profile =
    account?.profile === "swimmer"
      ? `Nageur · ${swimmer ? displayName(swimmer.lastName, swimmer.firstName) : "fiche liée"}`
      : account?.profile === "visitor"
        ? "Visiteur"
        : null;

  return (
    <main className="pb-8">
      <PageHeader>
        <h1 className="display-l uppercase">{name ?? "Compte"}</h1>
        <p className="text-[0.9375rem] text-on-ink-secondary">{user.email}</p>
        {/* Profil : nageur ou visiteur, il décide des notifications par défaut */}
        <Link
          href="/compte/profil?suite=/compte"
          className={`mt-1 inline-flex items-center gap-2 self-start px-3 py-1.5 text-[0.875rem] font-medium ${
            profile ? "bg-ink-raised text-on-ink" : "bg-level-int text-on-level-int"
          }`}
        >
          {profile ?? "Êtes-vous nageur ? Répondre"}
          {profile ? <span className="text-on-ink-muted">· Modifier</span> : null}
        </Link>
      </PageHeader>

      <SettingsGroup label="App">
        <SettingsLink href="/qualifications" label="Grilles de qualification" />
        <SettingsLink href="/nouveautes" label="Nouveautés" />
        <InstallAppRow />
      </SettingsGroup>

      <SettingsGroup label="Paramètres">
        <SettingsLink
          href="/compte/notifications"
          label="Notifications"
          detail={
            account?.profile === "swimmer"
              ? "Cet appareil, mes courses, nageurs suivis"
              : "Cet appareil, nageurs suivis"
          }
        />
        {admin ? (
          <SettingsLink
            href="/compte/admin"
            label="Administration"
            detail="Synchro, alertes et comptes"
          />
        ) : null}
        <SettingsLink
          href="/compte/donnees"
          label="Compte et données"
          detail="Confidentialité, suppression du compte"
        />
        <SignOutButton row />
      </SettingsGroup>
    </main>
  );
}
