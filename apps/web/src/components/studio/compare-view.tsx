"use client";

import {
  type ComparisonRow,
  type Contender,
  compareSwimmers,
  eventKey,
  inScope,
  type Race,
  rankingSeasonOf,
  type Scope,
  summarizeSeasons,
  tally,
} from "@intothepool/studio";
import { useState } from "react";
import Link from "@/components/link";
import { buttonClass, Notice, QUIET_ACTION } from "@/components/ui";
import { formatIsoDate, formatTime } from "@/lib/format";
import type { StudioSwimmer } from "@/lib/studio/types";
import { retryHistories, useHistories } from "@/lib/studio/use-histories";
import { useStudio } from "./context";
import { type Column, DataTable } from "./data-table";
import { LapTable } from "./lap-table";
import { type ChartLine, LevelChart } from "./level-chart";
import {
  BlockTitle,
  Choice,
  Delta,
  EventName,
  eventText,
  Hint,
  Select,
  useUrlState,
  ViewTitle,
  WithPanel,
} from "./parts";
import { RivalPicker } from "./rival-picker";
import { SwimmerSearch } from "./shell";

/** Une couleur par place, jamais par rang : le nageur affiché garde l'encre du site */
const COLORS = ["var(--color-ink)", "#c98f12", "#1f9e89", "#a3368f"];
const MAX_RIVALS = COLORS.length - 1;

type Entrant = Contender & StudioSwimmer;

export function CompareView() {
  const { swimmer, races, followed, today } = useStudio();
  const url = useUrlState();
  const rivals = [...new Set((url.get("avec") ?? "").split(","))]
    .filter((iuf) => /^\d+$/.test(iuf) && iuf !== swimmer.iuf)
    .slice(0, MAX_RIVALS);
  const read = useHistories(rivals);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const setRivals = (list: string[]) => {
    setOpen(null);
    url.set({ avec: list.join(",") || null });
  };
  const add = (iuf: string) => {
    setAdding(false);
    if (iuf !== swimmer.iuf && !rivals.includes(iuf)) setRivals([...rivals, iuf]);
  };

  const entrants: Array<{ entrant: Entrant; color: string }> = [
    { entrant: { ...swimmer, races }, color: COLORS[0] as string },
    ...rivals.flatMap((iuf, i) => {
      const { data } = read(iuf);
      return data
        ? [{ entrant: { ...data.swimmer, races: data.races }, color: COLORS[i + 1] as string }]
        : [];
    }),
  ];
  const contenders = entrants.map((e) => e.entrant);
  // « Au même âge » : jusqu'à l'âge du plus jeune, que les autres ont tous eu
  const ages = contenders.flatMap((c) =>
    c.birthYear ? [rankingSeasonOf(today) - c.birthYear] : [],
  );
  const youngest = ages.length === contenders.length ? Math.min(...ages) : null;
  const kind = url.get("portee") ?? "carriere";
  const age = Number(url.get("age")) || youngest;
  const scope: Scope =
    kind === "annee"
      ? { kind: "year" }
      : kind === "age" && age
        ? { kind: "age", age }
        : { kind: "career" };
  const pool = url.get("bassin");
  const rows = compareSwimmers(contenders, scope, today)
    .filter((r) => !pool || String(r.pool) === pool)
    .filter((r) => r.bests.filter(Boolean).length > 1);
  const wins = tally(rows, contenders.length);
  const selected = rows.find((r) => r.key === open) ?? null;
  const suggestions = followed.filter((f) => f.iuf !== swimmer.iuf && !rivals.includes(f.iuf));

  return (
    <WithPanel
      open={selected !== null}
      title={selected ? eventText(selected) : ""}
      onClose={() => setOpen(null)}
      panel={
        selected ? (
          <EventDuel row={selected} entrants={entrants} scope={scope} today={today} />
        ) : null
      }
    >
      <ViewTitle title="Comparer">
        Jusqu'à {MAX_RIVALS + 1} nageurs, épreuve par épreuve. Touchez une ligne pour voir les
        courbes et les passages.
      </ViewTitle>
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] border-t border-line">
        <EntrantCard
          swimmer={swimmer}
          color={COLORS[0] as string}
          wins={contenders.length > 1 ? (wins[0] ?? 0) : null}
        />
        {rivals.map((iuf, i) => {
          const { data, error } = read(iuf);
          const index = contenders.findIndex((c) => c.iuf === iuf);
          return (
            <EntrantCard
              key={iuf}
              swimmer={data?.swimmer ?? null}
              color={COLORS[i + 1] as string}
              wins={index > 0 ? (wins[index] ?? 0) : null}
              error={error}
              onRemove={() => setRivals(rivals.filter((r) => r !== iuf))}
            />
          );
        })}
        {rivals.length < MAX_RIVALS ? (
          <li className="relative flex items-center border-b border-line px-2 py-2">
            <button
              type="button"
              aria-expanded={adding}
              onClick={() => setAdding(!adding)}
              className={QUIET_ACTION}
            >
              + Ajouter un nageur
            </button>
            {adding && rivals.length > 0 ? (
              <div className="absolute top-full right-2 left-2 z-30 min-w-72 rounded-md bg-surface p-2 shadow-[0_12px_40px_rgb(14_31_51/0.35)]">
                <SwimmerSearch autoFocus suggestions={suggestions} onPick={(s) => add(s.iuf)} />
              </div>
            ) : null}
          </li>
        ) : null}
      </ul>
      {rivals.length === 0 ? (
        <div className="max-w-lg px-4 py-5">
          <h2 className="pb-2 text-[0.9375rem] font-bold">Avec qui comparer {swimmer.name} ?</h2>
          <SwimmerSearch autoFocus={adding} suggestions={suggestions} onPick={(s) => add(s.iuf)} />
          <RivalPicker iuf={swimmer.iuf} max={MAX_RIVALS} onPick={setRivals} />
        </div>
      ) : contenders.length < 2 ? (
        <Hint>
          {rivals.some((iuf) => !read(iuf).error)
            ? "Lecture de l'historique…"
            : "Aucun historique à comparer."}{" "}
          {rivals.some((iuf) => read(iuf).error) ? (
            <button type="button" className="font-semibold underline" onClick={retryHistories}>
              Réessayer
            </button>
          ) : null}
        </Hint>
      ) : (
        <>
          <DataTable
            name="comparer"
            caption="Meilleurs temps de chaque nageur, épreuve par épreuve"
            rows={rows}
            columns={compareColumns(entrants)}
            rowKey={(r) => r.key}
            onOpen={(r) => setOpen(r.key)}
            selected={open}
            empty="Aucune épreuve nagée par deux de ces nageurs."
            toolbar={
              <div className="flex flex-wrap gap-2">
                <Choice
                  label="Courses comparées"
                  value={
                    scope.kind === "year" ? "annee" : scope.kind === "age" ? "age" : "carriere"
                  }
                  onChange={(v) => url.set({ portee: v === "carriere" ? null : v })}
                  options={[
                    { value: "carriere", label: "Records" },
                    { value: "annee", label: "12 mois" },
                    ...(youngest ? [{ value: "age", label: "Au même âge" }] : []),
                  ]}
                />
                {scope.kind === "age" && youngest ? (
                  <Select
                    label="Âge comparé"
                    value={String(scope.age)}
                    onChange={(v) => url.set({ age: v })}
                    options={Array.from({ length: Math.max(1, youngest - 8) }, (_, i) => ({
                      value: String(youngest - i),
                      label: `jusqu'à ${youngest - i} ans`,
                    }))}
                  />
                ) : null}
                <Choice
                  label="Bassin"
                  value={pool ?? "tous"}
                  onChange={(v) => url.set({ bassin: v === "tous" ? null : v })}
                  options={[
                    { value: "tous", label: "Tous" },
                    { value: "25", label: "25 m" },
                    { value: "50", label: "50 m" },
                  ]}
                />
              </div>
            }
          />
          <Hint>
            En gras, le plus rapide. L'écart se lit depuis {swimmer.name} : en vert, en avance.
            {scope.kind === "age"
              ? " « Au même âge » garde les courses nagées jusqu'à la fin de la saison de cet âge."
              : ""}
          </Hint>
        </>
      )}
    </WithPanel>
  );
}

const Dot = ({ color }: { color: string }) => (
  <span
    aria-hidden="true"
    className="inline-block size-2.5 shrink-0 rounded-full"
    style={{ background: color }}
  />
);

function EntrantCard({
  swimmer,
  color,
  wins,
  error,
  onRemove,
}: {
  swimmer: StudioSwimmer | null;
  color: string;
  /** Épreuves où il est devant ; null tant qu'il n'y a rien à comparer */
  wins: number | null;
  error?: string | null;
  onRemove?: () => void;
}) {
  return (
    <li className="flex items-start gap-2.5 border-r border-b border-line py-3 pr-2 pl-4">
      <span className="pt-1.5 leading-none">
        <Dot color={color} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{swimmer?.name ?? (error ? "Indisponible" : "…")}</p>
        <p className="truncate text-xs text-text-muted">
          {error ?? [swimmer?.birthYear, swimmer?.clubName].filter(Boolean).join(" · ")}
        </p>
        {wins !== null ? (
          <p className="text-xs font-semibold text-text-secondary">
            devant sur {wins} épreuve{wins > 1 ? "s" : ""}
          </p>
        ) : null}
      </div>
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Retirer ${swimmer?.name ?? "ce nageur"}`}
          className="-mt-1 grid size-9 place-items-center rounded-md text-lg text-text-muted hover:bg-tile-soft"
        >
          ×
        </button>
      ) : null}
    </li>
  );
}

function compareColumns(
  entrants: Array<{ entrant: Entrant; color: string }>,
): Column<ComparisonRow>[] {
  const duel = entrants.length === 2;
  const gap = (row: ComparisonRow, i: number) => {
    const mine = row.bests[0];
    const other = row.bests[i];
    return mine && other ? mine.timeCs - other.timeCs : null;
  };
  return [
    {
      id: "event",
      label: "Épreuve",
      value: (r) => `${r.pool}-${r.stroke}-${String(r.distance).padStart(4, "0")}`,
      text: eventText,
      cell: (r) => <EventName event={r} />,
    },
    ...entrants.map(
      ({ entrant }, i): Column<ComparisonRow> => ({
        id: `n${i}`,
        // Le prénom suffit sous la légende ; l'export garde le nom entier
        label: entrant.name.split(" ")[0] ?? entrant.name,
        hint: entrant.name,
        value: (r) => r.bests[i]?.timeCs ?? null,
        text: (r) => formatTime(r.bests[i]?.timeCs ?? null),
        cell: (r) => {
          const best = r.bests[i];
          if (!best) return <span className="text-text-disabled">—</span>;
          return (
            <span title={[formatIsoDate(best.date), best.city].filter(Boolean).join(" · ")}>
              {r.leader === i ? (
                <strong>{formatTime(best.timeCs)}</strong>
              ) : (
                <span className="text-text-secondary">{formatTime(best.timeCs)}</span>
              )}
              {!duel && i > 0 ? (
                <span className="block text-xs">
                  <Delta cs={gap(r, i)} />
                </span>
              ) : null}
            </span>
          );
        },
      }),
    ),
    ...(duel
      ? [
          {
            id: "gap",
            label: "Écart",
            value: (r: ComparisonRow) => gap(r, 1),
            text: (r: ComparisonRow) => {
              const cs = gap(r, 1);
              return cs === null ? null : (cs / 100).toFixed(2);
            },
            cell: (r: ComparisonRow) => <Delta cs={gap(r, 1)} />,
          },
          {
            id: "percent",
            label: "En %",
            hint: "Écart ramené au temps : se compare d'une distance à l'autre",
            from: "sm" as const,
            value: (r: ComparisonRow) => {
              const cs = gap(r, 1);
              return cs === null ? null : (cs / (r.bests[1] as Race).timeCs) * 100;
            },
            cell: (r: ComparisonRow) => {
              const cs = gap(r, 1);
              if (cs === null) return "—";
              const percent = (Math.abs(cs) / (r.bests[1] as Race).timeCs) * 100;
              return (
                <span className="text-text-secondary">
                  {cs > 0 ? "+" : cs < 0 ? "−" : ""}
                  {percent.toLocaleString("fr-FR", {
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 1,
                  })}{" "}
                  %
                </span>
              );
            },
          },
        ]
      : []),
  ];
}

/** Une épreuve face à face : meilleurs temps par âge, puis passages des deux plus rapides courses */
function EventDuel({
  row,
  entrants,
  scope,
  today,
}: {
  row: ComparisonRow;
  entrants: Array<{ entrant: Entrant; color: string }>;
  scope: Scope;
  today: string;
}) {
  const byAge = entrants.every((e) => e.entrant.birthYear !== null);
  const lateEnough = entrants.every(({ entrant }) => {
    const list = entrant.races.filter((r) => eventKey(r) === row.key);
    const ages = new Set(
      list.map((r) => rankingSeasonOf(r.date) - (entrant.birthYear ?? 0)).filter((a) => a >= 12),
    );
    return list.length === 0 || ages.size >= 3;
  });
  const lines: ChartLine[] = entrants.flatMap(({ entrant, color }) => {
    const list = entrant.races.filter((r) => eventKey(r) === row.key);
    const seasons = summarizeSeasons(list, entrant.birthYear);
    // Les grands écarts des débuts écraseraient la suite : dès 12 ans quand il reste de quoi lire
    const later = seasons.filter((s) => (s.age ?? 0) >= 12);
    const main = (byAge && lateEnough ? later : seasons).map((s) => ({
      x: byAge ? (s.age ?? 0) : s.season,
      timeCs: s.best.timeCs,
      label: `${s.age ? `${s.age} ans, ` : ""}${formatIsoDate(s.best.date)}`,
    }));
    return main.length ? [{ id: entrant.iuf, name: entrant.name, color, main }] : [];
  });
  const xs = [...new Set(lines.flatMap((l) => l.main.map((d) => d.x)))].sort((a, b) => a - b);
  const first = xs[0] ?? 0;
  const span = (xs.at(-1) ?? 0) - first;
  const step = span > 8 ? 2 : 1;
  const xTicks = Array.from({ length: Math.floor(span / step) + 1 }, (_, i) => ({
    x: first + i * step,
    label: byAge ? `${first + i * step} ans` : String(first + i * step),
  }));
  const mine = row.bests[0];
  const others = entrants.slice(1).flatMap(({ entrant }, i) => {
    const best = row.bests[i + 1];
    return best ? [{ entrant, best }] : [];
  });
  const [me] = entrants;
  const counts = entrants.map(
    ({ entrant }) => inScope(entrant, scope, today).filter((r) => eventKey(r) === row.key).length,
  );
  return (
    <div className="pb-6">
      <BlockTitle aside="meilleur temps par saison">
        {byAge ? "Au même âge" : "Saison après saison"}
      </BlockTitle>
      <LevelChart
        lines={lines}
        xTicks={xTicks}
        height={260}
        label={`Meilleurs temps de chaque saison en ${eventText(row)}`}
      />
      <BlockTitle>Courses comparées</BlockTitle>
      <ul className="text-[0.8125rem] tabular-nums">
        {entrants.map(({ entrant, color }, i) => {
          const best = row.bests[i];
          return (
            <li
              key={entrant.iuf}
              className="flex items-center gap-2.5 border-t border-line px-4 py-2"
            >
              <Dot color={color} />
              <span className="min-w-0 flex-1 truncate">
                {entrant.name}
                <span className="block text-xs text-text-muted">
                  {best
                    ? `${formatIsoDate(best.date)}${best.city ? ` · ${best.city}` : ""} · ${counts[i]} course${(counts[i] ?? 0) > 1 ? "s" : ""}`
                    : "pas nagée"}
                </span>
              </span>
              <strong>{best ? formatTime(best.timeCs) : "—"}</strong>
            </li>
          );
        })}
      </ul>
      {mine?.splits.length
        ? others
            .filter((o) => o.best.splits.length > 0)
            .map((o) => (
              <section key={o.entrant.iuf}>
                <BlockTitle>Face à {o.entrant.name}</BlockTitle>
                <LapTable
                  swim={mine}
                  reference={o.best}
                  referenceLabel={o.entrant.name.split(" ")[0] ?? ""}
                />
              </section>
            ))
        : null}
      {others.some((o) => o.best.splits.length > 0) && mine?.splits.length ? null : (
        <Notice>La FFN n'a pas publié les passages de ces courses.</Notice>
      )}
      {me ? (
        <div className="px-4 pt-5">
          <Link
            className={`${buttonClass("secondary")} w-full`}
            href={`/studio/${me.entrant.iuf}/epreuve?e=${row.key}`}
          >
            Analyser l'épreuve
          </Link>
        </div>
      ) : null}
    </div>
  );
}
