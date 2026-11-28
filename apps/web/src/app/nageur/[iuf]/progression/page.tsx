import {
  canAccess,
  computeProgression,
  consumeRateLimit,
  type EventProgression,
  getSwimmer,
  getSwimmerHistory,
  todayInParis,
} from "@intothepool/core";
import { isFfnError } from "@intothepool/ffn";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Sparkline } from "@/components/sparkline";
import { getViewer } from "@/lib/auth/server";
import { displayName, formatIsoDate, formatTime } from "@/lib/format";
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
    <main className="flex flex-col gap-6">
      <nav className="text-sm">
        <Link href={`/nageur/${iuf}`} className="text-sky-700 hover:underline">
          ← {displayName(swimmer.lastName, swimmer.firstName)}
        </Link>
      </nav>
      <section>
        <h1 className="text-2xl font-semibold tracking-tight">Progression</h1>
        <p className="text-neutral-600">
          Records et évolution des temps par épreuve, d'après l'historique FFN.
        </p>
      </section>

      {!user ? (
        <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-950">
          Les analyses sont réservées aux comptes.{" "}
          <Link
            className="font-medium underline"
            href={`/connexion?suite=/nageur/${iuf}/progression`}
          >
            Se connecter ou créer un compte
          </Link>
        </div>
      ) : !canAccess("premium", viewer) ? (
        <p className="text-neutral-600">Cette analyse fait partie de l'offre premium.</p>
      ) : (
        <Suspense
          fallback={
            <p className="text-sm text-neutral-500">
              Récupération de l'historique sur Extranat… (quelques secondes)
            </p>
          }
        >
          <Progression iuf={iuf} userId={user.id} />
        </Suspense>
      )}
    </main>
  );
}

async function Progression({ iuf, userId }: { iuf: string; userId: string }) {
  // Chaque consultation peut déclencher 2 requêtes Extranat : limite par compte
  const limit = await consumeRateLimit(getDb(), `user:${userId}`, [
    { name: "history-min", limit: 10, windowSeconds: 60 },
    { name: "history-day", limit: 150, windowSeconds: 86_400 },
  ]).catch(() => ({ allowed: true, retryAfterSeconds: 0 }));
  if (!limit.allowed) {
    return (
      <p className="text-sm text-amber-800">
        Beaucoup de consultations d'affilée : réessayez dans une minute.
      </p>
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
      <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
        {message}
      </p>
    );
  }

  const events = computeProgression(history.performances, todayInParis());
  if (events.length === 0)
    return <p className="text-neutral-600">Aucune performance individuelle enregistrée.</p>;

  return (
    <div className="flex flex-col gap-8">
      {(["25", "50"] as const).map((pool) => {
        const list = events.filter((e) => e.poolSize === pool);
        if (list.length === 0) return null;
        return (
          <section key={pool}>
            <h2 className="mb-3 text-lg font-semibold">Bassin de {pool} m</h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {list.map((e) => (
                <EventCard key={`${e.stroke}-${e.distance}`} event={e} />
              ))}
            </ul>
          </section>
        );
      })}
      <p className="text-xs text-neutral-500">
        Historique FFN (Extranat) mis à jour le {history.syncedAt.toLocaleDateString("fr-FR")} ·{" "}
        {history.performances.length} performances individuelles.
      </p>
    </div>
  );
}

function EventCard({ event: e }: { event: EventProgression }) {
  const progress = e.yearImprovementCs;
  return (
    <li className="rounded-xl border border-neutral-200 bg-white p-3">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-medium">
          {e.distance} {STROKES[e.stroke] ?? e.stroke}
        </p>
        <p className="font-semibold tabular-nums">{formatTime(e.personalBest.timeCs)}</p>
      </div>
      <p className="text-xs text-neutral-500">
        Record le {formatIsoDate(e.personalBest.date)} · {e.count} course{e.count > 1 ? "s" : ""}
      </p>
      <Sparkline points={e.points} />
      <p className="text-xs">
        {progress === null ? (
          <span className="text-neutral-500">Pas de comparaison sur 12 mois.</span>
        ) : progress > 0 ? (
          <span className="text-emerald-700">−{formatTime(progress)} sur 12 mois</span>
        ) : (
          <span className="text-neutral-600">
            Pas de progrès sur 12 mois (+{formatTime(-progress)})
          </span>
        )}
        {e.lastYear && e.lastYear.gapToPbCs > 0 && (
          <span className="text-neutral-500">
            {" "}
            · meilleur de l'année à {formatTime(e.lastYear.gapToPbCs)} du record
          </span>
        )}
      </p>
    </li>
  );
}
