"use client";

import {
  compareEvents,
  eventKey,
  fastest,
  formBy,
  groupBy,
  markRecords,
  poolGaps,
  type Race,
  rankingSeasonLabel,
  rankingSeasonOf,
  summarizeEvents,
  summarizeYears,
} from "@intothepool/studio";
import { useState } from "react";
import { levelStyle } from "@/components/ui";
import { formatIsoDate, formatTime } from "@/lib/format";
import { useStudio } from "./context";
import { type Column, DataTable } from "./data-table";
import { LapTable } from "./lap-table";
import {
  BlockTitle,
  Choice,
  Delta,
  EventName,
  eventText,
  Hint,
  Select,
  signedPercent,
  signedTime,
  useUrlState,
  ViewTitle,
  WithPanel,
} from "./parts";
import { SeasonPanel, SeasonsTable } from "./seasons-table";

const LEVELS: Record<string, { label: string; style: string }> = {
  INT: { label: "International", style: "INTERNATIONAL" },
  NAT: { label: "National", style: "NATIONAL" },
  ZON: { label: "Interrégional", style: "REGIONAL" },
  REG: { label: "Régional", style: "REGIONAL" },
  DEP: { label: "Départemental", style: "DEPARTEMENTAL" },
  OTHER: { label: "Autre", style: "DEPARTEMENTAL" },
};
const LEVEL_ORDER = Object.keys(LEVELS);
const MONTHS = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre",
];

type Row = ReturnType<typeof markRecords>[number] & { id: string; bestCs: number };

export function RacesView() {
  const { swimmer, races } = useStudio();
  const url = useUrlState();
  const view = url.get("vue") ?? "liste";
  const bests = new Map(
    [...groupBy(races, eventKey)].map(([key, list]) => [key, fastest(list)?.timeCs ?? 0]),
  );
  const rows: Row[] = markRecords(races)
    .map((r, i) => ({ ...r, id: String(i), bestCs: bests.get(eventKey(r)) ?? r.timeCs }))
    .reverse();
  const events = [...groupBy(races, eventKey).values()]
    .map((list) => list[0] as Race)
    .sort(compareEvents);
  const seasons = [...new Set(races.map((r) => rankingSeasonOf(r.date)))].sort((a, b) => b - a);
  const event = url.get("e") ?? "";
  const level = url.get("niveau") ?? "";
  const year = url.get("annee") ?? "";
  const records = url.get("records") === "1";
  const filtered = rows.filter(
    (r) =>
      (!event || eventKey(r) === event) &&
      (!level || r.level === level) &&
      (!year || r.date.startsWith(year)) &&
      (!records || r.record),
  );
  const [open, setOpen] = useState<string | null>(null);
  const selected = rows.find((r) => r.id === open) ?? null;
  const summaries = summarizeYears(races, swimmer.birthYear);
  const [openSeason, setOpenSeason] = useState<number | null>(null);
  const season = summaries.find((s) => s.season === openSeason) ?? null;
  const close = () => {
    setOpen(null);
    setOpenSeason(null);
  };
  const years = [...new Set(races.map((r) => r.date.slice(0, 4)))].sort().reverse();

  return (
    <WithPanel
      open={selected !== null || season !== null}
      title={
        selected
          ? formatTime(selected.timeCs)
          : season
            ? `Saison ${rankingSeasonLabel(season.season)}`
            : ""
      }
      {...(selected ? { subtitle: `${eventText(selected)}, ${formatIsoDate(selected.date)}` } : {})}
      onClose={close}
      panel={
        selected ? (
          <RacePanel race={selected} races={races} />
        ) : season ? (
          <SeasonPanel season={season} />
        ) : null
      }
    >
      <ViewTitle
        title="Mes courses"
        aside={
          <Choice
            label="Vue"
            value={view}
            onChange={(v) => {
              close();
              url.set({ vue: v === "liste" ? null : v });
            }}
            options={[
              { value: "liste", label: "Liste" },
              { value: "saisons", label: "Saisons" },
              { value: "forme", label: "Forme" },
            ]}
          />
        }
      >
        {view === "forme"
          ? "Quand et où vous nagez le plus près de votre meilleur niveau."
          : view === "saisons"
            ? "Quelle a été votre meilleure saison, toutes épreuves confondues."
            : `Vos ${races.length} courses individuelles depuis ${seasons.at(-1)}, à trier et filtrer.`}
      </ViewTitle>
      {view === "forme" ? (
        <FormView races={races} />
      ) : view === "saisons" ? (
        <SeasonsTable seasons={summaries} open={openSeason} onOpen={setOpenSeason} />
      ) : (
        <DataTable
          name="courses"
          caption="Toutes les courses"
          rows={filtered}
          columns={COLUMNS}
          rowKey={(r) => r.id}
          onOpen={(r) => setOpen(r.id)}
          selected={open}
          sort={{ id: "date", dir: "desc" }}
          limit={100}
          empty="Aucune course avec ces filtres."
          toolbar={
            <>
              <Select
                label="Épreuve"
                value={event}
                onChange={(v) => url.set({ e: v })}
                options={[
                  { value: "", label: "Toutes les épreuves" },
                  ...events.map((e) => ({
                    value: eventKey(e),
                    label: eventText(e),
                    group: `Bassin de ${e.pool} m`,
                  })),
                ]}
              />
              <Select
                label="Niveau"
                value={level}
                onChange={(v) => url.set({ niveau: v })}
                options={[
                  { value: "", label: "Tous niveaux" },
                  ...LEVEL_ORDER.filter((l) => races.some((r) => r.level === l)).map((l) => ({
                    value: l,
                    label: LEVELS[l]?.label ?? l,
                  })),
                ]}
              />
              <Select
                label="Année"
                value={year}
                onChange={(v) => url.set({ annee: v })}
                options={[
                  { value: "", label: "Toutes années" },
                  ...years.map((y) => ({ value: y, label: y })),
                ]}
              />
              <label className="flex min-h-9 cursor-pointer items-center gap-2 text-[0.8125rem] font-semibold">
                <input
                  type="checkbox"
                  className="size-4 accent-ink"
                  checked={records}
                  onChange={(e) => url.set({ records: e.target.checked ? "1" : null })}
                />
                Records seulement
              </label>
              <span className="text-xs text-text-muted" aria-live="polite">
                {filtered.length} courses
              </span>
            </>
          }
        />
      )}
    </WithPanel>
  );
}

const COLUMNS: Column<Row>[] = [
  {
    id: "date",
    label: "Date",
    first: "desc",
    value: (r) => `${r.date}-${r.id.padStart(5, "0")}`,
    text: (r) => r.date,
    cell: (r) => formatIsoDate(r.date),
  },
  {
    id: "event",
    label: "Épreuve",
    align: "left",
    value: (r) => `${r.pool}-${r.stroke}-${String(r.distance).padStart(4, "0")}`,
    text: eventText,
    cell: (r) => <EventName event={r} />,
  },
  {
    id: "time",
    label: "Temps",
    value: (r) => r.timeCs,
    text: (r) => formatTime(r.timeCs),
    cell: (r) => <span className="font-semibold">{formatTime(r.timeCs)}</span>,
  },
  {
    id: "previous",
    label: "Écart au record",
    hint: "Face au record personnel d'avant la course",
    value: (r) => (r.previousCs === null ? null : (r.timeCs - r.previousCs) / r.previousCs),
    text: (r) => (r.previousCs === null ? null : signedTime(r.timeCs - r.previousCs)),
    cell: (r) =>
      r.previousCs === null ? (
        <span className="text-text-muted">première</span>
      ) : (
        <Delta cs={r.timeCs - r.previousCs} />
      ),
  },
  {
    id: "now",
    label: "Écart actuel",
    hint: "Face au record personnel d'aujourd'hui, en %",
    from: "lg",
    value: (r) => (r.timeCs - r.bestCs) / r.bestCs,
    text: (r) => signedPercent(((r.timeCs - r.bestCs) / r.bestCs) * 100),
    cell: (r) => (
      <span className="text-text-secondary">
        {r.timeCs === r.bestCs ? "record" : signedPercent(((r.timeCs - r.bestCs) / r.bestCs) * 100)}
      </span>
    ),
  },
  { id: "points", label: "Points", first: "desc", from: "sm", value: (r) => r.points },
  {
    id: "level",
    label: "Niveau",
    align: "left",
    from: "sm",
    value: (r) => LEVEL_ORDER.indexOf(r.level),
    text: (r) => LEVELS[r.level]?.label ?? r.level,
    cell: (r) => <LevelMark level={r.level} />,
  },
  {
    id: "city",
    label: "Lieu",
    align: "left",
    from: "lg",
    value: (r) => r.city,
    cell: (r) => <span className="text-text-secondary">{r.city ?? "—"}</span>,
  },
  {
    id: "splits",
    label: "Passages",
    from: "lg",
    first: "desc",
    value: (r) => r.splits.length,
    cell: (r) =>
      r.splits.length ? (
        <span className="text-text-secondary">
          {r.splits
            .map((s) => formatTime(s.cumulativeCs))
            .slice(0, 3)
            .join(" · ")}
          {r.splits.length > 3 ? " …" : ""}
        </span>
      ) : (
        <span className="text-text-disabled">—</span>
      ),
  },
  { id: "club", label: "Club", align: "left", from: "lg", optional: true, value: (r) => r.club },
];

function LevelMark({ level }: { level: string }) {
  const l = LEVELS[level] ?? { label: level, style: "DEPARTEMENTAL" };
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden="true" className={`size-2 rounded-full ${levelStyle(l.style).fill}`} />
      {l.label}
    </span>
  );
}

function RacePanel({ race, races }: { race: Row; races: Race[] }) {
  const record = fastest(
    races.filter((r) => eventKey(r) === eventKey(race) && r.splits.length > 0),
  );
  const same = record?.timeCs === race.timeCs && record?.date === race.date;
  return (
    <div className="pb-6">
      <p className="px-4 pt-1 pb-3 text-sm text-text-secondary">
        {race.city} · <LevelMark level={race.level} />
        {race.points ? ` · ${race.points} points` : ""}
      </p>
      {race.record && race.previousCs !== null ? (
        <p className="mx-4 mb-3 rounded-md bg-better-tint px-3 py-2 text-sm font-semibold text-better-text">
          Record battu de {formatTime(race.previousCs - race.timeCs)}
        </p>
      ) : null}
      {race.splits.length === 0 ? (
        <Hint>La FFN n'a pas publié les temps de passage de cette course.</Hint>
      ) : (
        <>
          <BlockTitle aside={!same && record ? `face à votre ${formatTime(record.timeCs)}` : ""}>
            Passages
          </BlockTitle>
          <LapTable swim={race} reference={same ? null : record} referenceLabel="Meilleure" />
        </>
      )}
    </div>
  );
}

/** Mois, niveaux et bassins où le nageur est le plus proche de son meilleur */
function FormView({ races }: { races: Race[] }) {
  const { today } = useStudio();
  const months = formBy(races, (r) => Number(r.date.slice(5, 7))).sort((a, b) => a.key - b.key);
  const levels = formBy(races, (r) => r.level).sort(
    (a, b) => LEVEL_ORDER.indexOf(a.key) - LEVEL_ORDER.indexOf(b.key),
  );
  const gaps = poolGaps(summarizeEvents(races, today));
  const bestMonth = [...months]
    .filter((m) => m.count >= 5)
    .sort((a, b) => a.gapPercent - b.gapPercent)[0];
  return (
    <>
      <div className="items-start lg:grid lg:grid-cols-2">
        <section>
          <BlockTitle aside="écart à votre meilleur de la saison">Mois par mois</BlockTitle>
          <GapBars
            rows={months.map((m) => ({
              label: MONTHS[m.key - 1] ?? "",
              count: m.count,
              gap: m.gapPercent,
              strong: m.key === bestMonth?.key,
            }))}
          />
        </section>
        <section>
          <BlockTitle aside="écart à votre meilleur de la saison">Niveau de compétition</BlockTitle>
          <GapBars
            rows={levels.map((l) => ({
              label: LEVELS[l.key]?.label ?? l.key,
              count: l.count,
              gap: l.gapPercent,
              strong: false,
            }))}
          />
          <Hint>
            Chaque course est comparée à la meilleure de la même épreuve dans la même saison (trois
            courses au moins). Barre courte : vous nagez près de votre meilleur.
          </Hint>
        </section>
      </div>
      <BlockTitle aside="record en 50 m moins record en 25 m">Petit ou grand bassin</BlockTitle>
      <DataTable
        name="bassins"
        caption="Écart entre les bassins"
        rows={gaps}
        rowKey={(g) => g.short.key}
        sort={{ id: "percent", dir: "asc" }}
        empty="Aucune épreuve nagée dans les deux bassins."
        columns={[
          {
            id: "event",
            label: "Épreuve",
            value: (g) => `${g.short.stroke}-${String(g.short.distance).padStart(4, "0")}`,
            text: (g) => eventText(g.short),
            cell: (g) => <EventName event={g.short} pool={false} />,
          },
          {
            id: "short",
            label: "25 m",
            value: (g) => g.short.best.timeCs,
            text: (g) => formatTime(g.short.best.timeCs),
            cell: (g) => formatTime(g.short.best.timeCs),
          },
          {
            id: "long",
            label: "50 m",
            value: (g) => g.long.best.timeCs,
            text: (g) => formatTime(g.long.best.timeCs),
            cell: (g) => formatTime(g.long.best.timeCs),
          },
          {
            id: "gap",
            label: "Écart",
            value: (g) => g.gapCs,
            text: (g) => signedTime(g.gapCs),
            cell: (g) => signedTime(g.gapCs),
          },
          {
            id: "percent",
            label: "Écart %",
            hint: "Plus il est faible, plus vous êtes à l'aise en grand bassin",
            value: (g) => g.gapPercent,
            cell: (g) => signedPercent(g.gapPercent),
          },
          {
            id: "points",
            label: "Points 25 / 50",
            from: "sm",
            hint: "Points FFN des deux records : le meilleur des deux est votre bassin",
            value: (g) => (g.short.best.points ?? 0) - (g.long.best.points ?? 0),
            text: (g) => `${g.short.best.points ?? ""} / ${g.long.best.points ?? ""}`,
            cell: (g) => {
              const better = (g.short.best.points ?? 0) >= (g.long.best.points ?? 0);
              return (
                <>
                  <span className={better ? "font-bold" : ""}>{g.short.best.points ?? "—"}</span>
                  {" / "}
                  <span className={better ? "" : "font-bold"}>{g.long.best.points ?? "—"}</span>
                </>
              );
            },
          },
        ]}
      />
    </>
  );
}

function GapBars({
  rows,
}: {
  rows: Array<{ label: string; count: number; gap: number; strong: boolean }>;
}) {
  const widest = Math.max(0.1, ...rows.map((r) => r.gap));
  if (rows.length === 0) return <Hint>Pas assez de courses pour comparer.</Hint>;
  return (
    <table className="w-full text-[0.8125rem] tabular-nums">
      <tbody>
        {rows.map((r) => (
          <tr key={r.label} className="border-t border-line">
            <th scope="row" className="w-28 py-2 pl-4 text-left font-medium">
              {r.label}
            </th>
            <td className="px-2 py-2">
              <span
                aria-hidden="true"
                className={`block h-2.5 rounded-sm ${r.strong ? "bg-better-text" : "bg-ink-raised-3"}`}
                style={{ width: `${Math.max(1, (r.gap / widest) * 100)}%` }}
              />
            </td>
            <td className="w-16 py-2 text-right font-semibold">
              {signedPercent(r.gap).replace("+", "")}
              {r.strong ? <span className="sr-only"> (meilleur mois)</span> : null}
            </td>
            <td className="w-28 py-2 pr-4 text-right text-text-muted">{r.count} courses</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
