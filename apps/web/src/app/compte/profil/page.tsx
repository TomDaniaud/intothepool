import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ProfileForm } from "@/components/profile-form";
import { PageHeader } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Profil", robots: { index: false, follow: false } };

/** Page suivante autorisée : un chemin interne seulement */
const safeNext = (value: string | undefined) =>
  value?.startsWith("/") && !value.startsWith("//") ? value : "/compte";

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ suite?: string }>;
}) {
  const next = safeNext((await searchParams).suite);
  const user = await getCurrentUser();
  if (!user) redirect(`/connexion?suite=${encodeURIComponent("/compte/profil")}`);
  // Le nom du compte est « Prénom Nom » depuis l'inscription
  const [firstName = "", ...rest] = (user.name ?? "").trim().split(/\s+/);
  const lastName = rest.join(" ");

  return (
    <main>
      <PageHeader back={{ href: "/compte", label: "Compte" }}>
        <h1 className="display-l mt-1 uppercase">Êtes-vous nageur ?</h1>
        <p className="text-[15px] text-on-ink-secondary">
          Un nageur reçoit toutes les notifications sur sa propre fiche. Un parent ou un supporter
          reçoit le programme, la veille et les résultats des nageurs qu'il suit. Tout se règle
          ensuite dans le compte.
        </p>
      </PageHeader>
      <div className="px-4 pt-5 pb-6">
        <ProfileForm
          firstName={user.name && user.name !== user.email ? firstName : ""}
          lastName={user.name && user.name !== user.email ? lastName : ""}
          next={next}
        />
      </div>
    </main>
  );
}
