import { listFollowedSwimmers, MAX_FOLLOWS_PER_USER, todayInParis } from "@intothepool/core";
import type { Metadata } from "next";
import Link from "next/link";
import { HOME_SWIMMERS, MySwimmersList } from "@/components/my-swimmers-list";
import { PageHeader } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/server";
import { getDb } from "@/lib/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Mes nageurs", robots: { index: false, follow: false } };

export default async function MySwimmersPage() {
  const user = await getCurrentUser();
  const swimmers = user ? await listFollowedSwimmers(getDb(), user.id, todayInParis()) : [];
  const today = todayInParis();

  return (
    <main className="pb-6">
      <PageHeader>
        <h1 className="display-l mt-1 uppercase">Mes nageurs</h1>
        <p className="text-[0.9375rem] text-on-ink-secondary">
          Leurs prochaines compétitions, et leur progression tenue à jour chaque semaine.
        </p>
      </PageHeader>

      {!user ? (
        <div className="flex flex-col gap-3 px-4 pt-5">
          <p className="text-[0.9375rem] text-text-secondary">
            Connectez-vous pour retrouver les nageurs que vous suivez.
          </p>
          <Link
            href="/connexion?suite=/mes-nageurs"
            className="flex min-h-12 items-center justify-center rounded-md bg-ink px-4 font-semibold text-on-ink"
          >
            Se connecter ou créer un compte
          </Link>
        </div>
      ) : swimmers.length === 0 ? (
        <div className="flex flex-col gap-3 px-4 pt-5">
          <p className="text-[0.9375rem] text-text-secondary">
            Vous ne suivez encore personne. Cherchez un nageur, puis touchez « Suivre » sur sa
            fiche.
          </p>
          <Link
            href="/#recherche"
            className="flex min-h-12 items-center justify-center rounded-md bg-ink px-4 font-semibold text-on-ink"
          >
            Chercher un nageur
          </Link>
        </div>
      ) : (
        <MySwimmersList initial={swimmers} today={today} />
      )}
      {user && (
        <p className="px-4 pt-4 text-xs text-text-muted">
          Les {HOME_SWIMMERS} premiers s'affichent sur l'accueil : touchez ⋯ pour les réordonner ou
          couper leurs notifications. Jusqu'à {MAX_FOLLOWS_PER_USER} nageurs suivis par compte.
        </p>
      )}
    </main>
  );
}
