"use client";

import {
  type EventState,
  type EventSummary,
  eventKey,
  formatPercent,
  markRecords,
  summarizeEvents,
} from "@intothepool/studio";
import { useState } from "react";
import Link from "@/components/link";
import { ProgressionChart } from "@/components/progression-chart";
import { buttonClass } from "@/components/ui";
import { formatIsoDate, formatTime } from "@/lib/format";
import { latestSeasonBests, type SeasonBest, standingOf } from "@/lib/studio/standing";
import type { StudioGrid } from "@/lib/studio/types";
import { type RankingState, useRankings } from "@/lib/studio/use-rankings";
import { useStudio } from "./context";
import { type Column, DataTable } from "./data-table";
import {
  BlockTitle,
  Choice,
  Delta,
  EventName,
  eventText,
  Figures,
  Hint,
  signedPercent,
  signedTime,
  useUrlState,
  ViewTitle,
  WithPanel,
} from "./parts";
import { ProfileMap } from "./profile-map";
import { Rank, TopPercent } from "./standing-cell";

export const STATE_LABEL: Record<EventState, { label: string; hint: string; className: string }> = {
  progress: {
    label: "En progrès",
    hint: "Record battu depuis moins de 12 mois",
    className: "bg-better-tint text-better-text",
  },
  plateau: {
    label: "Plateau",
    hint: "Pas de record depuis 12 mois, niveau stable à 0,5 % près",
    className: "bg-level-int-tint text-level-int-text",
  },
  behind: {
    label: "En retrait",
    hint: "Pas de record depuis 12 mois, plus lent qu'avant",
    className: "bg-level-nat-tint text-level-nat-text",
  },
  new: {
    label: "Nouvelle",
    hint: "Première course il y a moins de 12 mois",
    className: "bg-signal-soon-tint text-signal-soon",
  },
  inactive: {
    label: "À l'arrêt",
    hint: "Pas nagée depuis 12 mois",
    className: "bg-tile text-text-muted",
  },
};

export function StateBadge({ state }: { state: EventState }) {
  const s = STATE_LABEL[state];
  return (
    <span title={s.hint} className={`rounded px-1.5 py-0.5 text-xs font-semibold ${s.className}`}>
      {s.label}
    </span>
  );
}

/** Prochaine grille à franchir : la plus accessible encore plus rapide que le record */
export function nextGrid(grids: StudioGrid[], key: string, bestCs: number): StudioGrid | null {
  return grids
    .filter((g) => g.key === key && g.timeCs < bestCs)
    .reduce<StudioGrid | null>((a, g) => (!a || g.timeCs > a.timeCs ? g : a), null);
}

interface Row extends EventSummary {
  seasonBest: SeasonBest | null;
  ranking: RankingState;
  standing: ReturnType<typeof standingOf>;
  grid: StudioGrid | null;
  /** Toutes les grilles ouvertes au nageur sont franchies */
  allGrids: boolean;
  /** Temps à gagner pour la prochaine grille, en % du record */
  gridPercent: number | null;
}

const IDLE: RankingState = { data: null, loading: false, error: null };

export function EventsView() {
  const { swimmer, races, grids, today } = useStudio();
  const url = useUrlState();
  const pool = url.get("bassin") ?? "tous";
  const view = url.get("vue") === "carte" ? "carte" : "liste";
  const [open, setOpen] = useState<string | null>(null);

  const bests = latestSeasonBests(swimmer, races, today);
  const ranking = useRankings(
    [...bests.values()].map((b) => b.ranking),
    "times",
    swimmer.iuf,
  );
  const all: Row[] = summarizeEvents(races, today).map((e) => {
    const seasonBest = bests.get(e.key) ?? null;
    const state = seasonBest ? ranking(seasonBest.ranking) : IDLE;
    const grid = nextGrid(grids, e.key, e.best.timeCs);
    return {
      ...e,
      seasonBest,
      ranking: state,
      standing: seasonBest ? standingOf(state.data, seasonBest.race.timeCs) : null,
      grid,
      allGrids: !grid && grids.some((g) => g.key === e.key),
      gridPercent: grid ? ((e.best.timeCs - grid.timeCs) / e.best.timeCs) * 100 : null,
    };
  });
  // Pas de course depuis un an : la page s'ouvre sur toutes les épreuves plutôt que vide
  const active = all.some((e) => e.state !== "inactive");
  const scope = url.get("voir") ?? (active ? "actives" : "toutes");
  const rows = all.filter(
    (e) =>
      (pool === "tous" || String(e.pool) === pool) &&
      (scope === "toutes" || e.state !== "inactive"),
  );
  const selected = all.find((e) => e.key === open) ?? null;

  return (
    <WithPanel
      open={selected !== null}
      title={selected ? eventText(selected) : ""}
      {...(selected ? { subtitle: `${selected.count} courses` } : {})}
      onClose={() => setOpen(null)}
      panel={selected ? <EventPanel row={selected} /> : null}
    >
      <ViewTitle
        title="Mes épreuves"
        aside={
          <Choice
            label="Vue"
            value={view}
            onChange={(v) => url.set({ vue: v === "liste" ? null : v })}
            options={[
              { value: "liste", label: "Liste" },
              { value: "carte", label: "Carte" },
            ]}
          />
        }
      >
        Votre niveau, votre élan et votre place parmi les Français de votre âge, épreuve par
        épreuve.
      </ViewTitle>
      <Highlights rows={all} />
      {view === "carte" ? (
        <ProfileMap
          cells={all}
          pool={pool === "50" ? 50 : 25}
          onPool={(p) => url.set({ bassin: String(p) })}
          selected={open}
          onOpen={setOpen}
        />
      ) : (
        <DataTable
          name="epreuves"
          caption="Bilan par épreuve"
          rows={rows}
          columns={COLUMNS}
          rowKey={(r) => r.key}
          onOpen={(r) => setOpen(r.key)}
          selected={open}
          sort={{ id: "top", dir: "asc" }}
          empty="Aucune épreuve nagée depuis 12 mois dans ce bassin."
          toolbar={
            <>
              <Choice
                label="Bassin"
                value={pool}
                onChange={(v) => url.set({ bassin: v === "tous" ? null : v })}
                options={[
                  { value: "tous", label: "Tous" },
                  { value: "25", label: "25 m" },
                  { value: "50", label: "50 m" },
                ]}
              />
              <Choice
                label="Épreuves montrées"
                value={scope}
                onChange={(v) => url.set({ voir: v })}
                options={[
                  { value: "actives", label: "Cette année" },
                  { value: "toutes", label: "Toutes" },
                ]}
              />
            </>
          }
        />
      )}
      <Hint>
        Top % et rang : parmi les nageurs de votre âge (toutes catégories après 24 ans) classés par
        la FFN sur l'épreuve, avec votre meilleur temps de la saison de classement (l'année civile).
        Évolution : meilleur temps des 12 derniers mois face aux 12 mois d'avant.
      </Hint>
    </WithPanel>
  );
}

const COLUMNS: Column<Row>[] = [
  {
    id: "event",
    label: "Épreuve",
    value: (r) => `${r.pool}-${r.stroke}-${String(r.distance).padStart(4, "0")}`,
    text: eventText,
    cell: (r) => <EventName event={r} />,
  },
  {
    id: "best",
    label: "Record",
    value: (r) => r.best.timeCs,
    text: (r) => formatTime(r.best.timeCs),
    cell: (r) => <span className="font-semibold">{formatTime(r.best.timeCs)}</span>,
  },
  {
    id: "top",
    label: "Top %",
    hint: "Place parmi les Français de votre âge cette saison",
    value: (r) =>
      // Au-delà des temps connus, rangé après les rangs exacts
      r.standing ? r.standing.topPercent + (r.standing.rank === null ? 100 : 0) : null,
    text: (r) =>
      r.standing
        ? `${r.standing.rank === null ? "hors " : ""}top ${formatPercent(r.standing.topPercent)} %`
        : null,
    cell: (r) => <TopPercent state={r.ranking} standing={r.standing} />,
  },
  {
    id: "rank",
    label: "Rang",
    hint: "Rang français sur le nombre de nageurs classés à votre âge",
    from: "sm",
    value: (r) => r.standing?.rank ?? null,
    text: (r) => (r.standing?.rank ? `${r.standing.rank} / ${r.standing.total}` : null),
    cell: (r) => <Rank standing={r.standing} />,
  },
  {
    id: "points",
    label: "Points",
    hint: "Points FFN du record (table de cotation)",
    first: "desc",
    from: "sm",
    value: (r) => r.best.points,
  },
  {
    id: "recent",
    label: "12 mois",
    hint: "Meilleur temps des 12 derniers mois",
    from: "lg",
    value: (r) => r.recent?.timeCs ?? null,
    text: (r) => (r.recent ? formatTime(r.recent.timeCs) : null),
    cell: (r) => (r.recent ? formatTime(r.recent.timeCs) : "—"),
  },
  {
    id: "gain",
    label: "Évolution",
    hint: "12 derniers mois face aux 12 mois d'avant",
    value: (r) => (r.gainPercent === null ? null : -r.gainPercent),
    text: (r) => (r.gainCs === null ? null : signedTime(-r.gainCs)),
    cell: (r) => <Delta cs={r.gainCs === null ? null : -r.gainCs} />,
  },
  {
    id: "gainPercent",
    label: "Évolution %",
    from: "lg",
    optional: true,
    value: (r) => (r.gainPercent === null ? null : -r.gainPercent),
    cell: (r) => (
      <Delta cs={r.gainCs === null ? null : -r.gainCs}>
        {signedPercent(-(r.gainPercent ?? 0))}
      </Delta>
    ),
  },
  {
    id: "state",
    label: "Élan",
    align: "left",
    from: "sm",
    value: (r) => ["progress", "new", "plateau", "behind", "inactive"].indexOf(r.state),
    text: (r) => STATE_LABEL[r.state].label,
    cell: (r) => <StateBadge state={r.state} />,
  },
  {
    id: "grid",
    label: "Prochaine grille",
    hint: "Temps de qualification le plus proche encore à franchir, et ce qu'il reste à gagner",
    align: "left",
    from: "lg",
    value: (r) => r.gridPercent,
    text: (r) => (r.grid ? `${r.grid.label} ${formatTime(r.grid.timeCs)}` : null),
    cell: (r) =>
      r.grid ? (
        <>
          <span className="font-semibold">{signedTime(r.grid.timeCs - r.best.timeCs)}</span>
          <span className="ml-2 text-text-muted">{r.grid.label}</span>
        </>
      ) : r.allGrids ? (
        <span className="text-better-text">toutes franchies</span>
      ) : (
        <span className="text-text-disabled">—</span>
      ),
  },
  {
    id: "spread",
    label: "Régularité",
    hint: "Écart habituel de vos courses à votre meilleure de l'année (3 courses au moins)",
    from: "lg",
    optional: true,
    value: (r) => r.spreadPercent,
    cell: (r) =>
      r.spreadPercent === null ? "—" : `${r.spreadPercent.toFixed(1).replace(".", ",")} %`,
  },
  {
    id: "count",
    label: "Courses",
    first: "desc",
    from: "lg",
    value: (r) => r.count,
  },
  {
    id: "bestDate",
    label: "Record le",
    first: "desc",
    from: "lg",
    optional: true,
    value: (r) => r.best.date,
    cell: (r) => formatIsoDate(r.best.date),
  },
  {
    id: "last",
    label: "Dernière course",
    first: "desc",
    from: "lg",
    value: (r) => r.lastDate,
    cell: (r) => <span className="text-text-secondary">{formatIsoDate(r.lastDate)}</span>,
  },
];

/** Réponses immédiates, avant même de lire le tableau */
function Highlights({ rows }: { rows: Row[] }) {
  const pick = (better: (a: Row, b: Row) => boolean, keep: (r: Row) => boolean) =>
    rows.filter(keep).reduce<Row | null>((a, r) => (!a || better(r, a) ? r : a), null);
  const ranked = pick(
    (a, b) => (a.standing?.topPercent ?? 100) < (b.standing?.topPercent ?? 100),
    (r) => r.standing?.rank != null,
  );
  const gained = pick(
    (a, b) => (a.gainPercent ?? 0) > (b.gainPercent ?? 0),
    (r) => (r.gainPercent ?? 0) > 0,
  );
  const close = pick(
    (a, b) => (a.gridPercent ?? 0) < (b.gridPercent ?? 0),
    (r) => r.gridPercent !== null && r.state !== "inactive",
  );
  const points = pick(
    (a, b) => (a.best.points ?? 0) > (b.best.points ?? 0),
    () => true,
  );
  const items = [
    ranked?.standing && {
      label: "Épreuve la mieux classée",
      value: eventText(ranked),
      detail: `top ${formatPercent(ranked.standing.topPercent)} %`,
    },
    gained && {
      label: "Plus forte progression en un an",
      value: eventText(gained),
      detail: signedPercent(-(gained.gainPercent ?? 0)),
    },
    close?.grid && {
      label: `Grille la plus proche : ${close.grid.label}`,
      value: eventText(close),
      detail: signedTime(close.grid.timeCs - close.best.timeCs),
    },
    rows.some((r) => r.state !== "inactive")
      ? {
          label: "Records battus depuis un an",
          value: rows.filter((r) => r.state === "progress").length,
          detail: `sur ${rows.filter((r) => r.state !== "inactive").length} épreuves nagées`,
        }
      : points?.best.points
        ? {
            label: `Meilleure performance, ${formatIsoDate(points.best.date)}`,
            value: eventText(points),
            detail: `${formatTime(points.best.timeCs)} · ${points.best.points} points`,
          }
        : null,
  ].filter((i) => !!i);
  return <Figures items={items} />;
}

function EventPanel({ row }: { row: Row }) {
  const { swimmer, races } = useStudio();
  const all = markRecords(races.filter((r) => eventKey(r) === row.key));
  const recent = all.slice(-6).reverse();
  const points = row.best.points ? `${row.best.points} points` : null;
  const base = `/studio/${swimmer.iuf}`;
  return (
    <div className="flex flex-col pb-6">
      <div className="px-4 pt-3 pb-4">
        {all.length > 1 ? (
          <ProgressionChart
            key={row.key}
            points={all.map((r) => ({
              date: r.date,
              timeCs: r.timeCs,
              personalBest: r.record,
              city: r.city,
            }))}
            targets={row.grid ? [row.grid] : []}
            label={eventText(row)}
            rest={<span className="text-[0.8125rem] text-text-muted">{points}</span>}
          />
        ) : (
          <>
            <span className="figure-l">{formatTime(row.best.timeCs)}</span>
            <p className="text-sm text-text-secondary">
              Record du {formatIsoDate(row.best.date)}
              {points ? ` · ${points}` : ""}
            </p>
          </>
        )}
      </div>
      <Figures
        items={[
          {
            label: `À votre âge en ${row.seasonBest?.season ?? "—"}`,
            value: <TopPercent state={row.ranking} standing={row.standing} />,
          },
          {
            label: "Évolution en un an",
            value: <Delta cs={row.gainCs === null ? null : -row.gainCs} />,
          },
        ]}
      />
      {row.grid ? (
        <p className="px-4 pt-4 text-sm">
          Prochaine grille :{" "}
          <Link href={row.grid.href} className="font-semibold underline underline-offset-2">
            {row.grid.label}
          </Link>
          , {formatTime(row.grid.timeCs)}. Il reste{" "}
          <span className="font-semibold">{formatTime(row.best.timeCs - row.grid.timeCs)}</span> à
          gagner.
        </p>
      ) : null}
      <BlockTitle>Dernières courses</BlockTitle>
      <ul className="text-[0.8125rem] tabular-nums">
        {recent.map((r) => (
          <li
            key={`${r.date}-${r.timeCs}`}
            className="flex items-center justify-between gap-3 border-t border-line px-4 py-2"
          >
            <span className="min-w-0 truncate text-text-secondary">
              {formatIsoDate(r.date)} · {r.city}
            </span>
            <span className="shrink-0">
              <span className="font-semibold">{formatTime(r.timeCs)}</span>
              <span className="ml-2 inline-block w-14 text-right">
                {r.timeCs === row.best.timeCs ? (
                  <span className="text-better-text">record</span>
                ) : (
                  <Delta cs={r.timeCs - row.best.timeCs} />
                )}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <div className="grid gap-2 px-4 pt-5">
        <Link className={buttonClass()} href={`${base}/epreuve?e=${row.key}`}>
          Analyser l'épreuve
        </Link>
        <Link className={buttonClass("secondary")} href={`${base}/passages?e=${row.key}`}>
          Voir les passages
        </Link>
      </div>
    </div>
  );
}
