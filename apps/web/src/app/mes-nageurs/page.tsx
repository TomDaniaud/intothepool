import { listFollowedSwimmers, MAX_FOLLOWS_PER_USER, todayInParis } from "@intothepool/core";
import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/server";
import { displayName, formatDateRange } from "@/lib/format";
import { getDb } from "@/lib/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Mes nageurs", robots: { index: false, follow: false } };

export default async function MySwimmersPage() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <main className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Mes nageurs</h1>
        <p className="text-neutral-600">
          <Link className="text-sky-700 underline" href="/connexion?suite=/mes-nageurs">
            Connectez-vous
          </Link>{" "}
          pour retrouver les nageurs que vous suivez.
        </p>
      </main>
    );
  }

  const swimmers = await listFollowedSwimmers(getDb(), user.id, todayInParis());
  return (
    <main className="flex flex-col gap-6">
      <section>
        <h1 className="text-2xl font-semibold tracking-tight">Mes nageurs</h1>
        <p className="text-neutral-600">
          Leurs prochaines compétitions, et leur progression tenue à jour chaque semaine.
        </p>
      </section>
      {swimmers.length === 0 ? (
        <p className="text-neutral-600">
          Vous ne suivez encore personne. Cherchez un nageur depuis{" "}
          <Link className="text-sky-700 underline" href="/">
            l'accueil
          </Link>{" "}
          puis cliquez sur « Suivre ».
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {swimmers.map((s) => (
            <li key={s.iuf} className="rounded-xl border border-neutral-200 bg-white p-3">
              <div className="flex items-baseline justify-between gap-3">
                <Link href={`/nageur/${s.iuf}`} className="font-medium hover:underline">
                  {displayName(s.lastName, s.firstName)}
                </Link>
                <Link
                  href={`/nageur/${s.iuf}/progression`}
                  className="shrink-0 text-sm text-sky-700 hover:underline"
                >
                  Progression
                </Link>
              </div>
              <p className="text-sm text-neutral-600">
                {[s.birthYear, s.clubName].filter(Boolean).join(" · ")}
              </p>
              {s.nextCompetition ? (
                <Link
                  href={`/nageur/${s.iuf}/${s.nextCompetition.id}`}
                  className="mt-1 block text-sm text-sky-800 hover:underline"
                >
                  Prochaine compétition : {s.nextCompetition.location ?? s.nextCompetition.name} ·{" "}
                  {formatDateRange(s.nextCompetition.startDate, s.nextCompetition.endDate)}
                </Link>
              ) : (
                <p className="mt-1 text-xs text-neutral-500">
                  Aucune compétition à venir référencée.
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-neutral-500">
        Jusqu'à {MAX_FOLLOWS_PER_USER} nageurs suivis par compte.
      </p>
    </main>
  );
}
