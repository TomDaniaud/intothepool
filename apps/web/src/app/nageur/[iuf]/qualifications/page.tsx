import { canAccess, getSwimmer, seasonStart, todayInParis } from "@intothepool/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import Link from "@/components/link";
import { QualificationGrids } from "@/components/qualification-summary";
import { buttonClass, ListRow, Notice, PageHeader, PageTitle, SectionTitle } from "@/components/ui";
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

  return (
    <main>
      <PageHeader back={{ href: `/nageur/${iuf}`, label: name }}>
        <PageTitle
          sub={
            <>
              {name} · saison {season(seasonStart(todayInParis()))} : chaque épreuve des grilles de
              la FFN, nationales et internationales, qualifiée ou avec le temps qui manque
            </>
          }
        >
          Qualifications
        </PageTitle>
      </PageHeader>
      {!user ? (
        <div className="flex flex-col gap-3 px-4 pt-5 text-[0.9375rem] text-text-secondary">
          Les qualifications sont réservées aux comptes.{" "}
          <Link className={buttonClass()} href={`/connexion?suite=/nageur/${iuf}/qualifications`}>
            Se connecter ou créer un compte
          </Link>
        </div>
      ) : !canAccess("premium", viewer) ? (
        <div className="pt-5">
          <Notice>Cette analyse fait partie de l'offre premium.</Notice>
        </div>
      ) : (
        <Suspense
          fallback={
            <div className="pt-5">
              <Notice>Récupération de l'historique sur Extranat… (quelques secondes)</Notice>
            </div>
          }
        >
          <Grids iuf={iuf} swimmer={swimmer} userId={user.id} />
        </Suspense>
      )}
      <div className="pt-5 pb-6">
        <ListRow
          href="/qualifications"
          title="Voir toutes les grilles"
          meta="Championnats de France et internationaux"
        />
      </div>
    </main>
  );
}

async function Grids({
  iuf,
  swimmer,
  userId,
}: {
  iuf: string;
  swimmer: { gender: string | null; birthYear: number | null };
  userId: string;
}) {
  const { list, international, since } = await loadQualifications(iuf, swimmer, userId);
  return (
    <>
      <div className="pt-5">
        <QualificationGrids list={list} since={since} />
      </div>
      {international.length > 0 && (
        <>
          <SectionTitle>Internationale</SectionTitle>
          <QualificationGrids list={international} since={since} notes={SWIMMER_GRID_NOTES} />
        </>
      )}
    </>
  );
}
