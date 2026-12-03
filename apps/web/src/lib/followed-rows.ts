/**
 * Place réservée pour « Mes nageurs » sur l'accueil : l'appareil retient le nombre de lignes
 * montrées à la dernière visite. Un petit script, lu avant l'affichage de la page, en fait des
 * variables CSS (`--mn-r0`, `--mn-r1`…) qui montrent autant de lignes de squelette : la liste
 * arrive sans pousser les compétitions vers le bas. Sans compte ni nageur suivi, rien.
 */
export const FOLLOWED_ROWS_KEY = "itp:accueil-mes-nageurs";
export const FOLLOWED_ROWS_MAX = 12;

const STYLE_ID = "itp-mes-nageurs";

/** Règle CSS qui montre les `rows` premières lignes */
const rule = (rows: number) =>
  `:root{${Array.from({ length: rows }, (_, i) => `--mn-r${i}:block`).join(";")}}`;

/**
 * Script en ligne, exécuté avant l'affichage de la section. Il passe par une balise <style> du
 * <head> plutôt que par l'attribut style de <html>, que React vérifie à l'hydratation.
 */
export const FOLLOWED_ROWS_SCRIPT = `try{var n=Math.min(+localStorage.getItem(${JSON.stringify(FOLLOWED_ROWS_KEY)})||0,${FOLLOWED_ROWS_MAX});if(n>0&&!document.getElementById("${STYLE_ID}")){var s=document.createElement("style");s.id="${STYLE_ID}";for(var r=":root{",i=0;i<n;i++)r+="--mn-r"+i+":block;";s.textContent=r+"}";document.head.appendChild(s)}}catch(e){}`;

/** Retient le nombre de lignes affichées (0 : plus rien à réserver) */
export function rememberFollowedRows(n: number) {
  try {
    const rows = Math.min(n, FOLLOWED_ROWS_MAX);
    if (rows > 0) localStorage.setItem(FOLLOWED_ROWS_KEY, String(rows));
    else localStorage.removeItem(FOLLOWED_ROWS_KEY);
    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement("style");
      style.id = STYLE_ID;
      document.head.appendChild(style);
    }
    style.textContent = rule(rows);
  } catch {}
}
