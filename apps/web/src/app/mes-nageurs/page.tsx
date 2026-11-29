import { listFollowedSwimmers, MAX_FOLLOWS_PER_USER, todayInParis } from "@intothepool/core";
import type { Metadata } from "next";
import Link from "next/link";
import { Chevron, PageHeader } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/server";
import { displayName, formatShortRange } from "@/lib/format";
import { getDb } from "@/lib/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Mes nageurs", robots: { index: false, follow: false } };

export default async function MySwimmersPage() {
  const user = await getCurrentUser();
  const swimmers = user ? await listFollowedSwimmers(getDb(), user.id, todayInParis()) : [];
  const today = todayInParis();

  return (
    <main>
      <PageHeader>
        <h1 className="display-l mt-1 uppercase">Mes nageurs</h1>
        <p className="text-[15px] text-on-ink-secondary">
          Leurs prochaines compétitions, et leur progression tenue à jour chaque semaine.
        </p>
      </PageHeader>

      {!user ? (
        <div className="flex flex-col gap-3 px-4 pt-5">
          <p className="text-[15px] text-text-secondary">
            Connectez-vous pour retrouver les nageurs que vous suivez.
          </p>
          <Link
            href="/connexion?suite=/mes-nageurs"
            className="flex min-h-12 items-center justify-center bg-ink px-4 font-bold text-on-ink"
          >
            Se connecter ou créer un compte
          </Link>
        </div>
      ) : swimmers.length === 0 ? (
        <div className="flex flex-col gap-3 px-4 pt-5">
          <p className="text-[15px] text-text-secondary">
            Vous ne suivez encore personne. Cherchez un nageur, puis touchez « Suivre » sur sa
            fiche.
          </p>
          <Link
            href="/#recherche"
            className="flex min-h-12 items-center justify-center bg-ink px-4 font-bold text-on-ink"
          >
            Chercher un nageur
          </Link>
        </div>
      ) : (
        <ul className="flex flex-col">
          {swimmers.map((s) => {
            const next = s.nextCompetition;
            const live = next ? next.startDate <= today : false;
            return (
              <li key={s.iuf} className="border-b border-line">
                <Link href={`/nageur/${s.iuf}`} className="flex items-center gap-3 px-4 py-3">
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex min-w-0 items-baseline gap-2">
                      <span className="display-xs truncate uppercase">
                        {displayName(s.lastName, s.firstName)}
                      </span>
                      <span
                        className="flex shrink-0 items-center gap-1 text-xs font-bold text-text-muted"
                        title={`Suivi par ${s.followerCount} compte${s.followerCount > 1 ? "s" : ""}`}
                      >
                        <svg
                          width="12"
                          height="12"
                          viewBox="0 0 24 24"
                          fill="currentColor"
                          aria-hidden="true"
                        >
                          <path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z" />
                        </svg>
                        <span className="sr-only">Suivi par </span>
                        {s.followerCount}
                      </span>
                    </span>
                    <span className="truncate text-[13px] text-text-muted">
                      {[s.birthYear, s.clubName].filter(Boolean).join(" · ")}
                    </span>
                    {!live && (
                      <span className="truncate text-[13px] text-text-secondary">
                        {next
                          ? `Prochaine : ${next.location ?? next.name}`
                          : "Aucune compétition à venir référencée"}
                      </span>
                    )}
                  </span>
                  {next && !live && (
                    <span className="shrink-0 text-right text-[13px] font-bold">
                      {formatShortRange(next.startDate, next.endDate)}
                    </span>
                  )}
                  <Chevron />
                </Link>
                {live && next && (
                  <Link
                    href={`/nageur/${s.iuf}/${next.id}`}
                    className="flex items-center gap-2 bg-live py-1 pr-3 pl-4 text-ink"
                  >
                    <span className="live-dot scale-75" role="img" aria-label="En direct" />
                    <span className="eyebrow min-w-0 flex-1 truncate">
                      En compétition · {next.location ?? next.name}
                    </span>
                    <span className="shrink-0 text-xs font-bold">
                      {formatShortRange(next.startDate, next.endDate)}
                    </span>
                    <Chevron className="text-ink" />
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {user && (
        <p className="px-4 pt-4 text-xs text-text-muted">
          Jusqu'à {MAX_FOLLOWS_PER_USER} nageurs suivis par compte.
        </p>
      )}
    </main>
  );
}
