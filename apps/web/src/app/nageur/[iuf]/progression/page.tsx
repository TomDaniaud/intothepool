import { canAccess, getSwimmer, type StoredPerformance, seasonSummary } from "@intothepool/core";
import { formatPercent } from "@intothepool/studio";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import Link from "@/components/link";
import { ProgressionEvents } from "@/components/progression-events";
import { ToggleLinks } from "@/components/toggle";
import { buttonClass, Notice, PageHeader, PageTitle, Tile, Tiles } from "@/components/ui";
import { getViewer } from "@/lib/auth/server";
import { displayName, formatTime, shortRaceLabel } from "@/lib/format";
import { getDb } from "@/lib/server";
import { frenchStanding } from "@/lib/studio/french-standing";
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
      aside={
        // Une fois l'historique chargé : sans accès, la page explique déjà quoi faire
        tabs ? (
          <Link
            href={`/studio/${iuf}`}
            className="flex min-h-8 items-center text-[0.8125rem] font-semibold text-on-ink"
          >
            Studio d'analyse ›
          </Link>
        ) : undefined
      }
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
  const { history, since, events, toEvent } = data;
  const summary = seasonSummary(events, since);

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
        tiles={
          <SeasonTiles
            summary={summary}
            rank={
              <FrenchRank
                swimmer={swimmer}
                performances={history.performances}
                spe={summary.bestPerformance}
              />
            }
          />
        }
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
 * Bilan en trois cases : place en France sur la spécialité, la spécialité (temps et points
 * FFN de la course la mieux cotée de la saison), courses nagées cette saison et depuis toujours
 */
function SeasonTiles({
  summary,
  rank,
}: {
  summary: ReturnType<typeof seasonSummary>;
  rank: ReactNode;
}) {
  const spe = summary.bestPerformance;
  return (
    <Tiles columns="repeat(3, minmax(0, 1fr))">
      {/* Lu à part : le classement peut demander une lecture d'Extranat */}
      <Suspense
        fallback={
          <Tile wrap className="bg-ink-raised" big="…" small="place française sur sa spécialité" />
        }
      >
        {rank}
      </Suspense>
      <Tile
        wrap
        className="bg-ink-raised-2"
        big={spe ? formatTime(spe.timeCs) : "—"}
        small={
          spe
            ? `spé · ${shortRaceLabel(spe)} ${spe.poolSize} m · ${spe.points} pts`
            : "spécialité de la saison"
        }
      />
      <Tile
        wrap
        className="bg-ink-raised-3"
        big={String(summary.racesSwum)}
        small={`courses cette saison · ${summary.racesTotal} au total`}
      />
    </Tiles>
  );
}

/** Place parmi les Français du même âge sur la spécialité, saison de classement en cours */
async function FrenchRank({
  swimmer,
  performances,
  spe,
}: {
  swimmer: Swimmer;
  performances: StoredPerformance[];
  spe: ReturnType<typeof seasonSummary>["bestPerformance"];
}) {
  const place = spe ? await frenchStanding(swimmer, performances, spe).catch(() => null) : null;
  return (
    <Tile
      wrap
      className="bg-ink-raised"
      big={
        !place
          ? "—"
          : place.rank === null
            ? `> ${Math.floor(place.topPercent)} %`
            : `${place.rank}${place.rank > 1 ? "e" : swimmer.gender === "F" ? "re" : "er"}`
      }
      small={
        !place
          ? "place française sur sa spécialité"
          : place.rank === null
            ? `au-delà des 100 premiers Français${place.sameAge ? " de son âge" : ""}`
            : `sur ${place.total}${place.sameAge ? " à son âge" : ""} · top ${formatPercent(place.topPercent)} % sur sa spé`
      }
    />
  );
}
