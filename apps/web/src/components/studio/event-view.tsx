"use client";

import {
  compareEvents,
  eventKey,
  formatPercent,
  groupBy,
  knownPercent,
  level,
  nextRace,
  pace,
  parseEventKey,
  projectTime,
  type Race,
  rankingSeasonBounds,
  rankingSeasonLabel,
  rankingSeasonOf,
  reach,
  type SeasonRow,
  summarizeEvents,
  summarizeSeasons,
} from "@intothepool/studio";
import { useState } from "react";
import Link from "@/components/link";
import { Notice, QUIET_ACTION } from "@/components/ui";
import { formatIsoDate, formatTime } from "@/lib/format";
import { parseTimeInput } from "@/lib/studio/parse-time";
import { standingOf, swimmerRanking } from "@/lib/studio/standing";
import { type RankingKey, rankingKey } from "@/lib/studio/types";
import { type RankingState, useRankings } from "@/lib/studio/use-rankings";
import { useStudio } from "./context";
import { type Column, DataTable } from "./data-table";
import { nextGrid, StateBadge } from "./events-view";
import { LevelChart } from "./level-chart";
import { LevelsTable } from "./levels-table";
import { LocalRanks } from "./local-ranks";
import {
  BlockTitle,
  Choice,
  Delta,
  eventText,
  Figures,
  Hint,
  Select,
  signedPercent,
  TimeField,
  useUrlState,
  ViewTitle,
} from "./parts";
import { PathsPanel } from "./paths-panel";
import { Pending, Rank, TopPercent } from "./standing-cell";

const IDLE: RankingState = { data: null, loading: false, error: null };
const DAY = 86_400_000;

/** Position sur l'axe des âges : l'âge de la saison, plus l'avancement dans la saison */
function agePosition(date: string, birthYear: number): number {
  const season = rankingSeasonOf(date);
  const { start, end } = rankingSeasonBounds(season);
  const length = (Date.parse(end) - Date.parse(start)) / DAY;
  return season - birthYear + (Date.parse(date) - Date.parse(start)) / DAY / length;
}

interface Row extends SeasonRow {
  query: RankingKey | null;
  ranking: RankingState;
  standing: ReturnType<typeof standingOf>;
  entryCs: number | null;
}

export function EventView() {
  const { swimmer, races, grids, today } = useStudio();
  const url = useUrlState();
  const summaries = summarizeEvents(races, today);
  const requested = parseEventKey(url.get("e"));
  const summary =
    (requested && summaries.find((s) => s.key === eventKey(requested))) ??
    [...summaries].sort((a, b) => (b.best.points ?? 0) - (a.best.points ?? 0))[0];
  const percent = Number(url.get("top")) || 5;
  const [deep, setDeep] = useState(false);
  const list = summary ? races.filter((r) => eventKey(r) === summary.key) : [];
  const seasons = summarizeSeasons(list, swimmer.birthYear);
  const current = rankingSeasonOf(today);
  const first = seasons[0]?.season ?? current;
  const latest = seasons.at(-1)?.season ?? current;

  // Le classement de chaque saison depuis la première course, à l'âge du nageur cette année-là
  const queries = summary
    ? Array.from({ length: current - first + 1 }, (_, i) =>
        swimmerRanking(swimmer, summary, current - i),
      ).filter(
        // Après 24 ans, toutes catégories : seules les dernières saisons valent une lecture
        (q): q is RankingKey => q !== null && (q.age !== null || q.season >= latest - 1),
      )
    : [];
  const read = useRankings(queries, "times", swimmer.iuf);
  const rows: Row[] = seasons.map((s) => {
    const query = queries.find((q) => q.season === s.season) ?? null;
    const ranking = query ? read(query) : IDLE;
    return {
      ...s,
      query,
      ranking,
      standing: standingOf(ranking.data, s.best.timeCs),
      entryCs: ranking.data ? (level(ranking.data, percent)?.entryCs ?? null) : null,
    };
  });
  // Top au-delà des 100 premiers publiés : lecture complète, d'office pour un top étroit (une ou
  // deux saisons), à la demande sinon (une dizaine de secondes par saison)
  const shallow = queries.filter((q) => {
    const { data } = read(q);
    return q.age !== null && data !== null && knownPercent(data) < percent;
  });
  const readDeep = useRankings(deep || percent <= 5 ? shallow : [], "full");
  const reading = shallow.length > 0 && shallow.some((q) => readDeep(q).loading);
  const last = rows.at(-1);
  // Rang exact de la dernière saison, même au-delà des 100 premiers
  const beyond = last?.query?.age && last.standing?.rank === null ? last.query : null;
  const full = useRankings(beyond ? [beyond] : [], "full");
  if (!summary || !last) return <Notice>Aucune course à analyser.</Notice>;

  const { birthYear } = swimmer;
  // Sans classement par âge (moins de 12 ans, plus de 24), pas de top à suivre
  const byAge = queries.some((q) => q.age !== null);
  const band = queries
    .flatMap((q) => {
      const { data } = read(q);
      const l = data ? level(data, percent) : null;
      return l && q.age
        ? [{ x: q.age + 0.5, fastCs: l.firstCs, midCs: l.medianCs, slowCs: l.entryCs }]
        : [];
    })
    .sort((a, b) => a.x - b.x);
  const bests = new Set(rows.map((r) => r.best));
  const dot = (r: Race) => ({
    x: birthYear ? agePosition(r.date, birthYear) : Date.parse(r.date),
    timeCs: r.timeCs,
    label: [formatIsoDate(r.date), r.city].filter(Boolean).join(" · "),
  });
  // Avant 12 ans la FFN ne classe pas, et les grands écarts des débuts écraseraient la suite
  const ranked = rows.filter((r) => (r.age ?? 0) >= 12);
  const canZoom = birthYear !== null && ranked.length >= 3 && ranked.length < rows.length;
  const from = canZoom && url.get("periode") !== "tout" ? 12 : 0;
  const shown = rows.filter((r) => (r.age ?? 0) >= from);
  const ages = shown.map((r) => r.age ?? 0);
  const xTicks = birthYear
    ? Array.from({ length: Math.max(...ages) - Math.min(...ages) + 1 }, (_, i) => {
        const age = Math.min(...ages) + i;
        return { x: age + 0.5, label: `${age} ans` };
      })
    : shown.map((r) => ({ x: Date.parse(r.best.date), label: rankingSeasonLabel(r.season) }));
  const grid = nextGrid(grids, summary.key, summary.best.timeCs);

  return (
    <>
      <ViewTitle
        title={eventText(summary)}
        aside={
          <Select
            label="Changer d'épreuve"
            value={summary.key}
            onChange={(v) => url.set({ e: v })}
            options={[...groupBy(races, eventKey).values()]
              .map((l) => l[0] as Race)
              .sort(compareEvents)
              .map((e) => ({
                value: eventKey(e),
                label: eventText(e),
                group: `Bassin de ${e.pool} m`,
              }))}
          />
        }
      >
        {byAge
          ? "Votre progression face aux meilleurs Français de chaque âge."
          : "Vos meilleurs temps de chaque saison."}
      </ViewTitle>
      <Figures
        items={[
          {
            label: `Record, ${formatIsoDate(summary.best.date)}`,
            value: formatTime(summary.best.timeCs),
            detail: summary.best.points ? `${summary.best.points} points` : undefined,
          },
          {
            label: `À ${last.age ?? "—"} ans, saison ${rankingSeasonLabel(last.season)}`,
            value: <TopPercent state={last.ranking} standing={last.standing} />,
            detail:
              beyond && full(beyond).loading ? (
                "calcul du rang exact…"
              ) : (
                <Rank standing={last.standing} />
              ),
          },
          {
            label: "Évolution en un an",
            value: <Delta cs={summary.gainCs === null ? null : -summary.gainCs} />,
            detail: <StateBadge state={summary.state} />,
          },
          grid
            ? {
                label: `Prochaine grille : ${grid.label}`,
                value: formatTime(grid.timeCs),
                detail: `${formatTime(summary.best.timeCs - grid.timeCs)} à gagner`,
              }
            : {
                label: "Grilles de qualification",
                value: grids.some((g) => g.key === summary.key) ? "Franchies" : "—",
                detail: grids.some((g) => g.key === summary.key)
                  ? "toutes, à votre âge"
                  : "aucune à votre âge",
              },
        ]}
      />
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4 pb-2">
        <h2 className="text-[0.9375rem] font-bold">
          {byAge ? `Suivez-vous le top ${percent} % ?` : "D'année en année"}
        </h2>
        <div className="flex flex-wrap gap-2">
          {byAge ? (
            <Choice
              label="Niveau de référence"
              value={percent}
              onChange={(v) => url.set({ top: v === 5 ? null : String(v) })}
              options={[1, 5, 10, 25].map((p) => ({ value: p, label: `Top ${p} %` }))}
            />
          ) : null}
          {canZoom ? (
            <Choice
              label="Période"
              value={from ? "12" : "tout"}
              onChange={(v) => url.set({ periode: v === "tout" ? "tout" : null })}
              options={[
                { value: "12", label: "Dès 12 ans" },
                { value: "tout", label: "Tout" },
              ]}
            />
          ) : null}
        </div>
      </div>
      <LevelChart
        label={`Meilleurs temps de chaque saison en ${eventText(summary)}, détaillés dans le tableau qui suit`}
        lines={[
          {
            id: swimmer.iuf,
            name: swimmer.name,
            color: "var(--color-ink)",
            main: shown.map((r) => dot(r.best)),
            others: list
              .filter((r) => !bests.has(r))
              .map(dot)
              .filter((d) => d.x >= from),
          },
        ]}
        band={
          band.length > 0
            ? { name: `Top ${percent} % des Français du même âge (trait : médiane)`, points: band }
            : null
        }
        targets={grid ? [{ label: grid.label, timeCs: grid.timeCs }] : []}
        xTicks={xTicks}
      />
      {shallow.length > 0 ? (
        <div className="flex items-center gap-1 text-xs text-text-muted">
          {deep || percent <= 5 ? (
            <Hint>
              {reading
                ? `Lecture des classements complets (${shallow.length} à lire, une dizaine de secondes chacun)…`
                : "Certains classements complets sont indisponibles : la bande reste partielle."}
            </Hint>
          ) : (
            <button
              type="button"
              className={`${QUIET_ACTION} mx-1.5 mt-1`}
              onClick={() => setDeep(true)}
            >
              Compléter la bande : le top {percent} % dépasse les 100 premiers ({shallow.length}{" "}
              classements à lire)
            </button>
          )}
        </div>
      ) : null}
      <BlockTitle>Saison par saison</BlockTitle>
      <DataTable
        name="saisons"
        caption="Bilan par saison"
        rows={rows}
        columns={seasonColumns(percent).filter((c) => byAge || c.id !== "entry")}
        rowKey={(r) => String(r.season)}
        sort={{ id: "season", dir: "desc" }}
      />
      <div className="items-start xl:grid xl:grid-cols-2 xl:divide-x xl:divide-line">
        <div>
          <NextRaceBlock event={summary.key} />
          <Projection rows={rows} bestCs={summary.best.timeCs} percent={percent} />
          {last.query?.age ? (
            <PathsPanel
              key={rankingKey(last.query)}
              iuf={swimmer.iuf}
              query={last.query}
              timeCs={last.best.timeCs}
            />
          ) : null}
        </div>
        <div>
          <BlockTitle aside={`classement ${rankingSeasonLabel(last.season)}`}>
            Temps à réaliser
          </BlockTitle>
          {last.query ? (
            <LevelsTable
              query={last.query}
              state={last.ranking}
              timeCs={last.best.timeCs}
              standing={last.standing}
            />
          ) : (
            <Hint>La FFN ne classe pas cette épreuve à votre âge.</Hint>
          )}
          {last.query ? <LocalRanks query={last.query} timeCs={last.best.timeCs} /> : null}
          <Simulator row={last} grids={grids.filter((g) => g.key === summary.key)} />
        </div>
      </div>
      <Hint>
        Saison : celle des classements FFN, l'année civile depuis 2022.{" "}
        {rows.some((r) => r.query && r.query.age === null)
          ? "Après 24 ans, la FFN ne classe plus par âge : place toutes catégories. "
          : ""}
        <Link className="underline" href={`/studio/${swimmer.iuf}/passages?e=${summary.key}`}>
          Voir où se gagne le temps dans cette épreuve
        </Link>
      </Hint>
    </>
  );
}

const seasonColumns = (percent: number): Column<Row>[] => [
  {
    id: "season",
    label: "Saison",
    first: "desc",
    value: (r) => r.season,
    text: (r) => rankingSeasonLabel(r.season),
    cell: (r) => (
      <>
        {rankingSeasonLabel(r.season)}
        {r.age ? <span className="ml-1.5 text-xs text-text-muted">{r.age} ans</span> : null}
      </>
    ),
  },
  {
    id: "best",
    label: "Meilleur",
    value: (r) => r.best.timeCs,
    text: (r) => formatTime(r.best.timeCs),
    cell: (r) => (
      <span className="font-semibold" title={r.record ? "Record personnel battu" : undefined}>
        {formatTime(r.best.timeCs)}
      </span>
    ),
  },
  {
    id: "gain",
    label: "Évolution",
    hint: "Face à la saison nagée d'avant",
    value: (r) => (r.gainPercent === null ? null : -r.gainPercent),
    text: (r) => (r.gainPercent === null ? null : signedPercent(-r.gainPercent)),
    cell: (r) => (
      <>
        <Delta cs={r.gainCs === null ? null : -r.gainCs} />
        {r.gainPercent !== null ? (
          <span className="ml-1.5 text-xs text-text-muted max-sm:hidden">
            {signedPercent(-r.gainPercent)}
          </span>
        ) : null}
      </>
    ),
  },
  {
    id: "top",
    label: "Top %",
    value: (r) => r.standing?.topPercent ?? null,
    text: (r) => (r.standing ? formatPercent(r.standing.topPercent) : null),
    cell: (r) => <TopPercent state={r.ranking} standing={r.standing} />,
  },
  {
    id: "rank",
    label: "Rang",
    from: "sm",
    value: (r) => r.standing?.rank ?? null,
    text: (r) => (r.standing?.rank ? `${r.standing.rank} / ${r.standing.total}` : null),
    cell: (r) => <Rank standing={r.standing} />,
  },
  {
    id: "entry",
    label: `Face au top ${percent} %`,
    hint: "Votre meilleur temps face au temps d'entrée : en vert, vous y êtes",
    from: "sm",
    value: (r) => (r.entryCs === null ? null : r.best.timeCs - r.entryCs),
    text: (r) => (r.entryCs === null ? null : ((r.best.timeCs - r.entryCs) / 100).toFixed(2)),
    cell: (r) =>
      r.entryCs === null && r.ranking.loading ? (
        <Pending />
      ) : (
        <Delta cs={r.entryCs === null ? null : r.best.timeCs - r.entryCs} />
      ),
  },
  {
    id: "points",
    label: "Points",
    first: "desc",
    from: "lg",
    value: (r) => r.best.points,
  },
  {
    id: "median",
    label: "Temps médian",
    hint: "La moitié des courses de la saison sont plus rapides",
    from: "lg",
    value: (r) => r.medianCs,
    text: (r) => formatTime(r.medianCs),
    cell: (r) => <span className="text-text-secondary">{formatTime(r.medianCs)}</span>,
  },
  { id: "count", label: "Courses", first: "desc", from: "lg", value: (r) => r.count },
  {
    id: "where",
    label: "Réalisé",
    align: "left",
    from: "lg",
    value: (r) => r.best.date,
    cell: (r) => (
      <span className="text-text-secondary">
        {formatIsoDate(r.best.date)}
        {r.best.city ? ` · ${r.best.city}` : ""}
      </span>
    ),
  },
];

/** Où mène le rythme récent, et ce que demanderont les âges suivants */
/** « Que viser à ma prochaine course ? » */
function NextRaceBlock({ event }: { event: string }) {
  const { races, today } = useStudio();
  const next = nextRace(races, event, today);
  if (!next) return null;
  const chance = Math.round(next.beatPercent / 5) * 5;
  return (
    <section className="pb-2">
      <BlockTitle aside={`d'après ${next.races} courses sur deux ans`}>Prochaine course</BlockTitle>
      <Figures
        items={[
          {
            label: "Fourchette probable",
            value: `${formatTime(next.fastCs)} à ${formatTime(next.slowCs)}`,
          },
          {
            label: `Battre ${formatTime(next.referenceCs)}, le meilleur de l'année`,
            value: chance < 5 ? "rare" : `${chance} %`,
            detail: chance < 5 ? undefined : "de chances",
          },
        ]}
      />
      <Hint>
        Environ une course sur deux tombe dans cette fourchette.
        {next.allEvents
          ? " Peu de courses récentes dans cette épreuve : l'estimation s'appuie sur toutes les autres."
          : ""}
      </Hint>
    </section>
  );
}

function Projection({ rows, bestCs, percent }: { rows: Row[]; bestCs: number; percent: number }) {
  const { grids, swimmer, today } = useStudio();
  const current = rankingSeasonOf(today);
  const last = rows.at(-1) as Row;
  // Un record ancien ne se projette pas : le nageur ne progresse plus
  const stale =
    current -
      rankingSeasonOf(rows.reduce((a, r) => (r.best.timeCs < a.best.timeCs ? r : a)).best.date) >=
    3;
  const p = stale ? null : pace(rows);
  const key = eventKey(last.best);
  const { age } = last;
  // Les âges suivants dans le classement d'aujourd'hui : le niveau à atteindre en vieillissant
  const ahead = last.query
    ? [1, 2]
        .map((n) => ({ ...(last.query as RankingKey), age: (age ?? 99) + n }))
        .filter((q) => q.age <= 20)
    : [];
  const read = useRankings(ahead, "times");
  const targets = [
    ...grids
      .filter((g) => g.key === key && g.timeCs < bestCs)
      .sort((a, b) => b.timeCs - a.timeCs)
      // La prochaine grille, puis celles qui restent à portée
      .filter((g, i) => i === 0 || (p !== null && reach(bestCs, g.timeCs, p).fastYears !== null))
      .slice(0, 4)
      .map((g) => ({ label: g.label, timeCs: g.timeCs, loading: false })),
    ...ahead.map((q) => {
      const state = read(q);
      return {
        label: `Top ${percent} % à ${q.age} ans`,
        timeCs: state.data ? (level(state.data, percent)?.entryCs ?? null) : null,
        loading: state.loading,
      };
    }),
  ];
  const range = p ? projectTime(bestCs, p, 1) : null;
  return (
    <div>
      <BlockTitle aside="au rythme de vos dernières saisons">Projection</BlockTitle>
      {p && range ? (
        <p className="px-4 pb-3 text-sm text-text-secondary">
          Vous gagnez de {p.slowPercent.toFixed(1).replace(".", ",")} à{" "}
          {p.fastPercent.toFixed(1).replace(".", ",")} % par saison. La saison prochaine, votre
          record se situerait entre{" "}
          <strong className="text-ink tabular-nums">{formatTime(range[0])}</strong> et{" "}
          <strong className="text-ink tabular-nums">{formatTime(range[1])}</strong>.
        </p>
      ) : (
        <p className="px-4 pb-3 text-sm text-text-secondary">
          {stale
            ? "Votre record a plus de deux saisons : le rythme de l'époque ne dit rien de la prochaine."
            : "Il faut au moins trois saisons nagées dans cette épreuve pour estimer un rythme."}
        </p>
      )}
      {targets.length > 0 ? (
        <table className="w-full text-[0.8125rem] tabular-nums">
          <thead>
            <tr className="text-xs text-text-muted [&>th]:px-2 [&>th]:py-1.5 [&>th]:font-semibold">
              <th scope="col" className="!pl-4 text-left">
                Objectif
              </th>
              <th scope="col" className="text-right">
                Temps
              </th>
              <th scope="col" className="text-right">
                À gagner
              </th>
              <th scope="col" className="!pr-4 text-right">
                Saisons
              </th>
            </tr>
          </thead>
          <tbody>
            {targets.map((t) => {
              const r = t.timeCs === null ? null : reach(bestCs, t.timeCs, p);
              return (
                <tr key={t.label} className="border-t border-line [&>td]:px-2 [&>td]:py-2">
                  <th scope="row" className="py-2 pl-4 text-left font-medium">
                    {t.label}
                  </th>
                  <td className="text-right font-semibold">
                    {t.timeCs !== null ? formatTime(t.timeCs) : t.loading ? <Pending /> : "—"}
                  </td>
                  <td className="text-right">
                    {!r ? (
                      "—"
                    ) : r.missingCs === 0 ? (
                      <span className="font-semibold text-better-text">déjà fait</span>
                    ) : (
                      formatTime(r.missingCs)
                    )}
                  </td>
                  <td className="!pr-4 text-right text-text-secondary">{p ? yearsText(r) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : null}
      {targets.length === 0 ? (
        <Hint>Aucune grille ouverte à {swimmer.name} dans cette épreuve.</Hint>
      ) : (
        <Hint>
          Une estimation, pas une promesse : les gains ralentissent avec l'âge. « Hors de portée »
          veut dire plus de huit saisons au rythme actuel.
        </Hint>
      )}
    </div>
  );
}

function yearsText(r: ReturnType<typeof reach> | null): string {
  if (!r || r.missingCs === 0) return "—";
  if (r.fastYears === null) return "hors de portée";
  if (r.slowYears === null) return `${r.fastYears} ou plus`;
  return r.fastYears === r.slowYears ? String(r.fastYears) : `${r.fastYears} à ${r.slowYears}`;
}

/** « Et si je nageais… » : place et grilles pour un temps imaginé */
function Simulator({ row, grids }: { row: Row; grids: Array<{ label: string; timeCs: number }> }) {
  const [text, setText] = useState("");
  const timeCs = parseTimeInput(text);
  const place = timeCs === null ? null : standingOf(row.ranking.data, timeCs);
  const done = timeCs === null ? [] : grids.filter((g) => timeCs <= g.timeCs);
  return (
    <section className="border-t border-line">
      <BlockTitle>Et si vous nagiez…</BlockTitle>
      <div className="flex flex-wrap items-center gap-3 px-4 pb-2">
        <TimeField
          value={text}
          onChange={setText}
          placeholder={formatTime(Math.round(row.best.timeCs * 0.98))}
          label="Temps imaginé"
        />
        <p aria-live="polite" className="min-w-0 flex-1 text-sm text-text-secondary">
          {timeCs === null ? (
            text ? (
              "Écrivez un temps comme 58.42 ou 2:05.31."
            ) : (
              "Écrivez un temps pour voir la place et les grilles qu'il donnerait."
            )
          ) : (
            <>
              <strong className="text-ink">
                {place?.rank
                  ? `${place.rank}e sur ${place.total}, top ${formatPercent(place.topPercent)} %`
                  : place
                    ? `au-delà des ${Math.floor(place.topPercent)} premiers %`
                    : "Classement indisponible"}
              </strong>
              {grids.length > 0
                ? done.length > 0
                  ? ` · grilles : ${done.map((g) => g.label).join(", ")}`
                  : " · aucune grille"
                : ""}
            </>
          )}
        </p>
      </div>
    </section>
  );
}
