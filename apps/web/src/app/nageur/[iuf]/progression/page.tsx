import { canAccess, getSwimmer, seasonSummary } from "@intothepool/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import Link from "@/components/link";
import { ProgressionEvents } from "@/components/progression-events";
import { ToggleLinks } from "@/components/toggle";
import { buttonClass, Notice, PageHeader, PageTitle, Tile, Tiles } from "@/components/ui";
import { getViewer } from "@/lib/auth/server";
import { ageLabel, displayName, shortRaceLabel } from "@/lib/format";
import { getDb } from "@/lib/server";
import { swimmerMetadata } from "../meta";
import { loadProgression, type Swimmer } from "./data";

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
  searchParams: Promise<{ bassin?: string; epreuve?: string }>;
}) {
  const { iuf } = await params;
  const { bassin: requested, epreuve } = await searchParams;
  // Épreuve à ouvrir à l'arrivée (« NL-100 »), depuis l'aperçu de la fiche nageur
  const openEvent = epreuve && /^[A-Z0-9]+-\d{2,4}$/.test(epreuve) ? epreuve : null;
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
        <Progression
          iuf={iuf}
          swimmer={swimmer}
          userId={user.id}
          pool={pool}
          openEvent={openEvent}
        />
      </Suspense>
    </main>
  );
}

async function Progression({
  iuf,
  swimmer,
  userId,
  pool: requested,
  openEvent,
}: {
  iuf: string;
  swimmer: Swimmer;
  userId: string;
  /** Bassin choisi dans l'adresse (?bassin=25|50) ; sinon celui le plus nagé récemment */
  pool: "25" | "50" | null;
  openEvent: string | null;
}) {
  const data = await loadProgression(iuf, swimmer, userId);
  if ("error" in data)
    return (
      <>
        <Header iuf={iuf} swimmer={swimmer} />
        <Notice tone={data.tone}>{data.error}</Notice>
      </>
    );
  const { history, today, since, events, toEvent } = data;
  const summary = seasonSummary(events, since, today);

  // Bassin montré : celui demandé, sinon celui de la course la plus récente
  const latest = [...events].sort((a, b) => b.lastDate.localeCompare(a.lastDate))[0];
  const pool = requested ?? latest?.poolSize ?? "25";
  const list = events.filter((e) => e.poolSize === pool).map(toEvent);
  const href = (p: "25" | "50") => `/nageur/${iuf}/progression?bassin=${p}`;

  return (
    <>
      <Header
        iuf={iuf}
        swimmer={swimmer}
        tiles={<SeasonTiles summary={summary} today={today} />}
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
        <Notice>Aucune course en bassin de {pool} m dans l'historique FFN.</Notice>
      ) : (
        <ProgressionEvents iuf={iuf} events={list} initialOpen={openEvent} />
      )}
      <p className="px-4 pt-4 pb-6 text-xs text-text-muted">
        Historique FFN (Extranat) mis à jour le {history.syncedAt.toLocaleDateString("fr-FR")} ·{" "}
        {history.performances.length} performances individuelles.
      </p>
    </>
  );
}

/**
 * Bilan en trois cases : rang français sur la spécialité (à venir, points FFN en attendant),
 * points FFN gagnés sur 12 mois, temps écoulé depuis le dernier record
 */
function SeasonTiles({
  summary,
  today,
}: {
  summary: ReturnType<typeof seasonSummary>;
  today: string;
}) {
  const best = summary.bestPerformance;
  const trend = summary.pointsTrend;
  const gain = trend && trend.previous !== null ? trend.points - trend.previous : null;
  const record = summary.lastRecord;
  return (
    <Tiles columns="repeat(3, minmax(0, 1fr))">
      <Tile
        wrap
        className="bg-ink-raised"
        // Rang français sur sa spécialité (top n %) : pas encore calculé, annoncé « À venir » ;
        // en petit, les points FFN de sa meilleure course de la saison
        big="À venir"
        small={
          best
            ? `top français · ${best.points} pts · ${shortRaceLabel(best)} ${best.poolSize} m`
            : "top français sur sa spécialité"
        }
      />
      <Tile
        wrap
        className="bg-ink-raised-2"
        // Points FFN gagnés en un an (meilleure cote des 12 derniers mois contre celle d'avant) ;
        // sans course l'année d'avant, la cote seule
        bigClassName={`display-m ${gain === null || gain === 0 ? "" : gain > 0 ? "text-better" : "text-worse"}`}
        big={
          !trend
            ? "—"
            : gain === null
              ? `${trend.points} pts`
              : `${gain > 0 ? "+" : gain < 0 ? "−" : ""}${Math.abs(gain)} pts`
        }
        // La cote elle-même est dans la première case : ici seulement son évolution
        small="points FFN sur 12 mois"
      />
      <Tile
        wrap
        className="bg-ink-raised-3"
        big={record ? ageLabel(record.date, today) : "—"}
        small={
          record
            ? `depuis le dernier record · ${shortRaceLabel(record)} ${record.poolSize} m`
            : "dernier record"
        }
      />
    </Tiles>
  );
}
