"use client";

import { useEffect, useState } from "react";
import { setAudienceOff } from "./audience-off";

/**
 * Le compte connecté, lu dans le navigateur pour que les pages publiques restent en cache.
 * Passe par /api/me plutôt que par le client Neon Auth : ce dernier pèse autant que React,
 * et seule la page de connexion en a besoin.
 */
export interface Me {
  signedIn: boolean;
  swimmerIuf: string | null;
  superadmin: boolean;
}

const ANONYMOUS: Me = { signedIn: false, swimmerIuf: null, superadmin: false };

// Une seule lecture partagée par tous les composants, jusqu'au prochain changement de compte
let me: Promise<Me> | null = null;

export function fetchMe(): Promise<Me> {
  me ??= fetch("/api/me", { cache: "no-store" })
    .then((r) => (r.ok ? (r.json() as Promise<Me>) : ANONYMOUS))
    .catch(() => ANONYMOUS)
    .then((m) => {
      // Un superadministrateur n'est pas compté dans l'audience ; un compte rétrogradé l'est de
      // nouveau. Sans compte connecté, on ne change rien : le repère reste sur l'appareil.
      if (m.signedIn) setAudienceOff(m.superadmin);
      return m;
    });
  return me;
}

/** À appeler après connexion, déconnexion ou changement de profil */
export function forgetMe() {
  me = null;
}

/** null tant que la réponse n'est pas arrivée */
export function useMe(): Me | null {
  const [value, setValue] = useState<Me | null>(null);
  useEffect(() => {
    let alive = true;
    fetchMe().then((m) => alive && setValue(m));
    return () => {
      alive = false;
    };
  }, []);
  return value;
}
