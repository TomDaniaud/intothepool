/**
 * Place réservée pour « Mes nageurs » sur l'accueil : l'appareil retient le nombre de lignes
 * montrées à la dernière visite. Un petit script, lu avant l'affichage de la page, en fait des
 * variables CSS (`--mn-r0`, `--mn-r1`…) qui montrent autant de lignes de squelette : la liste
 * arrive sans pousser les compétitions vers le bas. Sans compte ni nageur suivi, rien.
 */
export const FOLLOWED_ROWS_KEY = "itp:accueil-mes-nageurs";
export const FOLLOWED_ROWS_MAX = 12;

/** Script en ligne, exécuté avant l'affichage de la section */
export const FOLLOWED_ROWS_SCRIPT = `try{var n=Math.min(+localStorage.getItem(${JSON.stringify(FOLLOWED_ROWS_KEY)})||0,${FOLLOWED_ROWS_MAX});for(var i=0;i<n;i++)document.documentElement.style.setProperty("--mn-r"+i,"block")}catch(e){}`;

/** Retient le nombre de lignes affichées (0 : plus rien à réserver) */
export function rememberFollowedRows(n: number) {
  try {
    const rows = Math.min(n, FOLLOWED_ROWS_MAX);
    if (rows > 0) localStorage.setItem(FOLLOWED_ROWS_KEY, String(rows));
    else localStorage.removeItem(FOLLOWED_ROWS_KEY);
    const style = document.documentElement.style;
    for (let i = 0; i < FOLLOWED_ROWS_MAX; i++) {
      if (i < rows) style.setProperty(`--mn-r${i}`, "block");
      else style.removeProperty(`--mn-r${i}`);
    }
  } catch {}
}
