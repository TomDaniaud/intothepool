/**
 * Tours d'une épreuve, catégories d'âge et codes de qualification, sous forme structurée.
 * L'app ne doit jamais analyser ces libellés elle-même : tout passe par ici.
 */
const clean = (value: string | null | undefined) =>
  (value ?? "").replace(/[\s\u00a0]+/g, " ").trim();

/**
 * - heats : séries (qualificatives s'il existe un tour suivant)
 * - slow_heats / timed_final : « Premières séries » et « Série finale » des 800/1500 m,
 *   classées ensemble (pas une qualification)
 * - quarter_final / semi_final / final : tours à qualification
 * - swim_off : barrage entre ex æquo
 * - exhibition : hors-concours
 */
export type RoundKind =
  | "heats"
  | "slow_heats"
  | "timed_final"
  | "quarter_final"
  | "semi_final"
  | "final"
  | "swim_off"
  | "exhibition"
  | "other";

export interface Round {
  kind: RoundKind;
  /** Lettre de finale (A, B, C…) ou numéro de demi-finale/quart ; null sinon */
  letter: string | null;
  /** Ordre dans l'enchaînement : 1 séries, 2 quarts, 3 demies, 4 finales */
  stage: number;
  label: string;
}

const STAGES: Record<RoundKind, number> = {
  heats: 1,
  slow_heats: 1,
  timed_final: 1,
  exhibition: 1,
  other: 1,
  quarter_final: 2,
  semi_final: 3,
  swim_off: 3,
  final: 4,
};

const strip = (v: string) =>
  v
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Reconnaît un tour dans un libellé ("Finale B", "Demi-finale 2", "1/4 de finale", "Séries"…) */
export function parseRound(value: string | null | undefined): Round | null {
  const label = clean(value);
  if (!label) return null;
  const t = strip(label);
  const letter = (re: RegExp) => t.match(re)?.[1]?.toUpperCase() ?? null;
  const make = (kind: RoundKind, l: string | null = null): Round => ({
    kind,
    letter: l,
    stage: STAGES[kind],
    label,
  });

  if (/premieres? series/.test(t)) return make("slow_heats");
  if (/serie finale/.test(t)) return make("timed_final");
  if (/hors[- ]concours/.test(t)) return make("exhibition");
  if (/barrage|swim[- ]off/.test(t)) return make("swim_off");
  if (/quarts? de finale|1\/4 (de )?finale/.test(t))
    return make("quarter_final", letter(/finales?\s+(\d+|[a-z])\b/));
  if (/demi[- ]finales?|1\/2 (de )?finale/.test(t))
    return make("semi_final", letter(/finales?\s+(\d+|[a-z])\b/));
  if (/\bfinales?\b/.test(t)) return make("final", letter(/finales?\s+([a-z])\b/));
  if (/\bseries?\b/.test(t)) return make("heats");
  return make("other");
}

/** Vrai pour les libellés qui sont un tour (sert à repérer l'ordre « catégorie (tour) ») */
export function isRoundLabel(value: string): boolean {
  const kind = parseRound(value)?.kind;
  return kind !== undefined && kind !== "other";
}

export interface QualificationTarget {
  kind: "final" | "semi_final" | "quarter_final" | "next";
  /** Lettre de la finale visée (QFA → A) */
  letter: string | null;
}

/**
 * Code de qualification affiché dans les résultats.
 * QFA / QFB → finale A / B ; QF → finale ; QDF / Q1/2 → demi-finale ; QQF / Q1/4 → quart ;
 * tout autre code commençant par Q → tour suivant. Rien → null.
 */
export function parseQualification(code: string | null | undefined): QualificationTarget | null {
  const c = clean(code).toUpperCase().replace(/\s+/g, "");
  if (!c.startsWith("Q")) return null;
  if (/^Q(DF|SF|1\/2)/.test(c)) return { kind: "semi_final", letter: null };
  if (/^Q(QF|1\/4)/.test(c)) return { kind: "quarter_final", letter: null };
  const final = c.match(/^QF([A-Z])?$/);
  if (final) return { kind: "final", letter: final[1] ?? null };
  return { kind: "next", letter: null };
}

export interface AgeCategory {
  label: string;
  /** Bornes d'âge incluses ; null si non déductibles du libellé */
  minAge: number | null;
  maxAge: number | null;
}

/**
 * Catégorie d'âge d'un tour. Utilise la précision des résultats quand elle existe
 * ("U15 : 6-15 ans"), sinon le libellé : "U13 et moins", "U14 et plus", "U16 et +",
 * "U12 - U13", "U14-U15", "13 ans", "U15" (= 15 ans et moins). Inconnu → bornes nulles.
 */
export function parseCategory(
  label: string | null | undefined,
  detail?: string | null,
): AgeCategory | null {
  const text = clean(label);
  if (!text) return null;
  const range = (min: number | null, max: number | null): AgeCategory => ({
    label: text,
    minAge: min,
    maxAge: max,
  });
  const d = strip(clean(detail));
  const n = (v: string | undefined) => (v === undefined ? null : Number(v));

  // Précision issue des résultats, la plus fiable
  let m = d.match(/(\d+)\s*-\s*(\d+)\s*ans/);
  if (m) return range(n(m[1]), n(m[2]));
  m = d.match(/(\d+)\s*ans et plus/);
  if (m) return range(n(m[1]), null);
  m = d.match(/(\d+)\s*ans et moins/);
  if (m) return range(null, n(m[1]));

  const t = strip(text);
  // Libellés déjà écrits en âges : « 6-15 ans », « 13 ans et moins »
  m = t.match(/(\d+)\s*-\s*(\d+)\s*ans/);
  if (m) return range(n(m[1]), n(m[2]));
  m = t.match(/(\d+)\s*ans et moins/);
  if (m) return range(null, n(m[1]));
  // « U17 ANS/+ », « U16/- » : barre oblique suivie de + (et plus) ou - (et moins)
  m = t.match(/u\s*(\d+)\s*(?:ans)?\s*\/\s*\+/);
  if (m) return range(n(m[1]), null);
  m = t.match(/u\s*(\d+)\s*(?:ans)?\s*\/\s*-/);
  if (m) return range(null, n(m[1]));
  m = t.match(/u\s*(\d+)\s*(?:-|a|à)\s*u\s*(\d+)/);
  if (m) return range(n(m[1]), n(m[2]));
  m = t.match(/u\s*(\d+)\s*et\s*(?:plus|\+)/);
  if (m) return range(n(m[1]), null);
  m = t.match(/u\s*(\d+)\s*et\s*moins/);
  if (m) return range(null, n(m[1]));
  m = t.match(/(\d+)\s*ans et plus/);
  if (m) return range(n(m[1]), null);
  m = t.match(/\b(\d+)\s*ans\b/);
  if (m) return range(n(m[1]), n(m[1]));
  m = t.match(/\bu\s*(\d+)\b/);
  if (m) return range(null, n(m[1]));
  return range(null, null);
}

/** Vrai, faux, ou null si la catégorie ne permet pas de conclure */
export function categoryIncludesAge(
  category: AgeCategory | null,
  age: number | null,
): boolean | null {
  if (!category || age === null || (category.minAge === null && category.maxAge === null))
    return null;
  if (category.minAge !== null && age < category.minAge) return false;
  if (category.maxAge !== null && age > category.maxAge) return false;
  return true;
}

/** Ce qu'il faut savoir d'un tour pour l'enchaîner (forme commune aux données en base et en direct) */
export interface RoundEvent {
  id: string;
  distance: number;
  stroke: string;
  gender: string;
  isRelay: boolean;
  roundInfo: Round | null;
  categoryInfo: AgeCategory | null;
  startsAt: Date | null;
}

const parisDay = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(d);

/** Même épreuve (distance, nage, genre, relais) et même jour */
export function sameRaceSameDay(a: RoundEvent, b: RoundEvent): boolean {
  return (
    a.distance === b.distance &&
    a.stroke === b.stroke &&
    a.gender === b.gender &&
    a.isRelay === b.isRelay &&
    a.startsAt !== null &&
    b.startsAt !== null &&
    parisDay(a.startsAt) === parisDay(b.startsAt)
  );
}

const QUALIFYING = new Set(["quarter_final", "semi_final", "final", "swim_off"]);

/** Tours à qualification qui suivent ce tour (quarts, demies, finales, barrages), dans l'ordre */
export function laterRounds<E extends RoundEvent>(event: E, events: E[]): E[] {
  const stage = event.roundInfo?.stage ?? 1;
  return events
    .filter(
      (e) =>
        e.id !== event.id &&
        sameRaceSameDay(e, event) &&
        e.roundInfo !== null &&
        QUALIFYING.has(e.roundInfo.kind) &&
        e.roundInfo.stage > stage,
    )
    .sort((a, b) => (a.startsAt?.getTime() ?? 0) - (b.startsAt?.getTime() ?? 0));
}

/**
 * Tours que peut viser un code de qualification (QFA → finales A de la même épreuve le même
 * jour). Plusieurs candidats sont possibles (une finale A par catégorie d'âge) : ceux dont la
 * catégorie contient l'âge passent devant ; `ageMatch` dit si l'âge a permis de conclure.
 * La certitude vient ensuite de la présence du nageur dans la composition ou les résultats.
 */
export function roundsForQualification<E extends RoundEvent>(
  event: E,
  events: E[],
  qualification: string | null,
  age: number | null,
): Array<E & { ageMatch: boolean | null }> {
  const target = parseQualification(qualification);
  if (!target) return [];
  const later = laterRounds(event, events);
  const matching = later.filter((e) => {
    const r = e.roundInfo;
    if (!r) return false;
    if (target.kind === "next")
      return r.stage === Math.min(...later.map((l) => l.roundInfo?.stage ?? 99));
    if (r.kind !== target.kind) return false;
    return target.letter === null || r.letter === null || r.letter === target.letter;
  });
  return matching
    .map((e) => ({ ...e, ageMatch: categoryIncludesAge(e.categoryInfo, age) }))
    .filter((e) => e.ageMatch !== false)
    .sort((a, b) => Number(b.ageMatch === true) - Number(a.ageMatch === true));
}

/** Une étape à venir (quarts, demies ou finale) que le nageur peut encore nager */
export interface PotentialRound<E extends RoundEvent> {
  stage: number;
  /** Tour qui représente l'étape tant qu'on ne sait pas lequel le nageur nagera (finale A d'abord) */
  skeleton: E;
  /** Tours réels de l'étape que peut désigner la qualification (finales A, B, C…), dans l'ordre */
  candidates: E[];
}

/**
 * Tours que le nageur peut encore nager après ce tour : une entrée par étape (quarts, demies,
 * finale), barrages exclus. Les tours d'une autre catégorie d'âge sont écartés quand l'âge le
 * permet. Le squelette est la finale A (ou la première lettre) de la bonne catégorie ; les
 * candidats servent à résoudre le tour réel une fois la qualification connue.
 */
export function potentialRounds<E extends RoundEvent>(
  event: E,
  events: E[],
  age: number | null,
): PotentialRound<E>[] {
  const later = laterRounds(event, events).filter(
    (e) => e.roundInfo?.kind !== "swim_off" && categoryIncludesAge(e.categoryInfo, age) !== false,
  );
  const byStage = new Map<number, E[]>();
  for (const e of later) {
    const stage = e.roundInfo?.stage ?? 99;
    byStage.set(stage, [...(byStage.get(stage) ?? []), e]);
  }
  const rank = (e: E) => [
    categoryIncludesAge(e.categoryInfo, age) === true ? 0 : 1,
    e.roundInfo?.letter ?? "",
    e.startsAt?.getTime() ?? 0,
  ];
  const compare = (a: E, b: E) => {
    const [x, y] = [rank(a), rank(b)];
    for (let i = 0; i < x.length; i++) {
      if (x[i] !== y[i]) return (x[i] as number | string) < (y[i] as number | string) ? -1 : 1;
    }
    return 0;
  };
  return [...byStage.entries()]
    .sort(([a], [b]) => a - b)
    .map(([stage, list]) => {
      const candidates = [...list].sort(compare);
      return { stage, skeleton: candidates[0] as E, candidates };
    });
}
