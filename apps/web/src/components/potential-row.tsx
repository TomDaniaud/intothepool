"use client";

import { roundsForQualification } from "@intothepool/ffn/pure";
import { useMemo } from "react";
import {
  findMine,
  RaceCard,
  type RoundData,
  type SwimmerRef,
  toEvent,
  useRoundResults,
} from "@/components/race-card";
import { TimelineRow } from "@/components/timeline-row";
import { levelStyle } from "@/components/ui";
import { accord, categoryLabel } from "@/lib/format";
import { allRoundResults } from "@/lib/live-results";

const STAGE_LABEL: Record<string, string> = {
  final: "Finale",
  semi_final: "Demi-finale",
  quarter_final: "Quarts de finale",
};

/**
 * Tour potentiel (finale, demi-finale…) affiché dès le départ dans la frise. Tant que le tour
 * précédent n'a pas de résultats, c'est un squelette ; ensuite il devient le tour réellement
 * nagé (finale A ou B selon la qualification) ou passe en grisé si le nageur n'est pas qualifié.
 */
export function PotentialRow({
  source,
  sourceLabel,
  skeleton,
  candidates,
  race,
  swimmer,
  age,
  level,
  lineTop,
  lineBottom,
}: {
  /** Tour qui qualifie (séries, demi-finale) */
  source: RoundData;
  /** « séries de 10:20 » : le lien discret entre les deux lignes */
  sourceLabel: string;
  skeleton: RoundData;
  candidates: RoundData[];
  /** « 200 Dos » */
  race: string;
  swimmer: SwimmerRef;
  age: number | null;
  level: string;
  lineTop: string;
  lineBottom: string;
}) {
  const { results } = useRoundResults(source);
  const mine = useMemo(() => findMine(results, swimmer), [results, swimmer]);
  const style = levelStyle(level);
  const kind = skeleton.roundInfo?.kind ?? "final";
  const time = skeleton.time ?? "–";
  const qualified = accord(source.gender, "qualifié", "qualifiée");

  const resolved = useMemo(() => {
    const code = mine?.result.qualification ?? null;
    if (!code) return null;
    const targets = roundsForQualification(
      toEvent(source),
      candidates.map(toEvent),
      code,
      age,
    ).filter((t) => t.roundInfo?.kind === kind);
    return targets[0]?.data ?? null;
  }, [mine, source, candidates, age, kind]);

  // Qualifié : la ligne devient le tour réellement nagé, au même format qu'un engagement
  if (resolved) {
    const started = resolved.startsAt !== null && Date.parse(resolved.startsAt) <= Date.now();
    return (
      <TimelineRow
        time={resolved.time ?? time}
        dot={started ? "done" : "next"}
        level={style}
        lineTop={lineTop}
        lineBottom={lineBottom}
        title={[race, resolved.round].filter(Boolean).join(" · ")}
        detail={[categoryLabel(resolved.category), `${qualified} aux ${sourceLabel}`]
          .filter(Boolean)
          .join(" · ")}
        // Une finale se compare au temps du tour qui l'a qualifiée, pas à l'engagement
        body={
          <RaceCard
            root={resolved}
            swimmer={swimmer}
            level={level}
            reference={{
              timeCs: mine?.result.status === "OK" ? mine.result.timeCs : null,
              label: referenceLabel(source),
            }}
          />
        }
      />
    );
  }

  const stage = STAGE_LABEL[kind] ?? skeleton.round ?? "Tour suivant";
  // Résultats publiés sans qualification pour ce tour : grisé
  // (un nageur qualifié pour une autre étape, ex. la demi-finale, reste en attente)
  const otherStage = Boolean(mine?.result.qualification);
  const out = source.swum && allRoundResults(results).length > 0 && !otherStage;
  return (
    <TimelineRow
      time={time}
      dot={out ? "out" : "potential"}
      level={style}
      lineTop={lineTop}
      lineBottom={lineBottom}
      title={`${race} · ${stage}`}
      detail={
        out
          ? `Non ${qualified} aux ${sourceLabel}`
          : otherStage
            ? `${qualified[0]?.toUpperCase()}${qualified.slice(1)} pour le tour précédent`
            : source.swum
              ? `Selon les résultats des ${sourceLabel}`
              : `Si ${qualified} aux ${sourceLabel}`
      }
    />
  );
}

/** « sur les séries », « sur la demi-finale »… : le tour dont le temps sert de référence */
function referenceLabel(source: RoundData): string {
  const kind = source.roundInfo?.kind;
  if (kind === "heats" || kind === "slow_heats") return "sur les séries";
  if (kind === "semi_final") return "sur la demi-finale";
  if (kind === "quarter_final") return "sur le quart de finale";
  if (kind === "swim_off") return "sur le barrage";
  return "sur le tour précédent";
}
