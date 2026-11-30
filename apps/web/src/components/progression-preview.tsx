"use client";

import type { PersonalRecord } from "@intothepool/core/moments";
import Link from "next/link";
import { useEffect, useState } from "react";
import { formatIsoDate, formatTime, raceLabel } from "@/lib/format";

type Preview =
  | { state: "loading" | "anonymous" | "locked" | "empty" | "none" }
  | { state: "ok"; records: PersonalRecord[] };

/**
 * Aperçu de la progression sur la fiche nageur (lu dans le navigateur : la fiche reste une page
 * publique en cache) : ses records personnels les plus récents, avec la date et le lieu.
 */
export function ProgressionPreview({ iuf }: { iuf: string }) {
  const [preview, setPreview] = useState<Preview>({ state: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/progression/${iuf}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((body: Preview) => setPreview(body))
      .catch(() => setPreview({ state: "none" }));
    return () => controller.abort();
  }, [iuf]);

  const href = `/nageur/${iuf}/progression`;
  if (preview.state === "loading") {
    return <div className="mx-4 h-24 animate-pulse bg-tile" aria-hidden="true" />;
  }
  if (preview.state !== "ok") {
    const text =
      preview.state === "anonymous"
        ? "Records personnels par bassin et évolution des temps, avec un compte."
        : preview.state === "locked"
          ? "Records personnels et évolution des temps : offre premium."
          : "Records personnels par bassin et évolution des temps, d'après l'historique FFN.";
    return (
      <Link
        href={preview.state === "anonymous" ? `/connexion?suite=${href}` : href}
        className="mx-4 flex items-center justify-between gap-3 bg-tile px-4 py-3.5"
      >
        <span className="text-[15px] text-text-secondary">{text}</span>
        <span className="shrink-0 text-sm font-extrabold">
          {preview.state === "anonymous" ? "Se connecter" : "Ouvrir"}
        </span>
      </Link>
    );
  }
  return (
    <div className="flex flex-col gap-1">
      <p className="px-4 pb-1.5 text-[13px] text-text-muted">Derniers records personnels</p>
      <ul className="grid grid-cols-2 gap-0.5">
        {preview.records.map((r) => (
          <li
            key={`${r.poolSize}-${r.stroke}-${r.distance}`}
            className="flex min-w-0 flex-col gap-1 bg-tile px-3 pt-3 pb-3.5 odd:pl-4"
          >
            <span className="eyebrow truncate">Bassin de {r.poolSize} m</span>
            <span className="display-xs truncate uppercase">
              {raceLabel({ ...r, isRelay: false })}
            </span>
            <span className="display-m">{formatTime(r.timeCs)}</span>
            <span className="truncate text-xs text-text-muted">
              {[r.place, formatIsoDate(r.date)].filter(Boolean).join(" · ")}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
