import { canAccess, getSwimmer, seasonStart, todayInParis } from "@intothepool/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import Link from "@/components/link";
import { QualificationGrids } from "@/components/qualification-summary";
import { TabbedPage } from "@/components/tabbed-page";
import { buttonClass, ListRow, Notice, PageHeader, PageTitle } from "@/components/ui";
import { getViewer } from "@/lib/auth/server";
import { displayName } from "@/lib/format";
import { SWIMMER_GRID_NOTES } from "@/lib/international-grids";
import { loadQualifications } from "@/lib/qualifications";
import { getDb } from "@/lib/server";
import { season } from "../data";
import { swimmerMetadata } from "../meta";

// Page personnelle (session, lecture Extranat) : jamais mise en cache ni indexée
export const dynamic = "force-dynamic";
// Fiches de nageurs (souvent mineurs) : jamais indexées ; titre et aperçu du lien, voir meta.ts
export async function generateMetadata({
  params,
}: {
  params: Promise<{ iuf: string }>;
}): Promise<Metadata> {
  return swimmerMetadata((await params).iuf, "qualifications");
}

/**
 * Qualifications de la saison d'un nageur : une grille nage × distance par championnat. Offre
 * premium : l'écart se mesure aussi au record, d'après l'historique Extranat.
 */
export default async function SwimmerQualificationsPage({
  params,
}: {
  params: Promise<{ iuf: string }>;
}) {
  const { iuf } = await params;
  if (!/^\d+$/.test(iuf)) notFound();
  const swimmer = await getSwimmer(getDb(), iuf);
  if (!swimmer) notFound();
  const { user, viewer } = await getViewer();
  const name = displayName(swimmer.lastName, swimmer.firstName);

  const back = { href: `/nageur/${iuf}`, label: name };
  const title = (
    <PageTitle
      sub={
        <>
          {name} · saison {season(seasonStart(todayInParis()))} : chaque épreuve des grilles de la
          FFN, qualifiée ou avec le temps qui manque
        </>
      }
    >
      Qualifications
    </PageTitle>
  );

  if (user && canAccess("premium", viewer)) {
    const loading = (
      <div className="pt-5">
        <Notice>Récupération de l'historique sur Extranat… (quelques secondes)</Notice>
      </div>
    );
    return (
      <main>
        <TabbedPage
          back={back}
          label="Championnats"
          header={title}
          tabs={[
            {
              id: "national",
              label: "National",
              content: (
                <Suspense fallback={loading}>
                  <Grids iuf={iuf} swimmer={swimmer} userId={user.id} scope="national" />
                </Suspense>
              ),
            },
            {
              id: "international",
              label: "International",
              content: (
                <Suspense fallback={loading}>
                  <Grids iuf={iuf} swimmer={swimmer} userId={user.id} scope="international" />
                </Suspense>
              ),
            },
          ]}
        />
      </main>
    );
  }

  return (
    <main>
      <PageHeader back={back}>{title}</PageHeader>
      {!user ? (
        <div className="flex flex-col gap-3 px-4 pt-5 text-[0.9375rem] text-text-secondary">
          Les qualifications sont réservées aux comptes.{" "}
          <Link className={buttonClass()} href={`/connexion?suite=/nageur/${iuf}/qualifications`}>
            Se connecter ou créer un compte
          </Link>
        </div>
      ) : (
        <div className="pt-5">
          <Notice>Cette analyse fait partie de l'offre premium.</Notice>
        </div>
      )}
      <AllGrids href="/qualifications" />
    </main>
  );
}

/** Lien vers la liste de toutes les grilles, en bas de la page */
function AllGrids({ href }: { href: string }) {
  return (
    <div className="pt-5 pb-6">
      <ListRow href={href} title="Voir toutes les grilles" meta="D'après la FFN" />
    </div>
  );
}

/** Un onglet : grilles nationales ou internationales (calcul partagé, voir loadQualifications) */
async function Grids({
  iuf,
  swimmer,
  userId,
  scope,
}: {
  iuf: string;
  swimmer: { gender: string | null; birthYear: number | null };
  userId: string;
  scope: "national" | "international";
}) {
  const { list, international, since, validFrom } = await loadQualifications(iuf, swimmer, userId);
  if (scope === "national")
    return (
      <>
        <div className="pt-5">
          <QualificationGrids list={list} since={since} validFrom={validFrom} />
        </div>
        <AllGrids href="/qualifications" />
      </>
    );
  return (
    <>
      <div className="pt-5">
        {international.length > 0 ? (
          <QualificationGrids
            list={international}
            since={since}
            validFrom={since}
            notes={SWIMMER_GRID_NOTES}
          />
        ) : (
          <p className="px-4 text-[0.9375rem] text-text-muted">
            Aucun championnat international ouvert à son âge cette saison.
          </p>
        )}
      </div>
      <AllGrids href="/qualifications#international" />
    </>
  );
}
