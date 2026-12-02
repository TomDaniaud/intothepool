/**
 * Visites non comptées dans la mesure d'audience : celles des superadministrateurs.
 * La mesure n'a ni cookie ni identifiant, elle ne peut donc pas reconnaître quelqu'un d'elle-même :
 * quand l'app voit qu'un compte est superadministrateur, elle marque ce navigateur, et la mesure
 * ignore ensuite toutes ses visites, connecté ou non. Le repère ne contient aucune donnée.
 */
const KEY = "itp-audience-off";

/** Stockage du navigateur, ou null s'il est indisponible (navigation privée, blocage…) */
function storage(): Pick<Storage, "getItem" | "setItem" | "removeItem"> | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

type Store = NonNullable<ReturnType<typeof storage>>;

/** Vrai quand ce navigateur ne doit pas être compté */
export function isAudienceOff(store: Store | null = storage()): boolean {
  try {
    return store?.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/** Marque (ou démarque) ce navigateur ; sans effet si le stockage est indisponible */
export function setAudienceOff(off: boolean, store: Store | null = storage()): void {
  try {
    if (off) store?.setItem(KEY, "1");
    else store?.removeItem(KEY);
  } catch {
    // stockage refusé : la visite sera simplement comptée
  }
}
