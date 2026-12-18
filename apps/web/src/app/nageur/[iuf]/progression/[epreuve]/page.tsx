import { canAccess, getSwimmer } from "@intothepool/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import Link from "@/components/link";
import { ProgressionChart } from "@/components/progression-chart";
import { YearGap } from "@/components/progression-events";
import { buttonClass, Notice, PageHeader, PageTitle } from "@/components/ui";
import { getViewer } from "@/lib/auth/server";
import { progressionEventName as eventName, formatIsoDate } from "@/lib/format";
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

/** Épreuve lue dans l'adresse : « 25-DOS-200 » (bassin, nage, distance) */
function parseEvent(slug: string) {
  const match = /^(25|50)-(NL|DOS|BRASSE|PAP|4N)-(\d{2,4})$/.exec(decodeURIComponent(slug));
  if (!match) return null;
  return {
    poolSize: match[1] as "25" | "50",
    stroke: match[2] as string,
    distance: Number(match[3]),
  };
}

function Header({
  iuf,
  event,
  sub,
}: {
  iuf: string;
  event: NonNullable<ReturnType<typeof parseEvent>>;
  sub?: string;
}) {
  return (
    <PageHeader
      back={{ href: `/nageur/${iuf}/progression?bassin=${event.poolSize}`, label: "Progression" }}
    >
      <PageTitle sub={sub ?? `Bassin de ${event.poolSize} m`}>{eventName(event)}</PageTitle>
    </PageHeader>
  );
}

/**
 * Analyse d'une épreuve : première page du studio d'analyse, ouverte depuis la ligne dépliée de
 * la progression. Pour l'instant, le graphique de l'épreuve en grand.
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

  if (!user || !canAccess("premium", viewer)) {
    return (
      <main>
        <Header iuf={iuf} event={event} />
        {!user ? (
          <div className="flex flex-col gap-3 px-4 pt-5 text-[0.9375rem] text-text-secondary">
            Les analyses sont réservées aux comptes.{" "}
            <Link
              className={buttonClass()}
              href={`/connexion?suite=/nageur/${iuf}/progression/${epreuve}`}
            >
              Se connecter ou créer un compte
            </Link>
          </div>
        ) : (
          <Notice>Cette analyse fait partie de l'offre premium.</Notice>
        )}
      </main>
    );
  }

  return (
    <main>
      <Suspense
        fallback={
          <>
            <Header iuf={iuf} event={event} />
            <Notice>Récupération de l'historique sur Extranat… (quelques secondes)</Notice>
          </>
        }
      >
        <Analysis iuf={iuf} swimmer={swimmer} userId={user.id} event={event} />
      </Suspense>
    </main>
  );
}

async function Analysis({
  iuf,
  swimmer,
  userId,
  event,
}: {
  iuf: string;
  swimmer: Swimmer;
  userId: string;
  event: NonNullable<ReturnType<typeof parseEvent>>;
}) {
  const data = await loadProgression(iuf, swimmer, userId);
  if ("error" in data)
    return (
      <>
        <Header iuf={iuf} event={event} />
        <Notice tone={data.tone}>{data.error}</Notice>
      </>
    );
  const found = data.events.find(
    (e) =>
      e.poolSize === event.poolSize && e.stroke === event.stroke && e.distance === event.distance,
  );
  if (!found)
    return (
      <>
        <Header iuf={iuf} event={event} />
        <Notice>Aucune course sur cette épreuve dans l'historique FFN.</Notice>
      </>
    );
  const e = data.toEvent(found);

  return (
    <>
      <Header
        iuf={iuf}
        event={event}
        sub={`Bassin de ${e.poolSize} m · ${e.count} course${e.count > 1 ? "s" : ""} · record le ${formatIsoDate(e.record.date)}${e.record.place ? ` à ${e.record.place}` : ""}`}
      />
      <div className="px-4 pt-4">
        <ProgressionChart
          tall
          points={e.points}
          target={e.target}
          label={eventName(e)}
          rest={
            <span className="flex items-baseline gap-1.5 text-[0.8125rem] text-text-muted">
              <YearGap cs={e.yearImprovementCs} size="font-bold tabular-nums" />
              sur 12 mois
            </span>
          }
        />
      </div>
      <p className="px-4 pt-6 pb-6 text-xs text-text-muted">
        Historique FFN (Extranat) mis à jour le {data.history.syncedAt.toLocaleDateString("fr-FR")}.
      </p>
    </>
  );
}
