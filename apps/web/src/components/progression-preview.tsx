"use client";

import { useEffect, useState } from "react";
import Link from "@/components/link";
import { Sparkline } from "@/components/sparkline";
import { cardClass, ITEM_TITLE, LockedCard, Skeleton } from "@/components/ui";
import { formatIsoDate, formatTime, raceLabel } from "@/lib/format";

interface PreviewEvent {
  distance: number;
  stroke: string;
  poolSize: "25" | "50";
  personalBest: { timeCs: number; date: string };
  yearImprovementCs: number | null;
  points: Array<{ date: string; timeCs: number; personalBest: boolean }>;
}

type Preview =
  | { state: "loading" | "anonymous" | "locked" | "empty" | "none" }
  | { state: "ok"; events: PreviewEvent[] };

/** Courbe d'exemple, grisée, montrée sans accès : elle donne une idée de ce qu'on obtient */
const SAMPLE = [
  7150, 7080, 7110, 6990, 6950, 6970, 6880, 6900, 6820, 6790, 6810, 6740, 6700, 6720, 6650,
].map((timeCs, i, all) => ({
  date: `2025-${String(1 + Math.floor((i * 22) / 30)).padStart(2, "0")}-${String(1 + ((i * 22) % 28)).padStart(2, "0")}`,
  timeCs,
  personalBest: timeCs <= Math.min(...all.slice(0, i + 1)),
}));

/**
 * Aperçu de la progression sur la fiche nageur (lu dans le navigateur : la fiche reste une page
 * publique en cache) : la courbe des temps de ses épreuves récentes. Sans accès, une courbe
 * d'exemple grisée et l'invitation à créer un compte.
 */
export function ProgressionPreview({ iuf }: { iuf: string }) {
  const [preview, setPreview] = useState<Preview>({ state: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/progression/${iuf}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((body: Preview) => setPreview(body))
      .catch(() => {
        if (!controller.signal.aborted) setPreview({ state: "none" });
      });
    return () => controller.abort();
  }, [iuf]);

  const href = `/nageur/${iuf}/progression`;
  // Squelette : la case d'invitation (cas le plus courant), invisible, donne la hauteur
  if (preview.state === "loading") {
    return (
      <Skeleton className="mx-3 rounded-md">
        <span className="invisible block">
          <Locked href={href} state="anonymous" />
        </span>
      </Skeleton>
    );
  }
  if (preview.state !== "ok") return <Locked href={href} state={preview.state} />;

  return (
    <div className="flex flex-col gap-1.5 px-3">
      {preview.events.map((e) => (
        <Link
          key={`${e.poolSize}-${e.stroke}-${e.distance}`}
          href={href}
          className={`gap-1 ${cardClass()}`}
        >
          <span className="flex items-baseline justify-between gap-3">
            <span className={ITEM_TITLE}>
              {raceLabel({ ...e, isRelay: false })}
              <span className="text-text-muted"> · {e.poolSize} m</span>
            </span>
            <span className="figure-s">{formatTime(e.personalBest.timeCs)}</span>
          </span>
          <Sparkline points={e.points} />
          <span className="text-xs text-text-muted">
            Record le {formatIsoDate(e.personalBest.date)}
            {e.yearImprovementCs !== null && e.yearImprovementCs > 0 && (
              <span className="font-bold text-better-text">
                {" "}
                · −{formatTime(e.yearImprovementCs)} sur 12 mois
              </span>
            )}
          </span>
        </Link>
      ))}
    </div>
  );
}

/** Sans accès : une courbe d'exemple grisée et l'invitation à créer un compte ou à s'abonner */
function Locked({ href, state }: { href: string; state: Exclude<Preview["state"], "ok"> }) {
  const anonymous = state === "anonymous";
  return (
    <LockedCard
      href={anonymous ? `/connexion?suite=${encodeURIComponent(href)}` : href}
      sample={
        <span className="flex flex-col gap-2">
          <span className="flex items-baseline justify-between gap-3">
            <span className={ITEM_TITLE}>100 Nage libre</span>
            <span className="figure-s">1:06.50</span>
          </span>
          <Sparkline points={SAMPLE} muted />
        </span>
      }
      text={
        anonymous
          ? "Records et courbes de chaque épreuve : créez un compte gratuit pour les voir."
          : state === "locked"
            ? "Records et courbes de chaque épreuve : offre premium."
            : "Ses records et la courbe de chaque épreuve, d'après l'historique FFN."
      }
      action={anonymous ? "Créer un compte" : "Voir"}
    />
  );
}
