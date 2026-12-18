"use client";

import {
  eventKey,
  markRecords,
  type Race,
  type SwimmerSummary,
  summarizeSwimmer,
} from "@intothepool/studio";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "@/components/link";
import { buttonClass, Notice, QUIET_ACTION } from "@/components/ui";
import { formatIsoDate, formatTime } from "@/lib/format";
import type { StudioSwimmer } from "@/lib/studio/types";
import { type HistoryState, retryHistories, useHistories } from "@/lib/studio/use-histories";
import { CloseGridsTable } from "./close-grids-table";
import { useStudio } from "./context";
import { type Column, DataTable } from "./data-table";
import {
  Choice,
  Delta,
  EventName,
  eventText,
  Hint,
  signedPercent,
  useUrlState,
  ViewTitle,
} from "./parts";
import { RelayBuilder } from "./relay-builder";
import { Pending } from "./standing-cell";

/** Historiques lus d'emblée : le compte en lit vingt par minute au plus */
const FIRST_READ = 12;

interface Row {
  swimmer: StudioSwimmer;
  state: HistoryState;
  summary: SwimmerSummary | null;
}

export function SwimmersView() {
  const studio = useStudio();
  const { followed, today } = studio;
  const url = useUrlState();
  const router = useRouter();
  const tab = url.get("vue") ?? "bilan";
  const [asked, setAsked] = useState(FIRST_READ);
  const read = useHistories(
    followed
      .filter((f) => f.iuf !== studio.swimmer.iuf)
      .slice(0, asked)
      .map((f) => f.iuf),
  );
  const rows: Row[] = followed.map((f) => {
    const state =
      f.iuf === studio.swimmer.iuf
        ? {
            data: { swimmer: studio.swimmer, races: studio.races, grids: studio.grids },
            error: null,
          }
        : read(f.iuf);
    return {
      swimmer: f,
      state,
      summary: state.data ? summarizeSwimmer(state.data.races, today) : null,
    };
  });
  const left = followed.length - rows.filter((r) => r.state.data || r.state.error).length;
  const failed = rows.filter((r) => r.state.error).length;

  if (followed.length === 0)
    return (
      <>
        <ViewTitle title="Mes nageurs">Le bilan de l'année de chaque nageur suivi.</ViewTitle>
        <Notice>
          Vous ne suivez encore aucun nageur. Ouvrez sa fiche et touchez l'étoile pour le retrouver
          ici.
        </Notice>
        <div className="px-4 pt-4">
          <Link className={buttonClass()} href="/#recherche">
            Chercher un nageur
          </Link>
        </div>
      </>
    );

  return (
    <>
      <ViewTitle
        title="Mes nageurs"
        aside={
          <Choice
            label="Vue"
            value={tab}
            onChange={(v) => url.set({ vue: v === "bilan" ? null : v })}
            options={[
              { value: "bilan", label: "Bilan" },
              { value: "records", label: "Records" },
              { value: "grilles", label: "Grilles" },
              { value: "relais", label: "Relais" },
            ]}
          />
        }
      >
        {tab === "relais"
          ? "Le relais le plus rapide possible avec les nageurs que vous suivez."
          : tab === "grilles"
            ? "Qui est proche d'un temps de qualification, et dans quelle épreuve."
            : tab === "records"
              ? "Les records personnels battus depuis un an par les nageurs que vous suivez."
              : "Les 12 derniers mois de chaque nageur suivi, face aux 12 mois d'avant."}
      </ViewTitle>
      {tab === "records" ? (
        <RecordsTable rows={rows} today={today} />
      ) : tab === "grilles" ? (
        <CloseGridsTable histories={rows.flatMap((r) => r.state.data ?? [])} today={today} />
      ) : tab === "relais" ? (
        <RelayBuilder
          swimmers={rows.flatMap((r) =>
            r.state.data ? [{ ...r.state.data.swimmer, races: r.state.data.races }] : [],
          )}
          today={today}
        />
      ) : (
        <DataTable
          name="nageurs"
          caption="Bilan de l'année des nageurs suivis"
          rows={rows}
          columns={COLUMNS}
          rowKey={(r) => r.swimmer.iuf}
          onOpen={(r) => router.push(`/studio/${r.swimmer.iuf}`)}
          highlight={(r) => r.swimmer.iuf === studio.swimmer.iuf}
          sort={{ id: "gain", dir: "asc" }}
        />
      )}
      <div className="flex flex-wrap items-center gap-2 px-1.5 pt-1">
        {asked < followed.length ? (
          <button
            type="button"
            className={QUIET_ACTION}
            onClick={() => setAsked(asked + FIRST_READ)}
          >
            Lire les {Math.min(FIRST_READ, followed.length - asked)} nageurs suivants
          </button>
        ) : null}
        {failed > 0 ? (
          <button type="button" className={QUIET_ACTION} onClick={retryHistories}>
            Réessayer ({failed} historique{failed > 1 ? "s" : ""} en échec)
          </button>
        ) : null}
      </div>
      <Hint>
        {left > 0 && asked >= followed.length
          ? `Encore ${left} historique${left > 1 ? "s" : ""} à lire. `
          : ""}
        {tab === "bilan"
          ? "Progression : écart médian sur les épreuves nagées les deux années ; en vert, plus rapide."
          : ""}
      </Hint>
    </>
  );
}

const waiting = (r: Row) => (r.state.error ? <span title={r.state.error}>—</span> : <Pending />);

const COLUMNS: Column<Row>[] = [
  {
    id: "name",
    label: "Nageur",
    value: (r) => r.swimmer.name,
    cell: (r) => (
      <>
        {r.swimmer.name}
        {r.swimmer.birthYear ? (
          <span className="ml-1.5 text-xs text-text-muted">{r.swimmer.birthYear}</span>
        ) : null}
      </>
    ),
  },
  {
    id: "gain",
    label: "Progression",
    hint: "Écart médian face à l'année d'avant, sur les épreuves nagées les deux années",
    value: (r) => (r.summary?.gainPercent == null ? null : -r.summary.gainPercent),
    text: (r) => (r.summary?.gainPercent == null ? null : signedPercent(-r.summary.gainPercent)),
    cell: (r) => {
      if (!r.summary) return waiting(r);
      const { gainPercent } = r.summary;
      return (
        <Delta cs={gainPercent === null ? null : -gainPercent}>
          {gainPercent === null ? "—" : signedPercent(-gainPercent)}
        </Delta>
      );
    },
  },
  {
    id: "records",
    label: "Records",
    hint: "Épreuves dont le record a été battu depuis 12 mois",
    first: "desc",
    value: (r) => r.summary?.records ?? null,
    cell: (r) => r.summary?.records ?? waiting(r),
  },
  {
    id: "count",
    label: "Courses",
    first: "desc",
    from: "sm",
    value: (r) => r.summary?.count ?? null,
    cell: (r) => r.summary?.count ?? waiting(r),
  },
  {
    id: "top",
    label: "Meilleure course",
    hint: "La mieux cotée en points FFN depuis 12 mois",
    align: "left",
    from: "sm",
    value: (r) => r.summary?.top?.points ?? null,
    text: (r) =>
      r.summary?.top ? `${eventText(r.summary.top)} ${formatTime(r.summary.top.timeCs)}` : null,
    cell: (r) =>
      r.summary?.top ? (
        <>
          <EventName event={r.summary.top} />{" "}
          <span className="font-semibold">{formatTime(r.summary.top.timeCs)}</span>
        </>
      ) : (
        "—"
      ),
  },
  {
    id: "points",
    label: "Points",
    first: "desc",
    value: (r) => r.summary?.top?.points ?? null,
    cell: (r) =>
      r.summary?.top ? (
        <>
          {r.summary.top.points}
          {r.summary.topGain ? (
            <span
              className={`ml-1.5 text-xs ${r.summary.topGain > 0 ? "text-better-text" : "text-worse-text"}`}
            >
              {r.summary.topGain > 0 ? "+" : "−"}
              {Math.abs(r.summary.topGain)}
            </span>
          ) : null}
        </>
      ) : (
        "—"
      ),
  },
  {
    id: "last",
    label: "Dernière course",
    first: "desc",
    from: "lg",
    value: (r) => r.summary?.lastDate ?? null,
    cell: (r) => (
      <span className="text-text-secondary">
        {r.summary?.lastDate ? formatIsoDate(r.summary.lastDate) : "—"}
      </span>
    ),
  },
  {
    id: "club",
    label: "Club",
    align: "left",
    from: "lg",
    value: (r) => r.swimmer.clubName,
    cell: (r) => (
      <span className="block max-w-56 truncate text-text-secondary">
        {r.swimmer.clubName ?? "—"}
      </span>
    ),
  },
];

interface RecordRow {
  swimmer: StudioSwimmer;
  race: Race;
  gainCs: number;
}

/** Records battus depuis un an, les plus récents d'abord ; premières courses exclues */
function RecordsTable({ rows, today }: { rows: Row[]; today: string }) {
  const since = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
  const records: RecordRow[] = rows.flatMap(({ swimmer, state }) =>
    markRecords(state.data?.races ?? [])
      .filter((r) => r.record && r.previousCs !== null && r.date > since)
      .map((race) => ({ swimmer, race, gainCs: race.timeCs - (race.previousCs as number) })),
  );
  return (
    <DataTable
      name="records"
      caption="Derniers records personnels"
      rows={records}
      rowKey={(r) => `${r.swimmer.iuf}-${eventKey(r.race)}-${r.race.date}-${r.race.timeCs}`}
      sort={{ id: "date", dir: "desc" }}
      limit={60}
      empty="Aucun record depuis un an."
      columns={[
        { id: "name", label: "Nageur", value: (r) => r.swimmer.name },
        {
          id: "event",
          label: "Épreuve",
          align: "left",
          value: (r) => eventText(r.race),
          cell: (r) => <EventName event={r.race} />,
        },
        {
          id: "time",
          label: "Temps",
          value: (r) => r.race.timeCs,
          text: (r) => formatTime(r.race.timeCs),
          cell: (r) => <span className="font-semibold">{formatTime(r.race.timeCs)}</span>,
        },
        {
          id: "gain",
          label: "Gain",
          value: (r) => r.gainCs,
          text: (r) => (r.gainCs / 100).toFixed(2),
          cell: (r) => <Delta cs={r.gainCs} />,
        },
        {
          id: "points",
          label: "Points",
          first: "desc",
          from: "sm",
          value: (r) => r.race.points,
        },
        {
          id: "date",
          label: "Date",
          first: "desc",
          from: "sm",
          value: (r) => r.race.date,
          cell: (r) => <span className="text-text-secondary">{formatIsoDate(r.race.date)}</span>,
        },
        {
          id: "city",
          label: "Lieu",
          align: "left",
          from: "lg",
          value: (r) => r.race.city,
          cell: (r) => <span className="text-text-secondary">{r.race.city ?? "—"}</span>,
        },
      ]}
    />
  );
}
