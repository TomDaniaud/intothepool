/**
 * Qualifications aux championnats nationaux : un nageur est qualifié sur une épreuve quand il a
 * nagé, pendant la saison, sous le temps de la grille (bon bassin, bonne colonne d'âge selon son
 * année de naissance). Fonctions pures : grilles Extranat + temps du nageur.
 */
import type { QualificationGrid } from "@intothepool/ffn";
import type { HistoryTime, QualifyingSwim, RaceRecord } from "./moments";

/** Un temps du nageur : course en base ou performance Extranat */
export interface SeasonTime {
  distance: number;
  stroke: string;
  poolSize: "25" | "50" | null;
  timeCs: number;
  date: string;
  /** Résultat en base (carte à partager), null pour une performance connue seulement d'Extranat */
  resultId?: string | null;
  place?: string | null;
  /** Points FFN de la performance (table de cotation) */
  points?: number | null;
}

/**
 * Tous les temps connus d'un nageur : courses en base (avec leur résultat) et historique
 * Extranat ; une même course présente des deux côtés n'est gardée qu'une fois (celle en base).
 */
export function seasonTimes(
  races: RaceRecord[],
  history: Array<HistoryTime & { city?: string | null; points?: number | null }>,
): SeasonTime[] {
  const key = (t: {
    distance: number;
    stroke: string;
    poolSize: string | null;
    date: string;
    timeCs: number;
  }) => `${t.poolSize}|${t.stroke}|${t.distance}|${t.date}|${t.timeCs}`;
  const fromRaces: SeasonTime[] = races.map((r) => ({
    distance: r.distance,
    stroke: r.stroke,
    poolSize: r.poolSize,
    timeCs: r.timeCs,
    date: r.date,
    resultId: r.resultId,
    place: r.location,
    points: r.points,
  }));
  const known = new Set(fromRaces.map(key));
  const fromHistory: SeasonTime[] = history
    .map((h) => ({
      distance: h.distance,
      stroke: h.stroke,
      poolSize: h.poolSize,
      timeCs: h.timeCs,
      date: h.performedOn,
      resultId: null,
      place: h.city ?? null,
      points: h.points ?? null,
    }))
    .filter((t) => !known.has(key(t)));
  return [...fromRaces, ...fromHistory];
}

/** Les courses qui ont donné une qualification, pour les moments */
export function qualifyingSwims(status: EventQualification[]): QualifyingSwim[] {
  return status.flatMap((q) =>
    q.qualifyingSwim
      ? [
          {
            gridName: q.gridName,
            distance: q.distance,
            stroke: q.stroke,
            poolSize: q.poolSize,
            timeCs: q.qualifyingSwim.timeCs,
            date: q.qualifyingSwim.date,
            resultId: q.qualifyingSwim.resultId ?? null,
            place: q.qualifyingSwim.place ?? null,
          },
        ]
      : [],
  );
}

export interface EventQualification {
  gridId: string;
  gridName: string;
  /** Saison de la grille (2026 = 2025-2026) : une saison passée s'applique à âge égal */
  gridSeason: number;
  distance: number;
  stroke: string;
  poolSize: "25" | "50";
  targetCs: number;
  quota: number | null;
  /** Meilleur temps valable (voir `validFrom`) dans le bassin de la grille */
  bestCs: number | null;
  qualified: boolean;
  /** Écart au temps de la grille (> 0 : il manque encore ce temps) */
  gapCs: number | null;
  /** Record dans le bassin de la grille, toutes saisons : la référence tant que la saison n'a pas de temps */
  recordCs: number | null;
  recordDate: string | null;
  /** Première course valable sous le temps de la grille */
  qualifyingSwim: SeasonTime | null;
  /**
   * Meilleurs points FFN du nageur sur l'épreuve, tous bassins, depuis le début de la saison
   * précédente : mesure de sa spécialité (null sans temps récent)
   */
  points: number | null;
}

/**
 * Écart de référence d'une épreuve pas encore qualifiée : au meilleur temps de la saison, sinon
 * au record (saisons passées). Null sans aucun temps dans ce bassin.
 */
export function referenceGap(q: EventQualification): { gapCs: number; fromRecord: boolean } | null {
  if (q.gapCs !== null) return { gapCs: q.gapCs, fromRecord: false };
  if (q.recordCs !== null) return { gapCs: q.recordCs - q.targetCs, fromRecord: true };
  return null;
}

/** Poids de la spécialité face à l'écart relatif : la moitié de la part de points en moins */
const SPECIALTY_WEIGHT = 0.5;

/**
 * Retard d'une épreuve sur la spécialité du nageur : 0 pour son épreuve la plus cotée (points
 * FFN), la part de points en moins pour les autres (pondérée par SPECIALTY_WEIGHT), le maximum
 * pour une épreuve sans temps récent. Sans aucun point connu, toutes les épreuves se valent.
 */
function specialtyPenalty(q: EventQualification, topPoints: number): number {
  if (topPoints <= 0) return 0;
  return (SPECIALTY_WEIGHT * (topPoints - Math.min(q.points ?? 0, topPoints))) / topPoints;
}

/** Meilleurs points FFN du nageur, toutes épreuves de la liste */
export function topPoints(list: EventQualification[]): number {
  return Math.max(0, ...list.map((q) => q.points ?? 0));
}

/**
 * Épreuve cible, parmi celles pas encore validées : écart relatif à la grille (au meilleur temps
 * valable, sinon au record), auquel s'ajoute le retard de l'épreuve sur la spécialité du nageur
 * (voir specialtyPenalty) ; le plus petit total l'emporte, ce qui favorise ses spécialités. Sans
 * temps à gagner, une épreuve dont le record passe déjà sous la grille (à refaire), selon le même
 * total ; si tout est validé, la dernière validée. `top` : meilleurs points de référence, par
 * défaut ceux de la liste (à passer pour comparer une seule grille au reste du nageur).
 */
export function targetQualification(
  list: EventQualification[],
  top: number = topPoints(list),
): EventQualification | null {
  let ahead: { q: EventQualification; score: number } | null = null;
  let redo: { q: EventQualification; score: number } | null = null;
  for (const q of list) {
    if (q.qualified) continue;
    const ref = referenceGap(q);
    if (!ref) continue;
    const score = Math.abs(ref.gapCs) / q.targetCs + specialtyPenalty(q, top);
    if (ref.gapCs > 0) {
      if (!ahead || score < ahead.score) ahead = { q, score };
    } else if (!redo || score < redo.score) {
      redo = { q, score };
    }
  }
  if (ahead) return ahead.q;
  if (redo) return redo.q;
  const done = list
    .filter((q) => q.qualified)
    .sort((a, b) => (b.qualifyingSwim?.date ?? "").localeCompare(a.qualifyingSwim?.date ?? ""));
  return done[0] ?? null;
}

/** Colonne d'âge d'une section pour une année de naissance (toutes catégories si une seule) */
export function columnIndex(
  columns: QualificationGrid["sections"][number]["columns"],
  birthYear: number | null,
): number {
  if (
    columns.length === 1 &&
    columns[0]?.minBirthYear === null &&
    columns[0]?.maxBirthYear === null
  )
    return 0;
  if (birthYear === null) return -1;
  return columns.findIndex(
    (c) =>
      (c.minBirthYear === null || birthYear >= c.minBirthYear) &&
      (c.maxBirthYear === null || birthYear <= c.maxBirthYear),
  );
}

/**
 * Début de la période où un temps qualifie aux championnats de France : le 1er janvier de
 * l'année où commence la saison. L'Annuel Règlements FFN fixe pour la saison 2026 « Qualifications
 * du 01/01/2025 au » date limite du championnat, pour chacun d'eux (U18, Élite, Open d'été,
 * Challenges nationaux) : un temps du printemps de la saison passée compte encore.
 */
export function qualificationWindowStart(since: string): string {
  return `${since.slice(0, 4)}-01-01`;
}

/**
 * Situation du nageur face à chaque grille : une ligne par épreuve où la grille fixe un temps
 * pour son sexe et son âge. Les temps comptés sont ceux réalisés depuis `validFrom` (par défaut
 * le début de saison `since`, 1er septembre ; voir qualificationWindowStart pour la période des
 * règlements FFN) ; une grille d'une saison précédente s'applique à âge égal.
 */
export function qualificationStatus(
  grids: QualificationGrid[],
  swimmer: { gender: string | null; birthYear: number | null },
  times: SeasonTime[],
  since: string,
  validFrom: string = since,
): EventQualification[] {
  const out: EventQualification[] = [];
  // Spécialité : points des deux dernières saisons
  const pointsFrom = `${Number(since.slice(0, 4)) - 1}-09-01`;
  for (const grid of grids) {
    if (!grid.poolSize) continue;
    const pool = String(grid.poolSize) as "25" | "50";
    const section = grid.sections.find((s) => s.gender === swimmer.gender);
    if (!section) continue;
    // Les colonnes sont repérées par année de naissance pour la saison de la grille : appliquée
    // à une autre saison (grille pas encore republiée), on compare à âge égal
    const shift = Number(since.slice(0, 4)) + 1 - grid.season;
    const col = columnIndex(
      section.columns,
      swimmer.birthYear === null ? null : swimmer.birthYear - shift,
    );
    if (col < 0) continue;
    for (const row of section.rows) {
      const cell = row.cells[col];
      if (!cell || cell.timeCs === null) continue;
      const swims = times
        .filter(
          (t) =>
            t.distance === row.distance &&
            t.stroke === row.stroke &&
            t.poolSize === pool &&
            t.date >= validFrom,
        )
        .sort((a, b) => a.date.localeCompare(b.date) || a.timeCs - b.timeCs);
      const best = swims.length ? Math.min(...swims.map((s) => s.timeCs)) : null;
      let record: SeasonTime | null = null;
      for (const t of times) {
        if (t.distance !== row.distance || t.stroke !== row.stroke || t.poolSize !== pool) continue;
        if (!record || t.timeCs < record.timeCs) record = t;
      }
      const target = cell.timeCs;
      let points: number | null = null;
      for (const t of times) {
        if (t.distance !== row.distance || t.stroke !== row.stroke) continue;
        if (t.date < pointsFrom || !t.points) continue;
        points = Math.max(points ?? 0, t.points);
      }
      out.push({
        gridId: grid.id,
        gridName: grid.name,
        gridSeason: grid.season,
        distance: row.distance,
        stroke: row.stroke,
        poolSize: pool,
        targetCs: target,
        quota: cell.quota,
        bestCs: best,
        qualified: best !== null && best <= target,
        gapCs: best === null ? null : best - target,
        recordCs: record?.timeCs ?? null,
        recordDate: record?.date ?? null,
        qualifyingSwim: swims.find((s) => s.timeCs <= target) ?? null,
        points,
      });
    }
  }
  return out;
}
