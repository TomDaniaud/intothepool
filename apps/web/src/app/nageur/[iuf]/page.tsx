import { getSwimmer, getSwimmerCompetitions, todayInParis } from "@intothepool/core";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FollowButton } from "@/components/follow-button";
import { displayName, formatDateRange, levelLabel } from "@/lib/format";
import { getDb } from "@/lib/server";

export const revalidate = 300;

// Aucune page générée au build : chacune l'est à la première visite, puis servie depuis le cache
// et régénérée au plus une fois par période de revalidation (protège la base et LiveFFN)
export function generateStaticParams() {
  return [];
}

// Fiches de nageurs (souvent mineurs) : jamais indexées par les moteurs de recherche
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function SwimmerPage({ params }: { params: Promise<{ iuf: string }> }) {
  const { iuf } = await params;
  if (!/^-?\d+$/.test(iuf)) notFound();
  const db = getDb();
  const swimmer = await getSwimmer(db, iuf);
  if (!swimmer) notFound();
  const competitions = await getSwimmerCompetitions(db, iuf);
  const today = todayInParis();
  const upcoming = competitions.filter(
    (c) => (c.endDate ?? c.startDate) >= today && c.status !== "frozen",
  );
  const past = competitions.filter((c) => !upcoming.includes(c));

  return (
    <main className="flex flex-col gap-8">
      <section>
        <h1 className="text-2xl font-semibold tracking-tight">
          {displayName(swimmer.lastName, swimmer.firstName)}
        </h1>
        <p className="text-neutral-600">
          {[swimmer.birthYear, swimmer.club?.name].filter(Boolean).join(" · ")}
        </p>
        {/* IUF négatif = nageur étranger sans historique FFN : pas de suivi */}
        {!iuf.startsWith("-") && (
          <div className="mt-3">
            <FollowButton iuf={iuf} />
          </div>
        )}
      </section>
      <Link
        href={`/nageur/${iuf}/progression`}
        className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900 hover:border-sky-400"
      >
        <span className="font-medium">Progression et records</span> · évolution des temps par
        épreuve (avec un compte)
      </Link>
      <CompetitionList
        title="En cours et à venir"
        iuf={iuf}
        items={upcoming}
        empty="Aucune compétition à venir."
      />
      <CompetitionList
        title="Terminées"
        iuf={iuf}
        items={past}
        empty="Aucune compétition passée référencée."
      />
    </main>
  );
}

function CompetitionList({
  title,
  iuf,
  items,
  empty,
}: {
  title: string;
  iuf: string;
  items: Awaited<ReturnType<typeof getSwimmerCompetitions>>;
  empty: string;
}) {
  return (
    <section>
      <h2 className="mb-3 text-lg font-semibold">{title}</h2>
      {items.length === 0 ? (
        <p className="text-sm text-neutral-500">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((c) => (
            <li key={c.id}>
              <Link
                href={`/nageur/${iuf}/${c.id}`}
                className="block rounded-xl border border-neutral-200 bg-white p-3 hover:border-sky-400"
              >
                <p className="font-medium">{c.location ?? c.name}</p>
                <p className="text-sm text-neutral-600">{c.name}</p>
                <p className="mt-1 text-xs text-neutral-500">
                  {levelLabel[c.level]} · {c.poolSize ? `${c.poolSize} m · ` : ""}
                  {formatDateRange(c.startDate, c.endDate)}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
