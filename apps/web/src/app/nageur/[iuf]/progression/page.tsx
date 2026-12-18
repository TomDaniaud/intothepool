import {
  canAccess,
  computeProgression,
  consumeRateLimit,
  type EventQualification,
  getSwimmer,
  getSwimmerHistory,
  getSwimmerRaces,
  personalRecords,
  qualificationStatus,
  referenceGap,
  seasonStart,
  seasonSummary,
  seasonTimes,
  targetQualification,
  todayInParis,
} from "@intothepool/core";
import { isFfnError } from "@intothepool/ffn";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import Link from "@/components/link";
import { type ProgressionEvent, ProgressionEvents } from "@/components/progression-events";
import { ToggleLinks } from "@/components/toggle";
import { buttonClass, Notice, PageHeader, PageTitle, Tile, Tiles } from "@/components/ui";
import { getViewer } from "@/lib/auth/server";
import { displayName, formatTime, shortRaceLabel } from "@/lib/format";
import { getQualificationGrids } from "@/lib/qualification-grids";
import { getDb, getFfn } from "@/lib/server";
import { swimmerMetadata } from "../meta";

// Page personnelle (session) : jamais mise en cache ni indexée
export const dynamic = "force-dynamic";
// Fiches de nageurs (souvent mineurs) : jamais indexées ; titre et aperçu du lien, voir meta.ts
export async function generateMetadata({
  params,
}: {
  params: Promise<{ iuf: string }>;
}): Promise<Metadata> {
  return swimmerMetadata((await params).iuf, "progression");
}

type Swimmer = NonNullable<Awaited<ReturnType<typeof getSwimmer>>>;

/** En-tête de la page : bilan de la saison en cases et choix du bassin, une fois l'historique lu */
function Header({
  iuf,
  swimmer,
  tiles,
  tabs,
}: {
  iuf: string;
  swimmer: Swimmer;
  tiles?: ReactNode;
  tabs?: ReactNode;
}) {
  return (
    <PageHeader
      back={{ href: `/nageur/${iuf}`, label: displayName(swimmer.lastName, swimmer.firstName) }}
      tiles={tiles}
      tabs={tabs}
    >
      <PageTitle sub={<>Records et évolution des temps de chaque épreuve, d'après la FFN.</>}>
        Progression
      </PageTitle>
    </PageHeader>
  );
}

export default async function ProgressionPage({
  params,
  searchParams,
}: {
  params: Promise<{ iuf: string }>;
  searchParams: Promise<{ bassin?: string }>;
}) {
  const { iuf } = await params;
  const requested = (await searchParams).bassin;
  const pool = requested === "25" || requested === "50" ? requested : null;
  if (!/^\d+$/.test(iuf)) notFound();
  const swimmer = await getSwimmer(getDb(), iuf);
  if (!swimmer) notFound();
  const { user, viewer } = await getViewer();

  if (!user || !canAccess("premium", viewer)) {
    return (
      <main>
        <Header iuf={iuf} swimmer={swimmer} />
        {!user ? (
          <div className="flex flex-col gap-3 px-4 pt-5 text-[0.9375rem] text-text-secondary">
            Les analyses sont réservées aux comptes.{" "}
            <Link className={buttonClass()} href={`/connexion?suite=/nageur/${iuf}/progression`}>
              Se connecter ou créer un compte
            </Link>
          </div>
        ) : (
          <Notice>Cette analyse fait partie de l'offre premium.</Notice>
        )}
      </main>
    );
  }

  return (
    <main>
      <Suspense
        fallback={
          <>
            <Header iuf={iuf} swimmer={swimmer} />
            <Notice>Récupération de l'historique sur Extranat… (quelques secondes)</Notice>
          </>
        }
      >
        <Progression iuf={iuf} swimmer={swimmer} userId={user.id} pool={pool} />
      </Suspense>
    </main>
  );
}

async function Progression({
  iuf,
  swimmer,
  userId,
  pool: requested,
}: {
  iuf: string;
  swimmer: Swimmer;
  userId: string;
  /** Bassin choisi dans l'adresse (?bassin=25|50) ; sinon celui le plus nagé récemment */
  pool: "25" | "50" | null;
}) {
  const header = <Header iuf={iuf} swimmer={swimmer} />;
  // Chaque consultation peut déclencher 2 requêtes Extranat : limite par compte
  const limit = await consumeRateLimit(getDb(), `user:${userId}`, [
    { name: "history-min", limit: 10, windowSeconds: 60 },
    { name: "history-day", limit: 150, windowSeconds: 86_400 },
  ]).catch(() => ({ allowed: true, retryAfterSeconds: 0 }));
  if (!limit.allowed) {
    return (
      <>
        {header}
        <Notice tone="warning">
          Beaucoup de consultations d'affilée : réessayez dans une minute.
        </Notice>
      </>
    );
  }

  let history: Awaited<ReturnType<typeof getSwimmerHistory>>;
  try {
    history = await getSwimmerHistory({ db: getDb(), extranat: getFfn().extranat }, iuf);
  } catch (error) {
    const message =
      isFfnError(error) && error.code === "NOT_FOUND"
        ? "Aucun historique trouvé sur Extranat pour ce nageur."
        : "Extranat est momentanément indisponible. Réessayez dans quelques minutes.";
    return (
      <>
        {header}
        <Notice tone="warning">{message}</Notice>
      </>
    );
  }

  const today = todayInParis();
  const since = seasonStart(today);
  const events = computeProgression(history.performances, today);
  if (events.length === 0)
    return (
      <>
        {header}
        <Notice>Aucune performance individuelle enregistrée.</Notice>
      </>
    );

  // Records : historique Extranat complété par les courses en base (plus récentes parfois)
  const [races, grids] = await Promise.all([
    getSwimmerRaces(getDb(), iuf).catch(() => []),
    getQualificationGrids().catch(() => []),
  ]);
  const records = personalRecords(races, history.performances);
  // Même calcul que la page Qualifications (temps de la saison face aux grilles nationales)
  const qualifications = qualificationStatus(
    grids,
    swimmer,
    seasonTimes(races, history.performances),
    since,
  );
  const summary = seasonSummary(events, since);

  // Bassin montré : celui demandé, sinon celui de la course la plus récente
  const latest = [...events].sort((a, b) => b.lastDate.localeCompare(a.lastDate))[0];
  const pool = requested ?? latest?.poolSize ?? "25";
  const list: ProgressionEvent[] = events
    .filter((e) => e.poolSize === pool)
    .map((e) => {
      const record = records.find(
        (r) => r.poolSize === e.poolSize && r.stroke === e.stroke && r.distance === e.distance,
      );
      return {
        distance: e.distance,
        stroke: e.stroke,
        poolSize: e.poolSize,
        count: e.count,
        record: record
          ? { timeCs: record.timeCs, date: record.date, place: record.place }
          : { timeCs: e.personalBest.timeCs, date: e.personalBest.date, place: null },
        yearImprovementCs: e.yearImprovementCs,
        points: e.points.map((p) => ({
          date: p.date,
          timeCs: p.timeCs,
          personalBest: p.personalBest,
          city: p.city,
        })),
        target: eventTarget(qualifications, e),
      };
    });
  const href = (p: "25" | "50") => `/nageur/${iuf}/progression?bassin=${p}`;

  return (
    <>
      <Header
        iuf={iuf}
        swimmer={swimmer}
        tiles={<SeasonTiles summary={summary} qualifications={qualifications} swimmer={swimmer} />}
        tabs={
          <ToggleLinks
            deep
            label="Bassin"
            options={[
              { href: href("25"), label: "25 m", active: pool === "25" },
              { href: href("50"), label: "50 m", active: pool === "50" },
            ]}
          />
        }
      />
      {list.length === 0 ? (
        <p className="px-4 pt-5 text-[0.9375rem] text-text-muted">
          Aucune course en bassin de {pool} m dans l'historique FFN.
        </p>
      ) : (
        <ProgressionEvents events={list} />
      )}
      <p className="px-4 pt-4 pb-6 text-xs text-text-muted">
        Historique FFN (Extranat) mis à jour le {history.syncedAt.toLocaleDateString("fr-FR")} ·{" "}
        {history.performances.length} performances individuelles.
      </p>
    </>
  );
}

/**
 * Grille tracée sur le graphique d'une épreuve : la plus proche encore à valider, sinon la plus
 * exigeante déjà validée. Aucune si l'épreuve n'a pas de grille dans ce bassin.
 */
function eventTarget(
  list: EventQualification[],
  e: { distance: number; stroke: string; poolSize: "25" | "50" },
): ProgressionEvent["target"] {
  const same = list.filter(
    (q) => q.distance === e.distance && q.stroke === e.stroke && q.poolSize === e.poolSize,
  );
  const ahead = same
    .filter((q) => !q.qualified && (referenceGap(q)?.gapCs ?? 0) > 0)
    .sort((a, b) => b.targetCs - a.targetCs)[0];
  const done = same.filter((q) => q.qualified).sort((a, b) => a.targetCs - b.targetCs)[0];
  const q = ahead ?? done;
  return q ? { label: q.gridName, timeCs: q.targetCs } : null;
}

/** Bilan de la saison, en trois cases : records battus, meilleure course, qualification visée */
function SeasonTiles({
  summary,
  qualifications,
  swimmer,
}: {
  summary: ReturnType<typeof seasonSummary>;
  qualifications: EventQualification[];
  swimmer: Swimmer;
}) {
  const best = summary.bestPerformance;
  const target = targetQualification(qualifications);
  const gap = target && !target.qualified ? referenceGap(target) : null;
  return (
    <Tiles columns="repeat(3, minmax(0, 1fr))">
      <Tile
        wrap
        className="bg-ink-raised"
        big={summary.recordsBeaten}
        small={summary.recordsBeaten > 1 ? "records battus" : "record battu"}
      />
      <Tile
        wrap
        className="bg-ink-raised-2"
        big={best ? best.points : "—"}
        small={best ? `pts · ${shortRaceLabel(best)} ${best.poolSize} m` : "meilleure perf"}
      />
      <Tile
        wrap
        className="bg-ink-raised-3"
        big={
          !target
            ? "—"
            : target.qualified
              ? swimmer.gender === "F"
                ? "Qualifiée"
                : "Qualifié"
              : gap
                ? `${gap.gapCs > 0 ? "+" : "−"}${formatTime(Math.abs(gap.gapCs))}`
                : "—"
        }
        small={target ? `${shortRaceLabel(target)} · ${target.gridName}` : "qualification"}
      />
    </Tiles>
  );
}
