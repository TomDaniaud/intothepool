import {
  getCompetition,
  getCompetitionEvents,
  listCompetitionSwimmers,
  todayInParis,
} from "@intothepool/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/auto-refresh";
import { EventRow } from "@/components/event-row";
import { Notice } from "@/components/ui";
import { categoryLabel, formatClock, humanizeCategories, raceLabel } from "@/lib/format";
import {
  competitionBreadcrumbs,
  competitionMetadata,
  competitionPlace,
  describeCompetition,
  sportsEvent,
} from "@/lib/seo-competition";
import { getDb } from "@/lib/server";
import { JsonLd } from "@/lib/site";
import { CompetitionHeader } from "./header";
import { eventPhase, PhaseBadge } from "./phase";

export const revalidate = 300;
export function generateStaticParams() {
  return [];
}

// Le programme ne nomme personne : la page est indexable (la liste des engagés, elle, ne l'est pas)
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const competition = /^\d+$/.test(id) ? await getCompetition(getDb(), id) : null;
  if (!competition) return {};
  const place = competitionPlace(competition);
  const name = humanizeCategories(competition.name);
  return {
    ...competitionMetadata(competition, {
      title: place ? `${name} · ${place}` : name,
      description: describeCompetition(competition),
      path: `/competition/${id}`,
      extraKeywords: ["programme", "horaires des épreuves"],
    }),
    alternates: { canonical: `/competition/${id}` },
  };
}

const dayLabel = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "short",
  timeZone: "Europe/Paris",
});
const hourOf = new Intl.DateTimeFormat("fr-FR", {
  hour: "numeric",
  hour12: false,
  timeZone: "Europe/Paris",
});

function slot(d: Date | null) {
  if (!d) return { day: "Horaire à venir", half: "" };
  const day = dayLabel.format(d);
  return {
    day: day.charAt(0).toUpperCase() + day.slice(1),
    half: Number.parseInt(hourOf.format(d), 10) < 13 ? "Matin" : "Après-midi",
  };
}

export default async function CompetitionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const db = getDb();
  const competition = await getCompetition(db, id);
  if (!competition) notFound();
  const [events, swimmers] = await Promise.all([
    getCompetitionEvents(db, id),
    listCompetitionSwimmers(db, id),
  ]);

  const rows: React.ReactNode[] = [];
  let previous: ReturnType<typeof slot> | null = null;
  for (const [i, e] of events.entries()) {
    const here = slot(e.startsAt);
    const following = events[i + 1];
    const next = following ? slot(following.startsAt) : null;
    if (!previous || previous.day !== here.day) {
      rows.push(
        <div
          key={`day-${e.id}`}
          className="flex items-baseline justify-between bg-tile-soft px-4 pt-2.5 pb-2"
        >
          <span className="label-band">{here.day}</span>
          <span className="text-xs font-bold text-text-secondary">{here.half}</span>
        </div>,
      );
    } else if (previous.half !== here.half) {
      rows.push(
        <div key={`half-${e.id}`} className="flex items-center gap-3 px-4 py-2">
          <span className="flex-1 border-t-2 border-dashed border-line-strong" />
          <span className="text-[0.8125rem] font-semibold tracking-wider text-text-secondary uppercase">
            {here.half}
          </span>
          <span className="flex-1 border-t-2 border-dashed border-line-strong" />
        </div>,
      );
    }
    const phase = eventPhase(e, events, competition.status === "frozen");
    rows.push(
      <EventRow
        key={e.id}
        time={e.startsAt ? formatClock(e.startsAt) : "–"}
        title={raceLabel(e, true)}
        subtitle={[e.round, categoryLabel(e.category)].filter(Boolean).join(" · ")}
        badge={phase ? <PhaseBadge phase={phase} quiet /> : undefined}
        muted={phase === null}
        // Pas de filet juste avant le séparateur pointillé de la demi-journée
        border={!next || next.day !== here.day || next.half === here.half}
        event={{
          id: e.id,
          swum: phase !== null,
          heatsPublished: e.heatsPublished,
          gender: e.gender,
          isRelay: e.isRelay,
          level: competition.level,
        }}
      />,
    );
    previous = here;
  }

  const today = todayInParis();
  const ongoing =
    competition.status !== "frozen" &&
    competition.startDate <= today &&
    (competition.endDate ?? competition.startDate) >= today;

  return (
    <main>
      <JsonLd
        data={sportsEvent(competition, {
          // Les épreuves du programme, avec leur horaire quand il est connu
          subEvent: events.map((e) => ({
            "@type": "SportsEvent",
            name: [raceLabel(e, true), e.round, categoryLabel(e.category)]
              .filter(Boolean)
              .join(" · "),
            sport: "Natation",
            startDate: e.startsAt?.toISOString() ?? competition.startDate,
          })),
        })}
      />
      <JsonLd data={competitionBreadcrumbs(competition)} />
      <AutoRefresh active={ongoing} />
      <CompetitionHeader competition={competition} view="programme" swimmers={swimmers.length} />
      {events.length === 0 ? (
        <Notice>Le programme n'est pas encore publié sur LiveFFN.</Notice>
      ) : (
        <div className="flex flex-col">{rows}</div>
      )}
    </main>
  );
}
