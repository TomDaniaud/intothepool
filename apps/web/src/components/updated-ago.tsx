"use client";

import { useEffect, useState } from "react";
import { agoLabel } from "@/lib/format";
import { useLiveTick } from "./auto-refresh";

/**
 * « mis à jour il y a 12 min », recalculé chaque minute dans le navigateur : la page peut venir
 * du cache (ISR), l'écart doit rester juste. Rien au rendu serveur, pour éviter un décalage
 * d'hydratation.
 */
export function UpdatedAgo({ at, prefix = "mis à jour" }: { at: string; prefix?: string }) {
  const tick = useLiveTick(true);
  const [label, setLabel] = useState<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: tick relance le calcul chaque minute
  useEffect(() => {
    setLabel(agoLabel(new Date(at), new Date()));
  }, [at, tick]);
  if (!label) return null;
  return (
    <time dateTime={at} title={new Date(at).toLocaleString("fr-FR")}>
      {prefix} {label}
    </time>
  );
}
