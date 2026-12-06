import { type CompetitionPhase, listUpcomingCompetitions, todayInParis } from "@intothepool/core";
import type { Metadata } from "next";
import { FollowedLive } from "@/components/followed-live";
import { SiteSearch } from "@/components/site-search";
import { type BadgeTone, CompetitionTile, SectionTitle } from "@/components/ui";
import { FOLLOWED_ROWS_SCRIPT } from "@/lib/followed-rows";
import { formatShortRange } from "@/lib/format";
import { keywords } from "@/lib/seo";
import { getDb } from "@/lib/server";

export const revalidate = 600;
export const metadata: Metadata = {
  alternates: { canonical: "/" },
  keywords: keywords("programme compétition natation", "qui nage aujourd'hui"),
};

/** La page d'accueil reste utilisable même si la base est indisponible (ex. build sans DATABASE_URL) */
async function loadCompetitions() {
  try {
    return await listUpcomingCompetitions(getDb(), todayInParis());
  } catch {
    return [];
  }
}

// Compétition ouverte : pas de sigle, c'est le cas courant
const BADGES: Record<CompetitionPhase, { tone: BadgeTone; label: string } | undefined> = {
  live: { tone: "open", label: "Ouverte" },
  published: { tone: "published", label: "Publié" },
  soon: { tone: "soon", label: "Bientôt" },
};

export default async function Home() {
  // Ordre de LiveFFN : niveau, puis lieu
  const competitions = await loadCompetitions();
  const live = competitions.filter((c) => c.phase === "live").length;

  return (
    <main>
      <header
        id="recherche"
        className="flex scroll-mt-14 flex-col gap-4 bg-ink bg-[linear-gradient(180deg,var(--color-ink)_0%,#1a3763_100%)] px-4 pt-4 pb-6 text-on-ink"
      >
        <h1 className="display-l mt-1 uppercase">
          Qui nage
          <br />
          aujourd'hui ?
        </h1>
        <SiteSearch />
      </header>

      {/* Place de « Mes nageurs » réservée avant l'affichage, d'après la dernière visite */}
      <script
        // biome-ignore lint/security/noDangerouslySetInnerHtml: script fixe, sans donnée externe
        dangerouslySetInnerHTML={{ __html: FOLLOWED_ROWS_SCRIPT }}
      />
      <FollowedLive today={todayInParis()} />

      {competitions.length > 0 && (
        <section>
          <SectionTitle aside={`${live} en cours · ${competitions.length - live} à venir`}>
            Compétitions
          </SectionTitle>
          <div className="grid grid-cols-2 gap-1.5 px-3 pb-6">
            {competitions.map((c) => (
              <CompetitionTile
                key={c.id}
                href={`/competition/${c.id}`}
                level={c.level}
                pool={c.poolSize}
                title={c.location ?? c.name}
                subtitle={c.name}
                dates={formatShortRange(c.startDate, c.endDate)}
                badge={BADGES[c.phase]}
              />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
