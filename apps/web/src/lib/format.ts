import { parseCategory } from "@intothepool/ffn/pure";
/** 12531 → "2:05.31" ; 2904 → "29.04" */
export function formatTime(cs: number | null | undefined): string {
  if (cs == null) return "—";
  const minutes = Math.floor(cs / 6000);
  const seconds = Math.floor((cs % 6000) / 100);
  const hundredths = cs % 100;
  const tail = `${String(seconds).padStart(minutes > 0 ? 2 : 1, "0")}.${String(hundredths).padStart(2, "0")}`;
  return minutes > 0 ? `${minutes}:${tail}` : tail;
}

const dayFormat = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "Europe/Paris",
});
const shortDate = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const timeFormat = new Intl.DateTimeFormat("fr-FR", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Paris",
});

export const formatDay = (d: Date) => dayFormat.format(d);
export const formatClock = (d: Date) => timeFormat.format(d);
const weekdayFormat = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  timeZone: "Europe/Paris",
});
/** « samedi » (heure de Paris) */
export const formatWeekday = (d: Date) => weekdayFormat.format(d);

/** "2026-11-27" → "27 nov. 2026" */
export function formatIsoDate(iso: string): string {
  return shortDate.format(new Date(`${iso}T00:00:00Z`));
}

export function formatDateRange(start: string, end: string | null): string {
  return !end || end === start
    ? formatIsoDate(start)
    : `${formatIsoDate(start)} → ${formatIsoDate(end)}`;
}

const dayMonth = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/** Dates courtes sans année : « 29 nov. », « 27-29 nov. », « 30 nov.-2 déc. » */
export function formatShortRange(start: string, end: string | null): string {
  const a = new Date(`${start}T00:00:00Z`);
  if (!end || end === start) return dayMonth.format(a);
  const b = new Date(`${end}T00:00:00Z`);
  return a.getUTCMonth() === b.getUTCMonth()
    ? `${a.getUTCDate()}-${dayMonth.format(b)}`
    : `${dayMonth.format(a)}-${dayMonth.format(b)}`;
}

export const levelLabel: Record<string, string> = {
  INTERNATIONAL: "International",
  NATIONAL: "National",
  REGIONAL: "Régional",
  DEPARTEMENTAL: "Départemental",
};

/**
 * Accord selon le genre (épreuve ou nageur) : féminin pour "F", masculin sinon
 * (épreuves mixtes, genre inconnu). Pas d'écriture inclusive.
 */
export function accord(
  gender: string | null | undefined,
  masculine: string,
  feminine: string,
): string {
  return gender === "F" ? feminine : masculine;
}

/** Libellé d'un statut de résultat : codes courts DSQ (disqualifié), DNS (forfait), DNF (abandon) */
export function statusLabel(status: string): string {
  return status;
}

/** "NAGEUR Alix" → "Alix Nageur" */
export function displayName(lastName: string, firstName: string): string {
  const last = lastName.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (m) => m.toUpperCase());
  return [firstName, last].filter(Boolean).join(" ");
}

const STROKE_LABEL: Record<string, string> = {
  NL: "Nage libre",
  DOS: "Dos",
  BRASSE: "Brasse",
  PAP: "Papillon",
  "4N": "4 Nages",
};
const GENDER_LABEL: Record<string, string> = { F: "Dames", M: "Messieurs", X: "Mixtes" };

/** « 200 Dos », « Relais 4×100 Nage libre Mixtes » (genre ajouté sur demande) */
const STROKE_SHORT: Record<string, string> = {
  NL: "NL",
  DOS: "Dos",
  BRASSE: "BR",
  PAP: "PAP",
  "4N": "4N",
};

/** Nage abrégée : « NL », « Dos », « BR », « PAP », « 4N » */
export const strokeShort = (stroke: string) => STROKE_SHORT[stroke] ?? stroke;

/** Épreuve abrégée pour les tableaux : « 50 NL », « 200 BR » */
export const shortRaceLabel = (race: { distance: number; stroke: string }) =>
  `${race.distance} ${strokeShort(race.stroke)}`;

export function raceLabel(
  race: { distance: number; stroke: string; isRelay: boolean; gender?: string },
  withGender = false,
): string {
  const stroke = STROKE_LABEL[race.stroke] ?? race.stroke;
  const gender = withGender && race.gender ? ` ${GENDER_LABEL[race.gender] ?? ""}` : "";
  return `${race.isRelay ? "Relais " : ""}${race.distance} ${stroke}${gender}`.trim();
}

/**
 * Catégorie lisible : « U15 » → « 15 ans et moins », « U16 et + » → « 16 ans et plus »,
 * « 6-15 ans » tel quel. Les catégories FFN nommées (Juniors, Seniors, Maîtres…) restent.
 */
export function categoryLabel(label: string | null | undefined): string | null {
  if (!label) return null;
  const info = parseCategory(label);
  if (!info || (info.minAge === null && info.maxAge === null)) return label;
  if (info.minAge !== null && info.maxAge !== null) return `${info.minAge}-${info.maxAge} ans`;
  if (info.maxAge !== null) return `${info.maxAge} ans et moins`;
  return `${info.minAge} ans et plus`;
}

const LINK_WORDS = new Set([
  // d' et l' élidés : « Dauphins d'Annecy »
  "d",
  "l",
  "de",
  "du",
  "des",
  "la",
  "le",
  "les",
  "en",
  "sur",
  "sous",
  "et",
  "aux",
  "lès",
  "lez",
]);

/**
 * Sigles de clubs qui ont une voyelle (les autres, sans voyelle, sont reconnus d'office, sauf
 * « St ») ; « EN » seulement en tête, ailleurs c'est la préposition.
 */
const ACRONYMS = new Set([
  "en",
  "cmo",
  "asd",
  "as",
  "us",
  "es",
  "ac",
  "asc",
  "asm",
  "asptt",
  "usm",
  "uso",
  "ec",
  "ea",
  "ol",
  "cnoa",
]);

/**
 * « CHERBOURG-EN-COTENTIN » → « Cherbourg-en-Cotentin » (lieux écrits en capitales par LiveFFN).
 * Les sigles restent en capitales : « CN MARSEILLE » → « CN Marseille ».
 */
export function titleCase(value: string): string {
  return value
    .toLowerCase()
    .split(/([\s'-]+)/)
    .map((part, i) => {
      if (i > 0 && LINK_WORDS.has(part)) return part;
      const acronym =
        part.length >= 2 &&
        part !== "st" &&
        (!/[aeiouyàâäéèêëîïôöùûü]/.test(part) ||
          (ACRONYMS.has(part) && (part !== "en" || i === 0)));
      return acronym ? part.toUpperCase() : part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join("");
}

/**
 * Remplace, dans un texte libre (nom de compétition…), les catégories LiveFFN par leur âge :
 * « Championnats de Ligue Hiver - U13 » → « … - 13 ans et moins ».
 */
export function humanizeCategories(text: string): string {
  return text.replace(
    /\bU\s?\d+(?:\s*(?:ans)?\s*\/\s*[+-]|\s+et\s+(?:\+|plus|moins)|\s*(?:-|à)\s*U\s?\d+)?/gi,
    (match) => categoryLabel(match) ?? match,
  );
}

/** « dans 6 h 17 », « dans 23 min » */
export function waitLabel(at: Date, now: Date): string {
  const minutes = Math.max(0, Math.round((at.getTime() - now.getTime()) / 60000));
  if (minutes < 60) return `dans ${minutes} min`;
  const h = Math.floor(minutes / 60);
  if (h >= 24) return `dans ${Math.floor(h / 24)} j`;
  return `dans ${h} h ${String(minutes % 60).padStart(2, "0")}`;
}

/** « à l'instant », « il y a 23 min », « il y a 2 h 05 », « il y a 3 j » */
export function agoLabel(at: Date, now: Date): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - at.getTime()) / 60000));
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  const h = Math.floor(minutes / 60);
  if (h >= 24) return `il y a ${Math.floor(h / 24)} j`;
  return `il y a ${h} h ${String(minutes % 60).padStart(2, "0")}`;
}

const STROKE_PROGRESSION: Record<string, string> = {
  NL: "NL",
  DOS: "Dos",
  BRASSE: "Brasse",
  PAP: "Pap",
  "4N": "4 Nages",
};

/** Nom court d'une épreuve de la progression : « 200 Dos », « 100 4 Nages » */
export const progressionEventName = (e: { distance: number; stroke: string }) =>
  `${e.distance} ${STROKE_PROGRESSION[e.stroke] ?? e.stroke}`;

/**
 * Nom court d'une grille de qualification, pour une étiquette de graphique :
 * « Championnats de France Elite » → « France Elite », « OPEN d'été » → « Open d'été »
 */
export function gridShortName(name: string): string {
  const short = name
    .replace(/^championnats? de france\b\s*/i, "France ")
    .replace(/^OPEN\b/, "Open")
    .trim();
  return short || name;
}

/** Ancienneté courte d'une date ISO par rapport à aujourd'hui : « auj. », « 3 j », « 4 sem. », « 5 mois », « 2 ans » */
export function ageLabel(iso: string, today: string): string {
  const days = Math.round((Date.parse(today) - Date.parse(iso)) / 86_400_000);
  if (days < 1) return "auj.";
  if (days < 14) return `${days} j`;
  if (days < 60) return `${Math.floor(days / 7)} sem.`;
  if (days < 730) return `${Math.floor(days / 30.44)} mois`;
  return `${Math.floor(days / 365.25)} ans`;
}
