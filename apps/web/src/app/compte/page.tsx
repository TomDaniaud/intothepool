import type { Metadata } from "next";
import Link from "next/link";
import { SyncAlertsSetting } from "@/components/account-settings";
import { PushToggle } from "@/components/push-toggle";
import { SignOutButton } from "@/components/sign-out-button";
import { Chevron, PageHeader } from "@/components/ui";
import { getUserAccount, isAdminAccount } from "@/lib/auth/admin";
import { getCurrentUser } from "@/lib/auth/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Compte", robots: { index: false, follow: false } };

export default async function AccountPage() {
  const user = await getCurrentUser();
  const account = await getUserAccount(user);
  const admin = isAdminAccount(account);
  return (
    <main>
      <PageHeader>
        <h1 className="display-l uppercase">Compte</h1>
        <p className="text-[15px] text-on-ink-secondary">
          {user ? user.email : "La consultation reste libre, sans compte."}
        </p>
      </PageHeader>
      {user ? (
        <nav className="flex flex-col">
          <PushToggle />
          {admin && account ? <SyncAlertsSetting initial={account.syncAlerts} /> : null}
          {[
            { href: "/mes-nageurs", label: "Mes nageurs" },
            { href: "/confidentialite", label: "Mentions légales et confidentialité" },
            ...(admin ? [{ href: "/compte/admin", label: "Administration" }] : []),
          ].map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="flex items-center justify-between border-b border-line px-4 py-3.5"
            >
              <span className="display-xs uppercase">{l.label}</span>
              <Chevron />
            </Link>
          ))}
          <div className="px-4 pt-6">
            <SignOutButton />
          </div>
        </nav>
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
        </div>
      )}
    </main>
  );
}
