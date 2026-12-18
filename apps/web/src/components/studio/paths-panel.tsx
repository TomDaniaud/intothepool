"use client";

import { rankingSeasonLabel } from "@intothepool/studio";
import { useState } from "react";
import { QUIET_ACTION } from "@/components/ui";
import { formatTime } from "@/lib/format";
import type { PathsData, RankingKey } from "@/lib/studio/types";
import { BlockTitle, Choice, Delta, Hint, signedPercent } from "./parts";

const MAX_AGE = 24;

/** « Que sont devenus ceux qui nageaient comme vous à votre âge ? » : lu à la demande */
export function PathsPanel({
  iuf,
  query,
  timeCs,
}: {
  iuf: string;
  query: RankingKey;
  timeCs: number;
}) {
  const age = query.age as number;
  const options = [1, 2, 3, 4].filter((n) => age + n <= MAX_AGE);
  const [years, setYears] = useState(Math.min(2, options.at(-1) ?? 0));
  const [results, setResults] = useState<Record<number, PathsData | "loading" | { error: string }>>(
    {},
  );
  if (options.length === 0) return null;
  const result = results[years];

  async function load(n: number) {
    setYears(n);
    const known = results[n];
    if (known && (known === "loading" || "cohort" in known)) return;
    const save = (value: PathsData | "loading" | { error: string }) =>
      setResults((r) => ({ ...r, [n]: value }));
    save("loading");
    try {
      const params = new URLSearchParams({
        iuf,
        season: String(query.season),
        pool: String(query.pool),
        gender: query.gender,
        distance: String(query.distance),
        stroke: query.stroke,
        age: String(age),
        time: String(timeCs),
        years: String(n),
      });
      const res = await fetch(`/api/studio/paths?${params}`);
      const body = await res.json();
      save(res.ok ? (body as PathsData) : { error: body.error ?? "Lecture impossible" });
    } catch {
      save({ error: "Lecture impossible, vérifiez la connexion" });
    }
  }

  const female = query.gender === "F";
  return (
    <section className="border-t border-line">
      <BlockTitle>
        Que sont {female ? "devenues celles" : "devenus ceux"} qui nageaient comme vous à {age} ans
        ?
      </BlockTitle>
      <div className="flex flex-wrap items-center gap-2 px-4 pb-2">
        <Choice
          label="Saisons écoulées"
          value={years}
          onChange={(n) => (Object.keys(results).length ? void load(n) : setYears(n))}
          options={options.map((n) => ({ value: n, label: `${n} an${n > 1 ? "s" : ""} après` }))}
        />
        {!result ? (
          <button type="button" className={QUIET_ACTION} onClick={() => void load(years)}>
            Chercher
          </button>
        ) : null}
      </div>
      <div aria-live="polite">
        {!result ? (
          <Hint>
            Retrouve les quarante Français les plus proches de votre temps au même âge, puis leur
            classement plus tard. Une vingtaine de secondes la première fois.
          </Hint>
        ) : result === "loading" ? (
          <Hint>Lecture de deux classements complets…</Hint>
        ) : "error" in result ? (
          <Hint>
            {result.error}.{" "}
            <button
              type="button"
              className="font-semibold underline"
              onClick={() => void load(years)}
            >
              Réessayer
            </button>
          </Hint>
        ) : (
          <Outcome data={result} age={age} years={years} timeCs={timeCs} female={female} />
        )}
      </div>
    </section>
  );
}

function Outcome({
  data: { cohort, from },
  age,
  years,
  timeCs,
  female,
}: {
  data: PathsData;
  age: number;
  years: number;
  timeCs: number;
  female: boolean;
}) {
  if (!cohort)
    return <Hint>Personne ne nageait un temps proche du vôtre à cet âge, cette saison-là.</Hint>;
  const { times, gains } = cohort;
  const lines = times &&
    gains && [
      { label: "Le quart qui nage le plus vite", timeCs: times.fast },
      { label: "Au milieu du groupe", timeCs: times.middle },
      { label: "Le quart le plus lent", timeCs: times.slow },
    ];
  return (
    <>
      <p className="px-4 pb-3 text-sm text-text-secondary">
        En {rankingSeasonLabel(from)}, {cohort.count} {female ? "nageuses" : "nageurs"} de {age} ans
        valaient entre {formatTime(cohort.fromCs)} et {formatTime(cohort.toCs)}. À {age + years}{" "}
        ans,{" "}
        <strong className="text-ink">
          {cohort.still} sont encore {female ? "classées" : "classés"} dans cette épreuve (
          {Math.round((cohort.still / cohort.count) * 100)} %)
        </strong>
        {cohort.improvedPercent !== null && gains ? (
          <>
            {" "}
            et {Math.round(cohort.improvedPercent)} % {female ? "d'entre elles" : "d'entre eux"} ont
            progressé, avec un écart médian de{" "}
            <Delta cs={-gains.middle}>
              <strong>{signedPercent(-gains.middle)}</strong>
            </Delta>
          </>
        ) : null}
        .
      </p>
      {lines ? (
        <table className="w-full text-[0.8125rem] tabular-nums">
          <thead>
            <tr className="text-xs text-text-muted [&>th]:px-2 [&>th]:py-1.5 [&>th]:font-semibold">
              <th scope="col" className="!pl-4 text-left">
                À {age + years} ans
              </th>
              <th scope="col" className="text-right">
                Temps
              </th>
              <th scope="col" className="!pr-4 text-right">
                Face à vous aujourd'hui
              </th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.label} className="border-t border-line [&>td]:px-2 [&>td]:py-2">
                <th scope="row" className="py-2 pl-4 text-left font-medium">
                  {l.label}
                </th>
                <td className="text-right font-semibold">{formatTime(l.timeCs)}</td>
                <td className="!pr-4 text-right">
                  <Delta cs={l.timeCs - timeCs} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <Hint>Trop peu de nageurs encore classés pour en tirer des temps.</Hint>
      )}
    </>
  );
}
