import { getCompetition, getCompetitionEvents } from "@intothepool/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EventView } from "@/components/event-view";
import { LevelChip, Notice, PageHeader } from "@/components/ui";
import { categoryLabel, formatClock, raceLabel } from "@/lib/format";
import { getDb } from "@/lib/server";
import { eventPhase, PhaseBadge } from "../../phase";

export const revalidate = 120;
export function generateStaticParams() {
  return [];
}
export const metadata: Metadata = { robots: { index: false, follow: false } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EventPage({
  params,
}: {
  params: Promise<{ id: string; eventId: string }>;
}) {
  const { id, eventId } = await params;
  if (!/^\d+$/.test(id) || !UUID.test(eventId)) notFound();
  const db = getDb();
  const [competition, events] = await Promise.all([
    getCompetition(db, id),
    getCompetitionEvents(db, id),
  ]);
  const event = events.find((e) => e.id === eventId);
  if (!competition || !event) notFound();
  const phase = eventPhase(event, events, competition.status === "frozen");
  const swum = phase !== null;

  return (
    <main>
      <PageHeader
        back={{ href: `/competition/${id}`, label: competition.location ?? competition.name }}
        aside={phase ? <PhaseBadge phase={phase} /> : undefined}
      >
        <LevelChip level={competition.level} />
        <h1 className="display-l mt-1 uppercase">{raceLabel(event, true)}</h1>
        <p className="pb-2 text-[0.9375rem] text-on-ink-secondary">
          {[
            event.round,
            categoryLabel(event.category),
            event.startsAt ? formatClock(event.startsAt) : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </PageHeader>
      <Suspense fallback={<Notice>Chargement…</Notice>}>
        <EventView
          eventId={event.id}
          swum={swum}
          heatsPublished={event.heatsPublished}
          gender={event.gender}
          isRelay={event.isRelay}
          level={competition.level}
        />
      </Suspense>
    </main>
  );
}
