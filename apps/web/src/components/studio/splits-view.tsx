"use client";

import {
  atDistances,
  compareEvents,
  compareLaps,
  eventKey,
  fastest,
  groupBy,
  halfGapCs,
  idealSwim,
  laps,
  type Race,
  rankingSeasonLabel,
  rankingSeasonOf,
  referenceSwim,
  type Swim,
  scaleSwim,
  standardDistances,
} from "@intothepool/studio";
import { useState } from "react";
import { Notice } from "@/components/ui";
import { formatIsoDate, formatTime } from "@/lib/format";
import { parseTimeInput } from "@/lib/studio/parse-time";
import { swimmerRanking } from "@/lib/studio/standing";
import { useRankings } from "@/lib/studio/use-rankings";
import { useStudio } from "./context";
import { type Column, DataTable } from "./data-table";
import { nextGrid } from "./events-view";
import { LapTable } from "./lap-table";
import {
  BlockTitle,
  Choice,
  Delta,
  eventText,
  Figures,
  Hint,
  Select,
  TimeField,
  useUrlState,
  ViewTitle,
} from "./parts";

const raceKey = (r: Race) => `${r.date}-${r.timeCs}`;
const portion = (l: { from: number; to: number }) => `${l.from}–${l.to} m`;

type Against = "premiers" | "premier" | "habitude" | "precedente";

export function SplitsView() {
  const { swimmer, races, grids } = useStudio();
  const url = useUrlState();
  const withSplits = races.filter((r) => r.splits.length > 0);
  const events = [...groupBy(withSplits, eventKey).values()].sort((a, b) =>
    compareEvents(a[0] as Race, b[0] as Race),
  );
  const asked = url.get("e");
  const list =
    events.find((l) => eventKey(l[0] as Race) === asked) ??
    // À l'ouverture : l'épreuve la mieux cotée qui a des passages
    [...events].sort(
      (a, b) => Math.max(...b.map((r) => r.points ?? 0)) - Math.max(...a.map((r) => r.points ?? 0)),
    )[0] ??
    [];
  const best = fastest(list);
  const race = list.find((r) => raceKey(r) === url.get("course")) ?? best;
  const season = race ? rankingSeasonOf(race.date) : 0;
  const query = race ? swimmerRanking(swimmer, race, season) : null;
  const read = useRankings(query ? [query] : [], "rows");
  if (!race || !best)
    return (
      <>
        <ViewTitle title="Passages" />
        <Notice>La FFN n'a publié de temps de passage pour aucune course de {swimmer.name}.</Notice>
      </>
    );

  const ranking = query ? read(query) : null;
  const rivals = (ranking?.data?.rows ?? [])
    .filter((r) => r.iuf !== swimmer.iuf && r.splits.length > 0)
    .map((r) => ({ distance: race.distance, timeCs: r.timeCs, splits: r.splits }));
  const age = query?.age ? `à ${query.age} ans` : "toutes catégories";
  const others = list.filter((r) => r !== race);
  const habit = referenceSwim(others);
  const before = fastest(others.filter((r) => r.date < race.date));
  const references: Array<{ value: Against; label: string; short: string; swim: Swim | null }> = [
    {
      value: "premiers",
      label: `Les 10 meilleurs Français ${age}`,
      short: "Les 10",
      swim: referenceSwim(rivals.slice(0, 10)),
    },
    {
      value: "premier",
      label: `Le meilleur temps ${age}`,
      short: "Meilleur",
      swim: rivals[0] ?? null,
    },
    { value: "habitude", label: "Vos autres courses", short: "D'habitude", swim: habit },
    {
      value: "precedente",
      label: "Votre meilleure course d'avant",
      short: "Avant",
      swim: before,
    },
  ];
  const usable = references.filter((r) => r.swim && compareLaps(race, r.swim).length > 0);
  const against = usable.find((r) => r.value === url.get("face")) ?? usable[0];
  // Face à bien plus rapide, tout est en rouge : seule la gestion de course se compare
  const far = !!against?.swim && race.timeCs > against.swim.timeCs * 1.08;
  const even = (url.get("allure") ?? (far ? "1" : "0")) === "1";
  const reference = against?.swim
    ? even
      ? scaleSwim(against.swim, race.timeCs)
      : against.swim
    : null;
  const compared = reference ? compareLaps(race, reference) : [];
  const worst = [...compared].sort((a, b) => b.deltaCs - a.deltaCs)[0];
  const strongest = [...compared].sort((a, b) => a.deltaCs - b.deltaCs)[0];
  const ideal = idealSwim(list);
  const half = halfGapCs(race);
  const rivalHalves = rivals
    .slice(0, 10)
    .map((r) => halfGapCs(even ? scaleSwim(r, race.timeCs) : r))
    .filter((h): h is number => h !== null);
  const rivalHalf = rivalHalves.length
    ? Math.round(rivalHalves.reduce((a, b) => a + b, 0) / rivalHalves.length)
    : null;

  return (
    <>
      <ViewTitle
        title="Passages"
        aside={
          <div className="flex flex-wrap gap-2">
            <Select
              label="Épreuve"
              value={eventKey(race)}
              onChange={(v) => url.set({ e: v, course: null })}
              options={events.map((l) => {
                const e = l[0] as Race;
                return {
                  value: eventKey(e),
                  label: eventText(e),
                  group: `Bassin de ${e.pool} m`,
                };
              })}
            />
            <Select
              label="Course étudiée"
              value={raceKey(race)}
              onChange={(v) => url.set({ course: v })}
              options={[...list]
                .sort((a, b) => b.date.localeCompare(a.date))
                .map((r) => ({
                  value: raceKey(r),
                  label: `${formatTime(r.timeCs)}, ${formatIsoDate(r.date)}${r === best ? " (record)" : ""}`,
                }))}
            />
          </div>
        }
      >
        {eventText(race)}, {formatTime(race.timeCs)} le {formatIsoDate(race.date)}
        {race.city ? ` à ${race.city}` : ""}.
      </ViewTitle>
      <Figures
        items={[
          {
            label: even ? "Où vous ralentissez le plus" : "Où vous perdez le plus",
            value: !worst ? "—" : worst.deltaCs > 0 ? portion(worst) : "Nulle part",
            detail: worst && worst.deltaCs > 0 ? <Delta cs={worst.deltaCs} /> : undefined,
          },
          {
            label:
              strongest && strongest.deltaCs > 0 ? "Où vous perdez le moins" : "Votre point fort",
            value: strongest ? portion(strongest) : "—",
            detail: strongest ? <Delta cs={strongest.deltaCs} /> : undefined,
          },
          {
            label: "Seconde moitié face à la première",
            value: half === null ? "—" : `${half > 0 ? "+" : "−"}${formatTime(Math.abs(half))}`,
            detail:
              half !== null && rivalHalf !== null
                ? `les 10 meilleurs : ${rivalHalf > 0 ? "+" : "−"}${formatTime(Math.abs(rivalHalf))}`
                : undefined,
          },
          {
            label: "Course idéale",
            value: ideal ? formatTime(ideal.timeCs) : "—",
            detail: ideal ? <Delta cs={ideal.timeCs - best.timeCs} /> : undefined,
          },
        ]}
      />
      <div className="flex flex-wrap items-center gap-2 px-4 pt-4">
        {usable.length > 0 ? (
          <>
            <span className="text-sm font-semibold">Face à</span>
            <Select
              label="Comparer à"
              value={against?.value ?? ""}
              onChange={(v) => url.set({ face: v })}
              options={usable.map((r) => ({ value: r.value, label: r.label }))}
            />
            <Choice
              label="Mode de comparaison"
              value={even ? "1" : "0"}
              onChange={(v) => url.set({ allure: v })}
              options={[
                { value: "0", label: "Temps réels" },
                { value: "1", label: "À temps égal" },
              ]}
            />
          </>
        ) : null}
        {ranking?.loading ? (
          <span className="text-xs text-text-muted">Lecture du classement…</span>
        ) : null}
      </div>
      <div className="items-start xl:grid xl:grid-cols-2 xl:divide-x xl:divide-line">
        <section>
          <BlockTitle aside="en rouge, du temps perdu">Portion par portion</BlockTitle>
          <LapTable swim={race} reference={reference} referenceLabel={against?.short ?? ""} />
          <Hint>
            {even
              ? "À temps égal : la course de référence est ramenée à votre temps final. L'écart montre comment vous répartissez l'effort, pas votre niveau."
              : against?.value === "premiers"
                ? `Référence : le temps médian de chaque portion chez les 10 meilleurs de la saison ${rankingSeasonLabel(season)}.`
                : "Essayez « À temps égal » pour comparer la gestion de course plutôt que le niveau."}
          </Hint>
        </section>
        <section>
          <BlockTitle aside="vos meilleures portions bout à bout">Course idéale</BlockTitle>
          {ideal ? (
            <IdealTable ideal={ideal} best={best} />
          ) : (
            <Hint>Il faut au moins deux courses avec tous leurs passages.</Hint>
          )}
        </section>
      </div>
      <TargetSplits
        key={eventKey(race)}
        best={best}
        goalCs={nextGrid(grids, eventKey(race), best.timeCs)?.timeCs ?? null}
        models={[
          {
            value: "eux",
            label: "Comme les 10 meilleurs",
            swim: references[0]?.swim ?? null,
          },
          { value: "moi", label: "Comme votre record", swim: best },
        ]}
      />
      <BlockTitle>Toutes vos courses, portion par portion</BlockTitle>
      <SplitsTable
        list={list}
        selected={raceKey(race)}
        onOpen={(r) => url.set({ course: raceKey(r) })}
      />
      <Hint>
        En gras, votre meilleur temps sur la portion. Seules les courses dont la FFN publie les
        passages apparaissent : {list.length} sur{" "}
        {races.filter((r) => eventKey(r) === eventKey(race)).length}.
      </Hint>
    </>
  );
}

/** « Quels passages pour faire ce temps ? » : un temps visé, réparti comme une course modèle */
function TargetSplits({
  best,
  goalCs,
  models,
}: {
  best: Race;
  /** Prochaine grille de qualification, proposée d'emblée si elle est proche */
  goalCs: number | null;
  models: Array<{ value: string; label: string; swim: Swim | null }>;
}) {
  const [text, setText] = useState("");
  const usable = models.filter((m) => m.swim !== null);
  const [choice, setChoice] = useState(models[0]?.value ?? "");
  const model = usable.find((m) => m.value === choice) ?? usable[0];
  // Une grille à plus de 5 % ne donne pas des passages utiles pour la prochaine course
  const near = goalCs !== null && goalCs > best.timeCs * 0.95;
  const suggestion = near ? goalCs : Math.round(best.timeCs * 0.99);
  const target = text ? parseTimeInput(text) : suggestion;
  if (!model?.swim) return null;
  return (
    <section className="border-t border-line">
      <BlockTitle
        aside={text ? undefined : near ? "prochaine grille de qualification" : "1 % plus vite"}
      >
        Quels passages viser ?
      </BlockTitle>
      <div className="flex flex-wrap items-center gap-2 px-4 pb-2">
        <TimeField
          value={text}
          onChange={setText}
          placeholder={formatTime(suggestion)}
          label="Temps visé"
        />
        <Choice
          label="Répartition de l'effort"
          value={model.value}
          onChange={setChoice}
          options={usable.map((m) => ({ value: m.value, label: m.label }))}
        />
      </div>
      {target === null ? (
        <Hint>Écrivez un temps comme 58.42 ou 2:05.31.</Hint>
      ) : (
        <div className="max-w-xl">
          <TargetTable target={scaleSwim(model.swim, target)} best={best} />
        </div>
      )}
    </section>
  );
}

function TargetTable({ target, best }: { target: Swim; best: Race }) {
  const mine = compareLaps(target, best);
  return (
    <table className="w-full text-[0.8125rem] tabular-nums">
      <thead>
        <tr className="text-xs text-text-muted [&>th]:px-2 [&>th]:py-1.5 [&>th]:font-semibold">
          <th scope="col" className="!pl-4 text-left">
            Passage
          </th>
          <th scope="col" className="text-right">
            Chrono
          </th>
          <th scope="col" className="text-right">
            Portion
          </th>
          <th scope="col" className="!pr-4 text-right">
            Face au record
          </th>
        </tr>
      </thead>
      <tbody>
        {laps(target).map((l) => {
          const own = mine.find((m) => m.to === l.to && m.from === l.from);
          return (
            <tr key={l.to} className="border-t border-line [&>td]:px-2 [&>td]:py-2">
              <th scope="row" className="py-2 pl-4 text-left font-medium">
                {l.to} m
              </th>
              <td className="text-right font-semibold">{formatTime(l.cumulativeCs)}</td>
              <td className="text-right text-text-secondary">{formatTime(l.lapCs)}</td>
              <td className="!pr-4 text-right">
                <Delta cs={own?.deltaCs ?? null} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function IdealTable({ ideal, best }: { ideal: Swim & { from: Race[] }; best: Race }) {
  return (
    <table className="w-full text-[0.8125rem] tabular-nums">
      <thead>
        <tr className="text-xs text-text-muted [&>th]:px-2 [&>th]:py-1.5 [&>th]:font-semibold">
          <th scope="col" className="!pl-4 text-left">
            Portion
          </th>
          <th scope="col" className="text-right">
            Meilleur temps
          </th>
          <th scope="col" className="!pr-4 text-right">
            Nagé
          </th>
        </tr>
      </thead>
      <tbody>
        {laps(ideal).map((l, i) => {
          const from = ideal.from[i] as Race;
          return (
            <tr key={l.to} className="border-t border-line [&>td]:px-2 [&>td]:py-2">
              <th scope="row" className="py-2 pl-4 text-left font-medium whitespace-nowrap">
                {portion(l)}
              </th>
              <td className="text-right font-semibold">{formatTime(l.lapCs)}</td>
              <td className="!pr-4 text-right text-text-secondary">
                {formatIsoDate(from.date)}
                {from.timeCs === best.timeCs ? (
                  " (record)"
                ) : (
                  <span className="max-sm:hidden"> en {formatTime(from.timeCs)}</span>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
      <tfoot>
        <tr className="border-t border-line-strong font-semibold [&>td]:px-2 [&>td]:py-2">
          <th scope="row" className="py-2 pl-4 text-left">
            Total
          </th>
          <td className="text-right">{formatTime(ideal.timeCs)}</td>
          <td className="!pr-4 text-right">
            <Delta cs={ideal.timeCs - best.timeCs} /> sur le record
          </td>
        </tr>
      </tfoot>
    </table>
  );
}

interface Row {
  race: Race;
  /** Temps de chaque portion standard ; null si un passage manque */
  cut: number[] | null;
  half: number | null;
}

/** Une colonne par portion : les progrès se lisent de haut en bas */
function SplitsTable({
  list,
  selected,
  onOpen,
}: {
  list: Race[];
  selected: string;
  onOpen: (race: Race) => void;
}) {
  const { distance } = list[0] as Race;
  const marks = [...standardDistances(distance), distance];
  const rows: Row[] = list.map((race) => {
    const cut = atDistances(race, marks);
    return { race, cut: cut ? laps(cut).map((l) => l.lapCs) : null, half: halfGapCs(race) };
  });
  const bests = marks.map((_, i) => Math.min(...rows.flatMap((r) => r.cut?.[i] ?? [])));
  // Au-delà de huit portions (800, 1500), seul le choix des colonnes les montre toutes
  const columns: Column<Row>[] = [
    {
      id: "date",
      label: "Date",
      first: "desc",
      value: (r) => r.race.date,
      text: (r) => r.race.date,
      cell: (r) => formatIsoDate(r.race.date),
    },
    {
      id: "time",
      label: "Temps",
      value: (r) => r.race.timeCs,
      text: (r) => formatTime(r.race.timeCs),
      cell: (r) => <span className="font-semibold">{formatTime(r.race.timeCs)}</span>,
    },
    ...marks.map(
      (to, i): Column<Row> => ({
        id: `p${to}`,
        label: `${marks[i - 1] ?? 0}–${to}`,
        optional: i >= 8,
        value: (r) => r.cut?.[i] ?? null,
        text: (r) => formatTime(r.cut?.[i] ?? null),
        cell: (r) => {
          const value = r.cut?.[i];
          if (value === undefined) return <span className="text-text-disabled">—</span>;
          return value === bests[i] ? (
            <strong>{formatTime(value)}</strong>
          ) : (
            <span className="text-text-secondary">{formatTime(value)}</span>
          );
        },
      }),
    ),
    {
      id: "half",
      label: "2e − 1re moitié",
      hint: "Plus l'écart est petit, plus la course est régulière",
      value: (r) => r.half,
      text: (r) => (r.half === null ? null : (r.half / 100).toFixed(2)),
      cell: (r) =>
        r.half === null ? "—" : `${r.half > 0 ? "+" : "−"}${formatTime(Math.abs(r.half))}`,
    },
    {
      id: "city",
      label: "Lieu",
      align: "left",
      from: "lg",
      value: (r) => r.race.city,
      cell: (r) => <span className="text-text-secondary">{r.race.city ?? "—"}</span>,
    },
  ];
  return (
    <DataTable
      name="passages"
      caption="Temps de chaque portion, course par course"
      rows={rows}
      columns={columns}
      rowKey={(r) => raceKey(r.race)}
      onOpen={(r) => onOpen(r.race)}
      selected={selected}
      sort={{ id: "date", dir: "desc" }}
    />
  );
}
