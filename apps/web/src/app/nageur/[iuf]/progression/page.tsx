import {
  canAccess,
  computeProgression,
  consumeRateLimit,
  type EventProgression,
  type EventQualification,
  getSwimmer,
  getSwimmerHistory,
  getSwimmerRaces,
  type PersonalRecord,
  personalRecords,
  qualificationStatus,
  seasonStart,
  seasonTimes,
  todayInParis,
} from "@intothepool/core";
import { isFfnError } from "@intothepool/ffn";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Sparkline } from "@/components/sparkline";
import { Notice, PageHeader, SectionTitle } from "@/components/ui";
import { getViewer } from "@/lib/auth/server";
import { displayName, formatIsoDate, formatTime } from "@/lib/format";
import { getQualificationGrids } from "@/lib/qualification-grids";
import { getDb, getFfn } from "@/lib/server";

// Page personnelle (session) : jamais mise en cache ni indexée
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Progression", robots: { index: false, follow: false } };

const STROKES: Record<string, string> = {
  NL: "NL",
  DOS: "Dos",
  BRASSE: "Brasse",
  PAP: "Pap",
  "4N": "4 Nages",
};

export default async function ProgressionPage({ params }: { params: Promise<{ iuf: string }> }) {
  const { iuf } = await params;
  if (!/^\d+$/.test(iuf)) notFound();
  const swimmer = await getSwimmer(getDb(), iuf);
  if (!swimmer) notFound();
  const { user, viewer } = await getViewer();

  return (
    <main>
      <PageHeader
        back={{ href: `/nageur/${iuf}`, label: displayName(swimmer.lastName, swimmer.firstName) }}
      >
        <h1 className="display-l mt-1 uppercase">Progression</h1>
        <p className="text-[0.9375rem] text-on-ink-secondary">
          Records personnels par bassin, avec la date et le lieu, et évolution des temps par
          épreuve.
        </p>
      </PageHeader>

      {!user ? (
        <div className="flex flex-col gap-3 px-4 pt-5 text-[0.9375rem] text-text-secondary">
          Les analyses sont réservées aux comptes.{" "}
          <Link
            className="flex min-h-12 items-center justify-center bg-ink px-4 font-bold text-on-ink"
            href={`/connexion?suite=/nageur/${iuf}/progression`}
          >
            Se connecter ou créer un compte
          </Link>
        </div>
      ) : !canAccess("premium", viewer) ? (
        <Notice>Cette analyse fait partie de l'offre premium.</Notice>
      ) : (
        <Suspense
          fallback={<Notice>Récupération de l'historique sur Extranat… (quelques secondes)</Notice>}
        >
          <Progression
            iuf={iuf}
            userId={user.id}
            swimmer={{ gender: swimmer.gender, birthYear: swimmer.birthYear }}
          />
        </Suspense>
      )}
    </main>
  );
}

async function Progression({
  iuf,
  userId,
  swimmer,
}: {
  iuf: string;
  userId: string;
  swimmer: { gender: string | null; birthYear: number | null };
}) {
  // Chaque consultation peut déclencher 2 requêtes Extranat : limite par compte
  const limit = await consumeRateLimit(getDb(), `user:${userId}`, [
    { name: "history-min", limit: 10, windowSeconds: 60 },
    { name: "history-day", limit: 150, windowSeconds: 86_400 },
  ]).catch(() => ({ allowed: true, retryAfterSeconds: 0 }));
  if (!limit.allowed) {
    return (
      <Notice tone="warning">
        Beaucoup de consultations d'affilée : réessayez dans une minute.
      </Notice>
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
    return <Notice tone="warning">{message}</Notice>;
  }

  const events = computeProgression(history.performances, todayInParis());
  // Records : historique Extranat complété par les courses en base (plus récentes parfois)
  const races = await getSwimmerRaces(getDb(), iuf).catch(() => []);
  const records = personalRecords(races, history.performances);
  const qualifications = qualificationStatus(
    await getQualificationGrids(),
    swimmer,
    seasonTimes(races, history.performances),
    seasonStart(todayInParis()),
  );
  const recordOf = (e: EventProgression) =>
    records.find(
      (r) => r.poolSize === e.poolSize && r.stroke === e.stroke && r.distance === e.distance,
    );
  if (events.length === 0) return <Notice>Aucune performance individuelle enregistrée.</Notice>;

  return (
    <div className="flex flex-col">
      <Qualifications list={qualifications} />
      {(["25", "50"] as const).map((pool) => {
        const list = events.filter((e) => e.poolSize === pool);
        if (list.length === 0) return null;
        return (
          <section key={pool}>
            <SectionTitle>Bassin de {pool} m</SectionTitle>
            <ul className="flex flex-col">
              {list.map((e) => (
                <EventCard
                  key={`${e.stroke}-${e.distance}`}
                  event={e}
                  record={recordOf(e)}
                  iuf={iuf}
                />
              ))}
            </ul>
          </section>
        );
      })}
      <p className="px-4 pt-4 text-xs text-text-muted">
        Historique FFN (Extranat) mis à jour le {history.syncedAt.toLocaleDateString("fr-FR")} ·{" "}
        {history.performances.length} performances individuelles.
      </p>
    </div>
  );
}

function EventCard({
  event: e,
  record,
  iuf,
}: {
  event: EventProgression;
  record: PersonalRecord | undefined;
  iuf: string;
}) {
  const progress = e.yearImprovementCs;
  const best = record ?? {
    timeCs: e.personalBest.timeCs,
    date: e.personalBest.date,
    place: null,
    competitionId: null,
  };
  return (
    <li className="flex flex-col gap-1 border-b border-line px-4 py-3">
      <div className="flex items-baseline justify-between gap-3">
        <p className="display-xs uppercase">
          {e.distance} {STROKES[e.stroke] ?? e.stroke}
        </p>
        <p className="display-s">{formatTime(best.timeCs)}</p>
      </div>
      <p className="text-xs text-text-muted">
        Record le {formatIsoDate(best.date)}
        {best.place ? (
          <>
            {" à "}
            {best.competitionId ? (
              <Link href={`/nageur/${iuf}/${best.competitionId}`} className="underline">
                {best.place}
              </Link>
            ) : (
              best.place
            )}
          </>
        ) : null}{" "}
        · {e.count} course{e.count > 1 ? "s" : ""}
      </p>
      <Sparkline points={e.points} />
      <p className="text-xs">
        {progress === null ? (
          <span className="text-text-muted">Pas de comparaison sur 12 mois.</span>
        ) : progress > 0 ? (
          <span className="font-bold">−{formatTime(progress)} sur 12 mois</span>
        ) : (
          <span className="text-text-secondary">
            Pas de progrès sur 12 mois (+{formatTime(-progress)})
          </span>
        )}
        {e.lastYear && e.lastYear.gapToPbCs > 0 && (
          <span className="text-text-muted">
            {" "}
            · meilleur de l'année à {formatTime(e.lastYear.gapToPbCs)} du record
          </span>
        )}
      </p>
    </li>
  );
}

/** Écart affiché tant que la qualification n'est pas obtenue (au-delà, trop loin pour compter) */
const NEAR_GAP_CS = 300;

/**
 * Qualifications de la saison : par championnat, les épreuves obtenues et celles où il manque
 * peu (moins de 3 secondes), d'après les grilles nationales de la FFN.
 */
function Qualifications({ list }: { list: EventQualification[] }) {
  const byGrid = new Map<string, EventQualification[]>();
  for (const q of list) {
    if (!q.qualified && (q.gapCs === null || q.gapCs > NEAR_GAP_CS)) continue;
    byGrid.set(q.gridName, [...(byGrid.get(q.gridName) ?? []), q]);
  }
  return (
    <section>
      <SectionTitle
        aside={
          <Link href="/qualifications" className="underline">
            Grilles
          </Link>
        }
      >
        Qualifications
      </SectionTitle>
      {byGrid.size === 0 ? (
        <p className="px-4 pb-2 text-[0.9375rem] text-text-muted">
          Pas encore de temps proche d'une grille nationale cette saison.
        </p>
      ) : (
        <ul className="flex flex-col">
          {[...byGrid].map(([name, items]) => (
            <li key={name} className="flex flex-col gap-1.5 border-b border-line px-4 py-3">
              <span className="display-xs uppercase">{name}</span>
              <ul className="flex flex-col gap-1">
                {items
                  .sort(
                    (a, b) =>
                      Number(b.qualified) - Number(a.qualified) || (a.gapCs ?? 0) - (b.gapCs ?? 0),
                  )
                  .map((q) => (
                    <li
                      key={`${q.stroke}-${q.distance}`}
                      className="flex items-baseline justify-between gap-3 text-[0.875rem]"
                    >
                      <span className={q.qualified ? "font-bold" : "text-text-secondary"}>
                        {q.distance} {STROKES[q.stroke] ?? q.stroke} · {q.poolSize} m
                      </span>
                      <span className="text-right">
                        {q.qualified ? (
                          <span className="font-extrabold text-better-text">
                            Qualifié en {formatTime(q.bestCs)}
                          </span>
                        ) : (
                          <span>
                            <span className="font-bold">{formatTime(q.bestCs)}</span>
                            <span className="text-text-muted">
                              {" "}
                              · grille {formatTime(q.targetCs)} · manque {formatTime(q.gapCs)}
                            </span>
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
