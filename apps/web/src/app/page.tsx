import { listCurrentCompetitions, todayInParis } from "@intothepool/core";
import { SwimmerSearch } from "@/components/swimmer-search";
import { formatDateRange, levelLabel } from "@/lib/format";
import { getDb } from "@/lib/server";

export const revalidate = 600;

/** La page d'accueil reste utilisable même si la base est indisponible (ex. build sans DATABASE_URL) */
async function loadCurrentCompetitions() {
  try {
    return await listCurrentCompetitions(getDb(), todayInParis());
  } catch {
    return [];
  }
}

export default async function Home() {
  const current = await loadCurrentCompetitions();

  return (
    <main className="flex flex-col gap-10">
      <section className="flex flex-col gap-4">
        <h1 className="text-balance text-3xl font-semibold tracking-tight">
          Suivre un nageur en compétition
        </h1>
        <p className="text-neutral-600">
          Engagements, séries et résultats, sans compte. Tapez au moins trois lettres du nom.
        </p>
        <SwimmerSearch />
      </section>

      {current.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-semibold">Compétitions en cours</h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {current.map((c) => (
              <li key={c.id} className="rounded-xl border border-neutral-200 bg-white p-3">
                <p className="font-medium">{c.location ?? c.name}</p>
                <p className="text-sm text-neutral-600">{c.name}</p>
                <p className="mt-1 text-xs text-neutral-500">
                  {levelLabel[c.level]} · {formatDateRange(c.startDate, c.endDate)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
