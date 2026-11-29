import { listCurrentCompetitions, todayInParis } from "@intothepool/core";
import { liveffnUrls } from "@intothepool/ffn";
import { SwimmerSearch } from "@/components/swimmer-search";
import { CompetitionTile, SectionTitle } from "@/components/ui";
import { formatShortRange } from "@/lib/format";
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
  // Grille de 2 colonnes : un nombre pair de tuiles, au plus 12
  const even = current.length > 1 ? current.length - (current.length % 2) : current.length;
  const shown = current.slice(0, Math.min(12, even));

  return (
    <main>
      <header className="flex flex-col gap-4 bg-ink px-4 pt-4 pb-7 text-on-ink">
        <span className="font-display text-lg font-extrabold uppercase tracking-wider">
          Intothepool
        </span>
        <h1 className="display-l mt-1 uppercase">
          Qui nage
          <br />
          aujourd'hui ?
        </h1>
        <SwimmerSearch />
      </header>

      {shown.length > 0 && (
        <section>
          <SectionTitle aside={`${current.length} compétition${current.length > 1 ? "s" : ""}`}>
            En cours
          </SectionTitle>
          <div className="grid grid-cols-2 gap-0.5">
            {shown.map((c) => (
              <CompetitionTile
                key={c.id}
                href={liveffnUrls.programme(c.id)}
                level={c.level}
                pool={null}
                title={c.location ?? c.name}
                subtitle={c.name}
                dates={formatShortRange(c.startDate, c.endDate)}
              />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
