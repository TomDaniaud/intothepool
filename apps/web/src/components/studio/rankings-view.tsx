"use client";

import { findRankingArea, RANKING_AREAS, type RankingRow, rankingArea } from "@intothepool/ffn";
import {
  type EventRef,
  eventKey,
  FIRST_RANKING_SEASON,
  fastest,
  formatPercent,
  laps,
  level,
  parseEventKey,
  type Race,
  rankingSeasonLabel,
  rankingSeasonOf,
  rankingSeasonPeriod,
  topGroups,
} from "@intothepool/studio";
import { useState } from "react";
import Link from "@/components/link";
import { buttonClass, Notice } from "@/components/ui";
import { displayName, formatIsoDate, formatTime, titleCase } from "@/lib/format";
import { latestSeasonBests, standingOf } from "@/lib/studio/standing";
import type { RankingKey } from "@/lib/studio/types";
import { retryRankings, useRankings } from "@/lib/studio/use-rankings";
import { ClubsTable } from "./clubs-table";
import { useStudio } from "./context";
import { type Column, DataTable } from "./data-table";
import { LapTable } from "./lap-table";
import { LevelsTable } from "./levels-table";
import {
  BlockTitle,
  Choice,
  Delta,
  eventText,
  Figures,
  Hint,
  Select,
  signedPercent,
  useUrlState,
  ViewTitle,
  WithPanel,
} from "./parts";
import { Pending } from "./standing-cell";

const EVENTS: Array<[string, number[]]> = [
  ["NL", [50, 100, 200, 400, 800, 1500]],
  ["DOS", [50, 100, 200]],
  ["BRASSE", [50, 100, 200]],
  ["PAP", [50, 100, 200]],
  ["4N", [100, 200, 400]],
];
/** Épreuves classées ; le 100 4 nages n'existe qu'en petit bassin */
export const RANKED_EVENTS: EventRef[] = ([25, 50] as const).flatMap((pool) =>
  EVENTS.flatMap(([stroke, distances]) =>
    distances
      .filter((d) => !(pool === 50 && stroke === "4N" && d === 100))
      .map((distance) => ({ pool, stroke, distance })),
  ),
);
export const EVENT_OPTIONS = RANKED_EVENTS.map((e) => ({
  value: eventKey(e),
  label: eventText(e),
  group: `Bassin de ${e.pool} m`,
}));

/** En dessous, 5 % des classés ne font pas un nageur entier (petit département) */
const MIN_FOR_TOP = 20;

const AGES = Array.from({ length: 13 }, (_, i) => i + 12);

interface Row extends RankingRow {
  gapCs: number;
  mineCs: number | null;
}

export function RankingsView() {
  const { swimmer, races, followed, today } = useStudio();
  const url = useUrlState();
  const current = rankingSeasonOf(today);
  const bests = latestSeasonBests(swimmer, races, today);
  // À l'ouverture : l'épreuve où le nageur a le plus de points, à son âge
  const favorite = [...bests.values()].sort(
    (a, b) => (b.race.points ?? 0) - (a.race.points ?? 0),
  )[0];
  const event = parseEventKey(url.get("e")) ??
    favorite?.race ?? { pool: 25 as const, stroke: "NL", distance: 100 };
  const season = Number(url.get("saison")) || favorite?.season || current;
  const ageParam = url.get("age");
  const ownAge = swimmer.birthYear ? season - swimmer.birthYear : null;
  const age =
    ageParam === "tous"
      ? null
      : // Avant 12 ans, le premier âge classé ; après 24 ans, toutes catégories
        Number(ageParam) || (ownAge !== null && ownAge <= 24 ? Math.max(12, ownAge) : null);
  const gender = (url.get("genre") as "F" | "M" | null) ?? swimmer.gender ?? "F";
  const tab = url.get("vue") ?? "nageurs";
  const allEvents = tab === "clubs" && url.get("epreuves") === "toutes";
  // Le tableau des régions n'a de sens que pour toute la France
  const area = tab === "regions" ? null : rankingArea(Number(url.get("zone")));
  const national: RankingKey = {
    season,
    pool: event.pool,
    gender,
    distance: event.distance,
    stroke: event.stroke,
    age,
  };
  const query: RankingKey = { ...national, area: area?.id ?? null };

  // Le nageur a-t-il sa place dans ce classement, et avec quel temps ?
  const eligible = gender === swimmer.gender && (age === null || age === ownAge);
  const mine = eligible
    ? fastest(
        races.filter((r) => eventKey(r) === eventKey(event) && rankingSeasonOf(r.date) === season),
      )
    : null;
  const light = useRankings([query], "rows")(query);
  const beyond =
    mine !== null && standingOf(light.data, mine.timeCs)?.rank === null && age !== null;
  // Sa région et son département, d'après sa ligne ou celle d'un nageur du même club
  const france = useRankings([national], "rows")(national).data?.rows ?? [];
  const near =
    france.find((r) => r.iuf === swimmer.iuf) ??
    france.find((r) => r.clubName !== null && r.clubName === swimmer.clubName);
  const areas = [
    findRankingArea("region", near?.region),
    findRankingArea("department", near?.department),
  ].filter((a) => a !== null);
  const full = useRankings(beyond ? [query] : [], "full")(query);
  const state = beyond ? { ...full, data: light.data } : light;
  const { data } = light;
  const standing = mine ? standingOf(data, mine.timeCs) : null;
  const first = data?.times[0];
  const top5 = data && data.total >= MIN_FOR_TOP ? level(data, 5) : null;

  const rows: Row[] = (data?.rows ?? []).map((r) => ({
    ...r,
    gapCs: r.timeCs - (first ?? r.timeCs),
    mineCs: mine ? r.timeCs - mine.timeCs : null,
  }));
  const [open, setOpen] = useState<string | null>(null);
  const selected = rows.find((r) => r.iuf === open) ?? null;
  const known = new Set([swimmer.iuf, ...followed.map((f) => f.iuf)]);
  const title = `${eventText(event)}, ${gender === "F" ? "dames" : "messieurs"}`;

  return (
    <WithPanel
      open={selected !== null}
      title={selected ? displayName(selected.lastName, selected.firstName) : ""}
      {...(selected ? { subtitle: `${selected.rank}e · ${formatTime(selected.timeCs)}` } : {})}
      onClose={() => setOpen(null)}
      panel={selected ? <RankedPanel row={selected} event={event} mine={mine} /> : null}
    >
      <ViewTitle
        title="Classements"
        aside={
          <Choice
            label="Vue"
            value={tab}
            onChange={(v) => url.set({ vue: v === "nageurs" ? null : v })}
            options={[
              { value: "nageurs", label: "Nageurs" },
              { value: "clubs", label: "Clubs" },
              { value: "regions", label: "Régions" },
              { value: "niveau", label: "Niveau" },
            ]}
          />
        }
      >
        {allEvents
          ? `Toutes les épreuves en ${event.pool} m, ${gender === "F" ? "dames" : "messieurs"}`
          : title}
        {area ? `, ${area.name}` : ""}, {age ? `${age} ans` : "toutes catégories"},{" "}
        {rankingSeasonPeriod(season)}.
      </ViewTitle>
      <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-2">
        {tab === "clubs" ? (
          <Choice
            label="Étendue"
            value={allEvents ? "toutes" : "une"}
            onChange={(v) => url.set({ epreuves: v === "toutes" ? v : null })}
            options={[
              { value: "une", label: "Une épreuve" },
              { value: "toutes", label: "Toutes" },
            ]}
          />
        ) : null}
        {allEvents ? (
          <Choice
            label="Bassin"
            value={String(event.pool)}
            onChange={(v) => url.set({ e: eventKey({ ...event, pool: Number(v) as 25 | 50 }) })}
            options={[
              { value: "25", label: "25 m" },
              { value: "50", label: "50 m" },
            ]}
          />
        ) : (
          <Select
            label="Épreuve"
            value={eventKey(event)}
            options={EVENT_OPTIONS}
            onChange={(v) => url.set({ e: v })}
          />
        )}
        <Choice
          label="Genre"
          value={gender}
          onChange={(v) => url.set({ genre: v })}
          options={[
            { value: "F", label: "Dames" },
            { value: "M", label: "Messieurs" },
          ]}
        />
        <Select
          label="Âge"
          value={age === null ? "tous" : String(age)}
          onChange={(v) => url.set({ age: v })}
          options={[
            { value: "tous", label: "Tous âges" },
            ...AGES.map((a) => ({
              value: String(a),
              label: `${a} ans${a === ownAge ? " (vous)" : ""}`,
            })),
          ]}
        />
        {tab !== "regions" ? (
          <Select
            label="Zone"
            shrink
            value={String(area?.id ?? 0)}
            onChange={(v) => url.set({ zone: v === "0" ? null : v })}
            options={[
              { value: "0", label: "France" },
              ...areas.map((a) => ({ value: String(a.id), label: a.name, group: "Près de vous" })),
              ...RANKING_AREAS.filter((a) => !areas.includes(a)).map((a) => ({
                value: String(a.id),
                label: a.name,
                group: a.kind === "region" ? "Régions" : "Départements",
              })),
            ]}
          />
        ) : null}
        {tab !== "niveau" ? (
          <Select
            label="Saison"
            value={String(season)}
            onChange={(v) => url.set({ saison: v })}
            options={Array.from({ length: current - FIRST_RANKING_SEASON + 1 }, (_, i) => ({
              value: String(current - i),
              label: rankingSeasonLabel(current - i),
            }))}
          />
        ) : null}
      </div>
      {tab === "niveau" ? (
        <LevelHistory query={query} current={current} />
      ) : allEvents ? (
        <ClubsTable
          key={`${event.pool}-${gender}-${age}-${season}-${area?.id ?? 0}`}
          query={query}
          events={RANKED_EVENTS.filter((e) => e.pool === event.pool)}
          clubName={swimmer.clubName}
        />
      ) : light.error && !data ? (
        <Notice tone="warning">
          {light.error}.{" "}
          <button type="button" className="font-semibold underline" onClick={retryRankings}>
            Réessayer
          </button>
        </Notice>
      ) : (
        <>
          <Figures
            items={[
              {
                label: gender === "F" ? "Nageuses classées" : "Nageurs classés",
                value: data ? data.total.toLocaleString("fr-FR") : <Pending />,
              },
              {
                label: "Meilleur temps",
                value: first ? formatTime(first) : data ? "—" : <Pending />,
              },
              {
                label: age === null ? "Entrée dans les 100 premiers" : "Entrée dans le top 5 %",
                value:
                  age === null && data?.times[99] ? (
                    formatTime(data.times[99])
                  ) : top5 ? (
                    formatTime(top5.entryCs)
                  ) : data ? (
                    "—"
                  ) : (
                    <Pending />
                  ),
                detail: top5 ? `${top5.count} places` : undefined,
              },
              ...(mine
                ? [
                    {
                      label: `Votre place avec ${formatTime(mine.timeCs)}`,
                      value: standing?.rank ? (
                        `${standing.rank}${standing.rank === 1 ? (gender === "F" ? "re" : "er") : "e"}`
                      ) : data && (age === null || !state.loading) ? (
                        "au-delà de 100"
                      ) : (
                        <Pending />
                      ),
                      detail: standing?.rank
                        ? `top ${formatPercent(standing.topPercent)} %`
                        : beyond && state.loading
                          ? "calcul du rang exact…"
                          : undefined,
                    },
                  ]
                : []),
            ]}
          />
          {tab === "nageurs" ? (
            <div className="items-start 2xl:grid 2xl:grid-cols-[minmax(0,1fr)_22rem]">
              <DataTable
                name="classement"
                caption={`Classement ${title}`}
                rows={rows}
                columns={COLUMNS}
                rowKey={(r) => r.iuf}
                onOpen={(r) => setOpen(r.iuf)}
                selected={open}
                highlight={(r) => known.has(r.iuf)}
                empty={data ? "Aucun nageur classé." : "Lecture du classement…"}
                toolbar={
                  <span className="text-xs text-text-muted">
                    {data && data.total > rows.length
                      ? `Les ${rows.length} premiers sur ${data.total.toLocaleString("fr-FR")}`
                      : ""}
                  </span>
                }
              />
              <section className="2xl:border-l 2xl:border-line">
                <BlockTitle>Temps à réaliser</BlockTitle>
                <LevelsTable
                  query={query}
                  state={beyond ? full : light}
                  timeCs={mine?.timeCs ?? null}
                  standing={standing}
                />
              </section>
            </div>
          ) : (
            <GroupsTable rows={rows} by={tab === "clubs" ? "clubName" : "region"} loading={!data} />
          )}
        </>
      )}
    </WithPanel>
  );
}

const COLUMNS: Column<Row>[] = [
  {
    id: "name",
    label: "Nageur",
    value: (r) => `${r.lastName} ${r.firstName}`,
    cell: (r) => (
      <>
        <span className="mr-2 inline-block w-7 text-right text-text-muted">{r.rank}</span>
        {displayName(r.lastName, r.firstName)}
      </>
    ),
  },
  {
    id: "time",
    label: "Temps",
    value: (r) => r.timeCs,
    text: (r) => formatTime(r.timeCs),
    cell: (r) => <span className="font-semibold">{formatTime(r.timeCs)}</span>,
  },
  {
    id: "mine",
    label: "Vous",
    hint: "Son temps moins le vôtre : en vert, plus rapide que vous",
    value: (r) => r.mineCs,
    text: (r) => (r.mineCs === null ? null : (r.mineCs / 100).toFixed(2)),
    cell: (r) => <Delta cs={r.mineCs} />,
  },
  {
    id: "gap",
    label: "Écart au 1er",
    from: "lg",
    value: (r) => r.gapCs,
    text: (r) => (r.gapCs / 100).toFixed(2),
    cell: (r) => (
      <span className="text-text-secondary">{r.gapCs ? `+${formatTime(r.gapCs)}` : "—"}</span>
    ),
  },
  { id: "points", label: "Points", first: "desc", from: "sm", value: (r) => r.points },
  {
    id: "year",
    label: "Née/né en",
    from: "lg",
    optional: true,
    value: (r) => r.birthYear,
  },
  {
    id: "club",
    label: "Club",
    align: "left",
    from: "sm",
    value: (r) => r.clubName && titleCase(r.clubName),
    cell: (r) => (
      <span className="block max-w-56 truncate text-text-secondary">
        {r.clubName ? titleCase(r.clubName) : "—"}
      </span>
    ),
  },
  {
    id: "region",
    label: "Région",
    align: "left",
    from: "lg",
    value: (r) => r.region && titleCase(r.region),
    cell: (r) => (
      <span className="text-text-secondary">{r.region ? titleCase(r.region) : "—"}</span>
    ),
  },
  {
    id: "date",
    label: "Compétition",
    align: "left",
    from: "lg",
    value: (r) => r.date,
    cell: (r) => (
      <span className="text-text-secondary">
        {r.date ? formatIsoDate(r.date) : "—"}
        {r.city ? ` · ${titleCase(r.city)}` : ""}
      </span>
    ),
  },
];

/** Nageur du classement : sa course face à la nôtre */
function RankedPanel({ row, event, mine }: { row: Row; event: EventRef; mine: Race | null }) {
  const { swimmer } = useStudio();
  const swim = { distance: event.distance, timeCs: row.timeCs, splits: row.splits };
  const self = row.iuf === swimmer.iuf;
  return (
    <div className="pb-6">
      <p className="px-4 pt-1 pb-3 text-sm text-text-secondary">
        {[
          row.birthYear,
          row.clubName && titleCase(row.clubName),
          row.region && titleCase(row.region),
        ]
          .filter(Boolean)
          .join(" · ")}
        {row.competitionName ? (
          <span className="mt-1 block text-text-muted">{row.competitionName}</span>
        ) : null}
      </p>
      {laps(swim).length === 0 ? (
        <Hint>La FFN n'a pas publié ses temps de passage.</Hint>
      ) : mine?.splits.length && !self ? (
        <>
          <BlockTitle aside="en rouge, où vous perdez du temps">Vous face à ce nageur</BlockTitle>
          <LapTable swim={mine} reference={swim} referenceLabel="Adversaire" />
        </>
      ) : (
        <>
          <BlockTitle>Passages</BlockTitle>
          <LapTable swim={swim} />
        </>
      )}
      <div className="grid gap-2 px-4 pt-5">
        {!self ? (
          <Link className={buttonClass()} href={`/studio/${swimmer.iuf}/comparer?avec=${row.iuf}`}>
            Comparer toutes les épreuves
          </Link>
        ) : null}
        <Link className={buttonClass("secondary")} href={`/studio/${row.iuf}`}>
          Ouvrir dans le studio
        </Link>
      </div>
    </div>
  );
}

function GroupsTable({
  rows,
  by,
  loading,
}: {
  rows: Row[];
  by: "clubName" | "region";
  loading: boolean;
}) {
  const groups = topGroups(rows, by).map((g) => ({ ...g, share: (g.count / rows.length) * 100 }));
  return (
    <>
      <DataTable
        name={by === "region" ? "regions" : "clubs"}
        caption="Présence parmi les cent premiers"
        rows={groups}
        rowKey={(g) => g.name}
        sort={{ id: "count", dir: "desc" }}
        empty={loading ? "Lecture du classement…" : "Aucun nageur classé."}
        columns={[
          {
            id: "name",
            label: by === "region" ? "Région" : "Club",
            value: (g) => titleCase(g.name),
          },
          { id: "count", label: "Nageurs", first: "desc", value: (g) => g.count },
          {
            id: "share",
            label: "Part",
            first: "desc",
            value: (g) => g.share,
            cell: (g) => (
              <span className="flex items-center justify-end gap-2">
                <span aria-hidden="true" className="h-2 w-24 max-sm:hidden">
                  <span
                    className="block h-full rounded-sm bg-ink-raised-3"
                    style={{ width: `${(g.count / (groups[0]?.count ?? 1)) * 100}%` }}
                  />
                </span>
                {Math.round(g.share)} %
              </span>
            ),
          },
          { id: "best", label: "Meilleur rang", value: (g) => g.bestRank },
        ]}
      />
      {rows.length > 0 ? <Hint>Parmi les {rows.length} premiers de ce classement.</Hint> : null}
    </>
  );
}

const SEASONS_SHOWN = 10;

/** Le niveau monte-t-il ? Repères du même âge, saison après saison */
function LevelHistory({ query, current }: { query: RankingKey; current: number }) {
  const queries = Array.from({ length: SEASONS_SHOWN }, (_, i) => ({
    ...query,
    season: current - i,
  }));
  const read = useRankings(queries, "times");
  const rows = queries.map((q, i) => {
    const state = read(q);
    const { data } = state;
    const previous = queries[i + 1] ? read(queries[i + 1] as RankingKey).data : null;
    const top = data && data.total >= MIN_FOR_TOP ? level(data, 5) : null;
    const before = previous && previous.total >= MIN_FOR_TOP ? level(previous, 5) : null;
    return {
      season: q.season,
      state,
      total: data?.total ?? null,
      first: data?.times[0] ?? null,
      eighth: data?.times[7] ?? null,
      entry: top?.entryCs ?? null,
      change: top && before ? ((top.entryCs - before.entryCs) / before.entryCs) * 100 : null,
    };
  });
  type LevelRow = (typeof rows)[number];
  const time = (id: string, label: string, get: (r: LevelRow) => number | null, hint?: string) =>
    ({
      id,
      label,
      ...(hint ? { hint } : {}),
      value: get,
      text: (r: LevelRow) => formatTime(get(r)),
      cell: (r: LevelRow) => {
        const value = get(r);
        return value !== null ? formatTime(value) : r.state.loading ? <Pending /> : "—";
      },
    }) satisfies Column<LevelRow>;
  return (
    <>
      <DataTable
        name="niveau"
        caption="Niveau du classement par saison"
        rows={rows}
        rowKey={(r) => String(r.season)}
        sort={{ id: "season", dir: "desc" }}
        columns={[
          {
            id: "season",
            label: "Saison",
            first: "desc",
            value: (r) => r.season,
            text: (r) => rankingSeasonLabel(r.season),
            cell: (r) => rankingSeasonLabel(r.season),
          },
          time("first", "1er", (r) => r.first),
          { ...time("eighth", "8e", (r) => r.eighth), from: "sm" },
          time("entry", "Entrée top 5 %", (r) => r.entry),
          {
            id: "change",
            label: "Évolution",
            hint: "Temps d'entrée du top 5 % face à la saison d'avant : en vert, le niveau monte",
            value: (r) => r.change,
            cell: (r) => (
              <Delta cs={r.change}>{r.change === null ? "—" : signedPercent(r.change)}</Delta>
            ),
          },
          {
            id: "total",
            label: "Classés",
            first: "desc",
            from: "sm",
            value: (r) => r.total,
            cell: (r) => r.total?.toLocaleString("fr-FR") ?? "—",
          },
        ]}
      />
      <Hint>
        La saison 2020-21 couvre seize mois (changement de calendrier de la FFN) : son niveau n'est
        pas directement comparable. La saison en cours n'est pas terminée.
      </Hint>
    </>
  );
}
