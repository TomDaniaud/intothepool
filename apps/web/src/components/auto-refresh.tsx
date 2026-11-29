"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * Compteur qui avance toutes les `ms` tant que `active` est vrai et que la page est visible :
 * sert à relire des données en direct sans recharger. Un retour sur l'onglet relit aussitôt.
 */
export function useLiveTick(active: boolean, ms = 60_000): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!active) return;
    const bump = () => {
      if (document.visibilityState === "visible") setTick((t) => t + 1);
    };
    const timer = window.setInterval(bump, ms);
    document.addEventListener("visibilitychange", bump);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", bump);
    };
  }, [active, ms]);
  return tick;
}

/**
 * Pendant une compétition en cours : la page serveur est relue toutes les 2 min (états des
 * courses, prochaine course, sigles), sans perdre la position ni une fenêtre ouverte.
 */
export function AutoRefresh({ active, ms = 120_000 }: { active: boolean; ms?: number }) {
  const router = useRouter();
  const tick = useLiveTick(active, ms);
  useEffect(() => {
    if (tick > 0) router.refresh();
  }, [tick, router]);
  return null;
}
