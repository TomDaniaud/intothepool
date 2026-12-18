import { canAccess, getSwimmer } from "@intothepool/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { LandscapeStage } from "@/components/landscape-stage";
import Link from "@/components/link";
import { ProgressionChart } from "@/components/progression-chart";
import { YearGap } from "@/components/progression-events";
import { buttonClass } from "@/components/ui";
import { getViewer } from "@/lib/auth/server";
import { progressionEventName } from "@/lib/format";
import { getDb } from "@/lib/server";
import { swimmerMetadata } from "../../meta";
import { loadProgression, type Swimmer } from "../data";

// Page personnelle (session) : jamais mise en cache ni indexée
export const dynamic = "force-dynamic";
export async function generateMetadata({
  params,
}: {
  params: Promise<{ iuf: string }>;
}): Promise<Metadata> {
  return swimmerMetadata((await params).iuf, "progression");
}

type Event = { poolSize: "25" | "50"; stroke: string; distance: number };

/** Épreuve lue dans l'adresse : « 25-DOS-200 » (bassin, nage, distance) */
function parseEvent(slug: string): Event | null {
  const match = /^(25|50)-(NL|DOS|BRASSE|PAP|4N)-(\d{2,4})$/.exec(decodeURIComponent(slug));
  if (!match) return null;
  return {
    poolSize: match[1] as "25" | "50",
    stroke: match[2] as string,
    distance: Number(match[3]),
  };
}

/** Message centré sur la scène (accès, chargement, erreur) */
const Message = ({ children }: { children: ReactNode }) => (
  <div className="flex h-full flex-col items-center justify-center gap-4 px-20 text-center text-[0.9375rem] text-text-secondary">
    {children}
  </div>
);

/**
 * Studio d'analyse d'une épreuve, ouvert depuis la ligne dépliée de la progression : la courbe
 * seule, en paysage et plein écran, avec une croix pour revenir. Le studio est annoncé « À venir ».
 */
export default async function EventAnalysisPage({
  params,
}: {
  params: Promise<{ iuf: string; epreuve: string }>;
}) {
  const { iuf, epreuve } = await params;
  const event = parseEvent(epreuve);
  if (!/^\d+$/.test(iuf) || !event) notFound();
  const swimmer = await getSwimmer(getDb(), iuf);
  if (!swimmer) notFound();
  const { user, viewer } = await getViewer();

  return (
    <main>
      <LandscapeStage
        close={`/nageur/${iuf}/progression?bassin=${event.poolSize}`}
        closeLabel="la progression"
      >
        {!user ? (
          <Message>
            Les analyses sont réservées aux comptes.
            <Link
              className={buttonClass()}
              href={`/connexion?suite=/nageur/${iuf}/progression/${epreuve}`}
            >
              Se connecter ou créer un compte
            </Link>
          </Message>
        ) : !canAccess("premium", viewer) ? (
          <Message>Cette analyse fait partie de l'offre premium.</Message>
        ) : (
          <Suspense
            fallback={
              <Message>Récupération de l'historique sur Extranat… (quelques secondes)</Message>
            }
          >
            <Studio iuf={iuf} swimmer={swimmer} userId={user.id} event={event} />
          </Suspense>
        )}
      </LandscapeStage>
    </main>
  );
}

async function Studio({
  iuf,
  swimmer,
  userId,
  event,
}: {
  iuf: string;
  swimmer: Swimmer;
  userId: string;
  event: Event;
}) {
  const data = await loadProgression(iuf, swimmer, userId);
  if ("error" in data) return <Message>{data.error}</Message>;
  const found = data.events.find(
    (e) =>
      e.poolSize === event.poolSize && e.stroke === event.stroke && e.distance === event.distance,
  );
  if (!found) return <Message>Aucune course sur cette épreuve dans l'historique FFN.</Message>;
  const e = data.toEvent(found);

  return (
    <div className="relative flex h-full items-center justify-center px-16 py-4">
      {/* Le studio arrive : annonce en grand, en filigrane derrière la courbe */}
      <p
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center font-display text-[calc(var(--stage-h)*0.3)] leading-none font-extrabold text-tile-soft uppercase select-none"
      >
        À venir
      </p>
      <h1 className="sr-only">
        {progressionEventName(e)}, bassin de {e.poolSize} m : studio d'analyse à venir
      </h1>
      <div
        className="relative w-full"
        style={{ maxWidth: "calc((var(--stage-h) - 8.5rem) * 340 / 110)" }}
      >
        <ProgressionChart
          shape="wide"
          points={e.points}
          target={e.target}
          label={progressionEventName(e)}
          rest={
            <span className="flex items-baseline gap-1.5 text-[0.8125rem] text-text-muted">
              <YearGap cs={e.yearImprovementCs} size="font-bold tabular-nums" />
              sur 12 mois
            </span>
          }
        />
      </div>
    </div>
  );
}
