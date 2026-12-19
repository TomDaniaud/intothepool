import { listFollowedSwimmers, MAX_FOLLOWS_PER_USER, todayInParis } from "@intothepool/core";
import type { Metadata } from "next";
import { FollowedFeed } from "@/components/followed-feed";
import Link from "@/components/link";
import { HOME_SWIMMERS, MySwimmersList } from "@/components/my-swimmers-list";
import { buttonClass, PageHeader, PageTitle } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/server";
import { loadFollowedFeed } from "@/lib/followed-feed";
import { getDb } from "@/lib/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Mes nageurs", robots: { index: false, follow: false } };

export default async function MySwimmersPage() {
  const user = await getCurrentUser();
  const today = todayInParis();
  const swimmers = user ? await listFollowedSwimmers(getDb(), user.id, today) : [];
  const feed = await loadFollowedFeed(swimmers, today);

  return (
    <main className="pb-6">
      <PageHeader feature={feed.length > 0 ? <FollowedFeed items={feed} /> : undefined}>
        <PageTitle
          sub={<>Leurs prochaines compétitions, et leur progression tenue à jour chaque semaine.</>}
        >
          Mes nageurs
        </PageTitle>
      </PageHeader>

      {!user ? (
        <div className="flex flex-col gap-3 px-4 pt-5">
          <p className="text-[0.9375rem] text-text-secondary">
            Connectez-vous pour retrouver les nageurs que vous suivez.
          </p>
          <Link href="/connexion?suite=/mes-nageurs" className={buttonClass()}>
            Se connecter ou créer un compte
          </Link>
        </div>
      ) : swimmers.length === 0 ? (
        <div className="flex flex-col gap-3 px-4 pt-5">
          <p className="text-[0.9375rem] text-text-secondary">
            Vous ne suivez encore personne. Cherchez un nageur, puis touchez « Suivre » sur sa
            fiche.
          </p>
          <Link href="/#recherche" className={buttonClass()}>
            Chercher un nageur
          </Link>
        </div>
      ) : (
        <>
          <MySwimmersList initial={swimmers} today={today} />
          <div className="px-4 pt-4">
            <Link href={`/studio/${swimmers[0]?.iuf}/nageurs`} className={buttonClass("secondary")}>
              Comparer leur année dans le studio
            </Link>
          </div>
        </>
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
