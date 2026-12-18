"use client";

import type { RankingRow } from "@intothepool/ffn";
import { type ClubRow, type EventRef, rankClubs } from "@intothepool/studio";
import { useState } from "react";
import { Notice } from "@/components/ui";
import { displayName, formatTime, titleCase } from "@/lib/format";
import type { RankingKey } from "@/lib/studio/types";
import { retryRankings, useRankings } from "@/lib/studio/use-rankings";
import { type Column, DataTable } from "./data-table";
import { EventName, Figures, Hint, WithPanel } from "./parts";

type Place = RankingRow & { event: EventRef };
type Row = ClubRow<Place> & { position: number };

const sameClub = (a: string, b: string | null) =>
  b !== null && a.localeCompare(b, "fr", { sensitivity: "base" }) === 0;

/** « Où en est mon club ? » : les clubs d'un âge, toutes épreuves du bassin réunies */
export function ClubsTable({
  query,
  events,
  clubName,
}: {
  query: RankingKey;
  events: EventRef[];
  clubName: string | null;
}) {
  const queries = events.map((e) => ({ ...query, ...e }));
  const read = useRankings(queries, "rows");
  const [open, setOpen] = useState<string | null>(null);
  const states = queries.map((q, i) => ({ event: events[i] as EventRef, ...read(q) }));
  const places: Place[] = states.flatMap(({ event, data }) =>
    (data?.rows ?? []).map((r) => ({ ...r, event })),
  );
  const rows: Row[] = rankClubs(places).map((c, i) => ({ ...c, position: i + 1 }));
  const done = states.filter((s) => s.data?.rows).length;
  const failed = states.some((s) => s.error);
  const mine = rows.find((r) => sameClub(r.name, clubName)) ?? null;
  const selected = rows.find((r) => r.name === open) ?? null;
  const complete = done === states.length;
  return (
    <WithPanel
      open={selected !== null}
      title={selected ? titleCase(selected.name) : ""}
      {...(selected
        ? {
            subtitle: `${selected.position}${selected.position === 1 ? "er" : "e"} club · ${selected.points} points`,
          }
        : {})}
      onClose={() => setOpen(null)}
      panel={selected ? <ClubPanel club={selected} /> : null}
    >
      {failed ? (
        <Notice tone="warning">
          Certaines épreuves n'ont pas pu être lues.{" "}
          <button type="button" className="font-semibold underline" onClick={retryRankings}>
            Réessayer
          </button>
        </Notice>
      ) : !complete ? (
        <p className="px-4 pb-3 text-sm text-text-secondary" aria-live="polite">
          {done} épreuves lues sur {states.length}. La première lecture peut prendre une à deux
          minutes ; le classement se complète au fur et à mesure.
        </p>
      ) : null}
      {clubName ? (
        <Figures
          items={[
            {
              label: clubName,
              value: mine ? `${mine.position}${mine.position === 1 ? "er" : "e"}` : "—",
              detail: mine ? `sur ${rows.length} clubs` : "aucune place dans les 100 premiers",
            },
            {
              label: "Nageurs classés",
              value: mine?.swimmers ?? 0,
              detail: mine ? `${mine.places.length} places dans les 100 premiers` : undefined,
            },
            { label: "Meilleur rang", value: mine ? mine.bestRank : "—" },
          ]}
        />
      ) : null}
      <DataTable
        name="clubs-epreuves"
        caption="Clubs, toutes épreuves réunies"
        rows={rows}
        columns={COLUMNS}
        rowKey={(r) => r.name}
        onOpen={(r) => setOpen(r.name)}
        selected={open}
        highlight={(r) => sameClub(r.name, clubName)}
        limit={50}
        empty={complete ? "Aucun nageur classé." : "Lecture des classements…"}
      />
      <Hint>
        Points : 100 pour le premier d'une épreuve, 1 pour le centième. Le club est celui du nageur
        au moment de sa course.
      </Hint>
    </WithPanel>
  );
}

const COLUMNS: Column<Row>[] = [
  {
    id: "club",
    label: "Club",
    value: (r) => r.name,
    text: (r) => titleCase(r.name),
    cell: (r) => (
      <>
        <span className="mr-2 inline-block w-7 text-right text-text-muted">{r.position}</span>
        {titleCase(r.name)}
      </>
    ),
  },
  {
    id: "points",
    label: "Points",
    first: "desc",
    value: (r) => r.points,
    cell: (r) => <span className="font-semibold">{r.points.toLocaleString("fr-FR")}</span>,
  },
  { id: "swimmers", label: "Nageurs", first: "desc", value: (r) => r.swimmers },
  {
    id: "places",
    label: "Places",
    hint: "Places parmi les 100 premiers, toutes épreuves",
    first: "desc",
    from: "sm",
    value: (r) => r.places.length,
  },
  { id: "best", label: "Meilleur rang", from: "sm", value: (r) => r.bestRank },
];

/** Les places d'un club, de la meilleure à la moins bonne */
function ClubPanel({ club }: { club: Row }) {
  return (
    <table className="mb-6 w-full text-[0.8125rem] tabular-nums">
      <tbody>
        {club.places.map((p) => (
          <tr
            key={`${p.iuf}-${p.event.stroke}-${p.event.distance}`}
            className="border-t border-line"
          >
            <td className="w-12 py-2 pl-4 text-right font-semibold">{p.rank}</td>
            <th scope="row" className="px-3 py-2 text-left font-medium">
              {displayName(p.lastName, p.firstName)}
              <span className="block text-xs text-text-muted">
                <EventName event={p.event} />
              </span>
            </th>
            <td className="py-2 pr-4 text-right">{formatTime(p.timeCs)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
