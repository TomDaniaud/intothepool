/**
 * Utilitaires de lecture du HTML LiveFFN : textes, temps, dates, libellés d'épreuves.
 * Fonctions pures, testées indépendamment des pages.
 */
import { z } from "zod";
import { FfnError } from "../errors";
import type { Gender, Race, Stroke } from "../models";
import { type AgeCategory, isRoundLabel, parseCategory, parseRound, type Round } from "./rounds";

/** Espaces multiples, insécables et retours à la ligne ramenés à un espace */
export function clean(value: string | null | undefined): string {
  return (value ?? "").replace(/[\s ]+/g, " ").trim();
}

/** Chaîne vide → null */
export function nullable(value: string | null | undefined): string | null {
  const v = clean(value);
  return v === "" ? null : v;
}

export function toInt(value: string | null | undefined): number | null {
  const match = clean(value).match(/-?\d+/);
  if (!match) return null;
  const n = Number.parseInt(match[0], 10);
  return Number.isFinite(n) ? n : null;
}

/**
 * Temps de natation → centièmes de seconde.
 * Accepte "29.04", "1:00.77", "02:05.31", "1:02:03.45", entre () ou [] ; null sinon.
 */
export function parseTimeCs(value: string | null | undefined): number | null {
  const v = clean(value).replace(/[[\]()]/g, "");
  const match = v.match(/^(?:(\d{1,2}):)?(?:(\d{1,2}):)?(\d{1,2})[.,](\d{2})$/);
  if (!match) return null;
  const [, a, b, s, cs] = match;
  const hours = a && b ? Number(a) : 0;
  const minutes = a && b ? Number(b) : a ? Number(a) : 0;
  return ((hours * 60 + minutes) * 60 + Number(s)) * 100 + Number(cs);
}

/** "10h44" → "10:44" */
export function parseClock(value: string | null | undefined): string | null {
  const match = clean(value).match(/(\d{1,2})h(\d{2})/i);
  if (!match) return null;
  return `${match[1]?.padStart(2, "0")}:${match[2]}`;
}

const MONTHS: Record<string, number> = {
  janvier: 1,
  fevrier: 2,
  mars: 3,
  avril: 4,
  mai: 5,
  juin: 6,
  juillet: 7,
  aout: 8,
  septembre: 9,
  octobre: 10,
  novembre: 11,
  decembre: 12,
};

const stripAccents = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "");

export function isoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** "Vendredi 27 Novembre 2026" ou "Vendredi 27 Novembre" → { day, month, year? } */
export function parseFrenchDate(
  value: string | null | undefined,
): { day: number; month: number; year: number | null } | null {
  const match = stripAccents(clean(value).toLowerCase()).match(
    /(\d{1,2})\s+([a-z]+)(?:\s+(\d{4}))?/,
  );
  if (!match) return null;
  const month = MONTHS[match[2] ?? ""];
  if (!month) return null;
  return { day: Number(match[1]), month, year: match[3] ? Number(match[3]) : null };
}

/** "27/11/2026" → "2026-11-27" */
export function parseSlashDate(value: string): string | null {
  const match = value.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  if (!match) return null;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

const STROKES: Array<[RegExp, Stroke]> = [
  [/nage libre/i, "NL"],
  [/4 nages/i, "4N"],
  [/papillon/i, "PAP"],
  [/brasse/i, "BRASSE"],
  [/dos/i, "DOS"],
];

const GENDERS: Array<[RegExp, Gender]> = [
  [/\bdames\b/i, "F"],
  [/\bmessieurs\b/i, "M"],
  [/\bmixtes?\b/i, "X"],
];

/**
 * Décompose un libellé d'épreuve.
 * "200 Nage Libre Dames Finale A U15" → race 200 NL F, tour "Finale A", catégorie "U15".
 */
export function parseRaceLabel(value: string | null | undefined): {
  race: Race | null;
  round: string | null;
  category: string | null;
  /** Tour structuré (type, lettre, ordre) */
  roundInfo: Round | null;
  /** Catégorie d'âge avec ses bornes, précisée par le texte après « : » s'il existe */
  categoryInfo: AgeCategory | null;
} {
  const none = { race: null, round: null, category: null, roundInfo: null, categoryInfo: null };
  const label = clean(value);
  const head = label.match(
    /^(?:(\d+)\s*x\s*)?(\d{2,4})\s+(.+?)\s+(dames|messieurs|mixtes?)\b\s*(.*)$/i,
  );
  if (!head) return none;

  const [, legs, distance, strokeText = "", genderText = "", rest = ""] = head;
  const stroke = STROKES.find(([re]) => re.test(strokeText))?.[1];
  const gender = GENDERS.find(([re]) => re.test(genderText))?.[1];
  if (!stroke || !gender) return none;

  const raceLabel = clean(`${legs ? `${legs}x` : ""}${distance} ${strokeText} ${genderText}`);
  const race: Race = {
    label: raceLabel,
    distance: Number(distance),
    stroke,
    gender,
    relayLegs: legs ? Number(legs) : null,
  };

  // Reste : "- Finale A U16 et + : 16 ans et plus", "Séries", "U13 et moins (Finale A)"…
  const withoutDash = clean(rest.replace(/^-\s*/, ""));
  const colon = withoutDash.indexOf(":");
  const tail = clean(colon >= 0 ? withoutDash.slice(0, colon) : withoutDash);
  const detail = colon >= 0 ? clean(withoutDash.slice(colon + 1)) : null;

  let round: string | null;
  let category: string | null;
  const parenthesized = tail.match(/^(.*?)\s*\(([^)]+)\)$/);
  if (parenthesized?.[2] && isRoundLabel(parenthesized[2])) {
    // Ordre inversé : "U13 et moins (Finale A)"
    round = clean(parenthesized[2]);
    category = nullable(parenthesized[1]);
  } else {
    const roundMatch = tail.match(
      /^(premi[eè]res s[ée]ries|s[ée]rie finale|s[ée]ries|(?:quarts? de finale|1\/4 (?:de )?finale)s?(?: \w)?|(?:demi-finales?|1\/2 (?:de )?finales?)(?: \w)?|finales?(?: [a-z])?|hors-concours|barrage)(?=\s|$)\s*(.*)$/i,
    );
    round = roundMatch?.[1] ? clean(roundMatch[1]) : nullable(tail);
    category = roundMatch ? nullable(roundMatch[2]) : null;
  }
  return {
    race,
    round,
    category,
    roundInfo: parseRound(round),
    categoryInfo: category ? parseCategory(category, detail) : null,
  };
}

/** Lit un paramètre d'URL non vide (LiveFFN répète parfois un paramètre vide : `structure&structure=12`) */
export function queryParam(href: string | null | undefined, name: string): string | null {
  if (!href) return null;
  try {
    const url = new URL(href, "https://www.liveffn.com");
    return url.searchParams.getAll(name).find((v) => v !== "") ?? null;
  } catch {
    return null;
  }
}

/** Sépare "NOM COMPOSÉ Prénom Composé" : les premiers mots en majuscules forment le nom */
export function splitDisplayName(value: string | null | undefined): {
  lastName: string;
  firstName: string;
} {
  const parts = clean(value).split(" ").filter(Boolean);
  const isUpper = (w: string) => /\p{Lu}/u.test(w) && w === w.toUpperCase();
  let i = 0;
  while (i < parts.length && isUpper(parts[i] ?? "")) i++;
  // Aucun mot en majuscules : on garde tout dans le nom ; tout en majuscules : idem
  if (i === 0 || i === parts.length) return { lastName: parts.join(" "), firstName: "" };
  return { lastName: parts.slice(0, i).join(" "), firstName: parts.slice(i).join(" ") };
}

/** Valide une sortie de parseur ; un écart signifie que la page a changé */
export function validate<T>(schema: z.ZodType<T>, data: unknown, what: string, url?: string): T {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  throw new FfnError(
    "SOURCE_CHANGED",
    `${what} : structure inattendue (${z.prettifyError(result.error)})`,
    {
      ...(url ? { url } : {}),
      cause: result.error,
    },
  );
}
