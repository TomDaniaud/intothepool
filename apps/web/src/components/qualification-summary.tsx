/**
 * Qualifications d'un nageur face aux grilles nationales de la FFN. Sur la fiche, l'épreuve
 * cible ; sur sa page, une grille nage × distance par championnat. Sans état : utilisable côté
 * serveur comme dans l'aperçu client de la fiche.
 */
import {
  type EventQualification,
  referenceGap,
  targetQualification,
} from "@intothepool/core/qualifications";
import Link from "@/components/link";
import { cardClass, ITEM_TITLE, ListRow, PoolBadge } from "@/components/ui";
import { formatTime, shortRaceLabel as shortRace, strokeShort } from "@/lib/format";

/** Écart sous lequel une épreuve est « à portée » (mise en avant dans la grille) */
export const NEAR_GAP_CS = 300;

const STROKES = ["NL", "DOS", "BRASSE", "PAP", "4N"] as const;

/** Nombre d'épreuves qualifiées, toutes grilles confondues */
export function qualifiedCount(list: EventQualification[]) {
  return list.filter((q) => q.qualified).length;
}

/** « Grille FFN 2025-2026, appliquée à âge égal en attendant celle de 2026-2027 » */
function seasonNote(gridSeason: number, since: string) {
  const seasonEnd = Number(since.slice(0, 4)) + 1;
  return gridSeason < seasonEnd
    ? `Grille FFN ${gridSeason - 1}-${gridSeason}, appliquée à âge égal en attendant celle de ${seasonEnd - 1}-${seasonEnd}.`
    : `Grille FFN ${gridSeason - 1}-${gridSeason}.`;
}

export function QualificationEmpty() {
  return (
    <p className="px-4 text-[0.9375rem] text-text-muted">
      Aucune grille nationale à portée cette saison ·{" "}
      <Link href="/qualifications" className="font-bold text-ink underline">
        Voir les grilles
      </Link>
    </p>
  );
}

/** « 2026-01-01 » → « 1er janvier 2026 » */
function frenchDate(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  const months = [
    "janvier",
    "février",
    "mars",
    "avril",
    "mai",
    "juin",
    "juillet",
    "août",
    "septembre",
    "octobre",
    "novembre",
    "décembre",
  ];
  return `${day === 1 ? "1er" : day} ${months[(month ?? 1) - 1]} ${year}`;
}

/** Un chiffre de l'aperçu : petit libellé au-dessus, temps en dessous */
function Figure({
  label,
  value,
  className = "",
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      <span className="truncate text-xs text-text-muted">{label}</span>
      <span className={`figure-s ${className}`}>{value}</span>
    </span>
  );
}

/**
 * Aperçu de la fiche : l'épreuve cible (voir targetQualification), en une case vers la page
 * des qualifications du nageur. Le championnat visé en titre, puis trois chiffres côte à côte :
 * son temps, celui de la grille, l'écart. Sans temps cette saison dans le bassin de la grille,
 * le record sert de référence.
 */
export function QualificationTarget({
  q,
  href,
}: {
  q: EventQualification;
  /** Page ouverte au toucher : les qualifications du nageur */
  href: string;
}) {
  const gap = q.qualified ? null : referenceGap(q);
  const shownCs = gap?.fromRecord ? q.recordCs : q.bestCs;
  // Écart à la grille : + en rouge s'il manque du temps, − en vert sous la grille
  const diffCs = q.qualified
    ? q.bestCs !== null
      ? q.bestCs - q.targetCs
      : null
    : (gap?.gapCs ?? null);
  const diff =
    diffCs === null
      ? { value: "—", className: "" }
      : diffCs > 0
        ? { value: `+${formatTime(diffCs)}`, className: "text-worse-text" }
        : { value: `−${formatTime(-diffCs)}`, className: "text-better-text" };
  return (
    <Link href={href} className={`mx-3 gap-3 ${cardClass(q.qualified ? "qualified" : "neutral")}`}>
      <span className="flex items-start justify-between gap-3">
        <span className="flex min-w-0 flex-col gap-1">
          <span className={ITEM_TITLE}>{q.gridName}</span>
          <span className="text-[0.8125rem] font-semibold text-text-secondary">{shortRace(q)}</span>
        </span>
        <span className="flex flex-col items-end justify-between gap-2 self-stretch">
          <span className={`eyebrow ${q.qualified ? "text-level-nat" : "text-signal-soon"}`}>
            {q.qualified ? "Qualifié" : "Objectif"}
          </span>
          {/* Bassin en sigle, encadré, comme sur les moments */}
          <PoolBadge size={q.poolSize} />
        </span>
      </span>
      <span className="grid grid-cols-3 gap-3 border-line-strong border-t pt-2.5">
        <Figure
          label={gap?.fromRecord ? "Record" : "Temps"}
          value={shownCs !== null ? formatTime(shownCs) : "—"}
        />
        <Figure label="Grille" value={formatTime(q.targetCs)} />
        <Figure label="Écart" value={diff.value} className={diff.className} />
      </span>
    </Link>
  );
}

interface GridGroup {
  id: string;
  name: string;
  season: number;
  poolSize: "25" | "50";
  items: EventQualification[];
}

/** Épreuves groupées par championnat ; les plus avancés devant (qualifications, puis écart) */
function groupByGrid(list: EventQualification[]): GridGroup[] {
  const byGrid = new Map<string, GridGroup>();
  for (const q of list) {
    const group = byGrid.get(q.gridId) ?? {
      id: q.gridId,
      name: q.gridName,
      season: q.gridSeason,
      poolSize: q.poolSize,
      items: [],
    };
    group.items.push(q);
    byGrid.set(q.gridId, group);
  }
  const qualified = (g: GridGroup) => qualifiedCount(g.items);
  const closest = (g: GridGroup) =>
    Math.min(
      ...g.items.map((q) =>
        q.qualified
          ? Number.POSITIVE_INFINITY
          : (referenceGap(q)?.gapCs ?? Number.POSITIVE_INFINITY),
      ),
    );
  return [...byGrid.values()].sort(
    (a, b) => qualified(b) - qualified(a) || closest(a) - closest(b),
  );
}

/**
 * Case d'une épreuve : qualifiée (verte, temps nagé), sinon temps de la grille et écart (au
 * record, marqué d'un astérisque, sans temps valable). L'objectif de la fiche, une seule case
 * par onglet, est en bleu.
 */
function EventCell({ q, target }: { q: EventQualification | undefined; target: boolean }) {
  if (!q) return <span className="bg-surface-sunken" />;
  const gap = q.qualified ? null : referenceGap(q);
  const near = gap !== null && gap.gapCs <= NEAR_GAP_CS;
  return (
    <span
      className={`flex min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 py-2 text-center ${
        q.qualified
          ? "bg-better-tint"
          : target
            ? "bg-signal-soon-tint"
            : near
              ? "bg-tile-strong"
              : "bg-tile"
      }`}
    >
      <span className="text-[0.75rem] leading-tight font-semibold tabular-nums">
        {formatTime(q.qualified ? q.bestCs : q.targetCs)}
      </span>
      <span
        className={`text-[0.6875rem] leading-tight tabular-nums ${
          q.qualified
            ? "font-extrabold text-better-text"
            : target
              ? "font-extrabold text-signal-soon"
              : near
                ? "font-bold"
                : "text-text-muted"
        }`}
      >
        {q.qualified
          ? "qualifié"
          : gap
            ? `${gap.gapCs > 0 ? "+" : "−"}${formatTime(Math.abs(gap.gapCs))}${gap.fromRecord ? "*" : ""}`
            : "–"}
      </span>
    </span>
  );
}

/**
 * Page complète : pour chaque championnat, une grille nage × distance de ses épreuves. Une case
 * qualifiée montre le temps nagé ; les autres, le temps de la grille et ce qui manque.
 */
export function QualificationGrids({
  list,
  since,
  validFrom,
  notes,
}: {
  list: EventQualification[];
  since: string;
  /** Début de la période où un temps compte (1er janvier pour les championnats de France) */
  validFrom: string;
  /** Note sous le tableau d'une grille, à la place de la saison de la grille FFN */
  notes?: Record<string, string>;
}) {
  const groups = groupByGrid(list);
  if (groups.length === 0) return <QualificationEmpty />;
  // L'objectif de la fiche, s'il reste à valider : une seule case en bleu
  const goal = targetQualification(list);
  const target = goal && !goal.qualified ? goal : null;
  return (
    <div className="flex flex-col gap-5">
      {groups.map((g) => {
        const distances = [...new Set(g.items.map((q) => q.distance))].sort((a, b) => a - b);
        const strokes = STROKES.filter((s) => g.items.some((q) => q.stroke === s));
        const find = (stroke: string, distance: number) =>
          g.items.find((q) => q.stroke === stroke && q.distance === distance);
        const count = qualifiedCount(g.items);
        return (
          <section key={g.id} className="flex flex-col gap-0.5">
            <ListRow
              href={`/qualifications/${g.id}`}
              title={g.name}
              meta={`Bassin de ${g.poolSize} m${count > 0 ? ` · ${count} qualif${count > 1 ? "s" : ""}` : ""}`}
            />
            <div
              className="grid gap-0.5"
              style={{ gridTemplateColumns: `2.5rem repeat(${distances.length}, minmax(0, 1fr))` }}
            >
              <span />
              {distances.map((d) => (
                <span key={d} className="eyebrow py-1.5 text-center">
                  {d}
                </span>
              ))}
              {strokes.map((s) => (
                <div key={s} className="contents">
                  <span className="eyebrow flex items-center pl-4">{strokeShort(s)}</span>
                  {distances.map((d) => (
                    <EventCell key={d} q={find(s, d)} target={find(s, d) === target} />
                  ))}
                </div>
              ))}
            </div>
            <p className="px-4 pt-1 text-xs text-text-muted">
              {notes?.[g.id] ?? seasonNote(g.season, since)}
              {g.items.some((q) => !q.qualified && referenceGap(q)?.fromRecord)
                ? ` * Écart au record : aucun temps valable (depuis le ${frenchDate(validFrom)}) dans ce bassin ; un record sous la grille (−) est à refaire.`
                : ""}
            </p>
          </section>
        );
      })}
    </div>
  );
}
