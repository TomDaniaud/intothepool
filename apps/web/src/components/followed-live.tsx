"use client";

import { useEffect, useState } from "react";
import Link from "@/components/link";
import { HOME_SWIMMERS } from "@/components/my-swimmers-list";
import { Chevron, SectionTitle, SkeletonLine } from "@/components/ui";
import { rememberFollowedRows } from "@/lib/followed-rows";
import { titleCase } from "@/lib/format";
import { useMe } from "@/lib/me";

interface Followed {
  iuf: string;
  lastName: string;
  firstName: string;
  clubName: string | null;
  nextCompetition: {
    id: string;
    name: string;
    location: string | null;
    startDate: string;
    endDate: string | null;
  } | null;
}

const cap = (w: string) => w.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (m) => m.toUpperCase());

/**
 * « Mes nageurs » sur l'accueil, au-dessus des compétitions : les premiers de la liste, dans
 * l'ordre choisi dans Mes nageurs, plus ceux qui sont en compétition. Lu dans le navigateur
 * pour que l'accueil reste une page publique en cache. Rien sans compte ni nageur suivi.
 */
export function FollowedLive({ today }: { today: string }) {
  const me = useMe();
  const [swimmers, setSwimmers] = useState<Followed[] | null>(null);
  const signedIn = Boolean(me?.signedIn);

  useEffect(() => {
    if (!signedIn) return;
    fetch("/api/follows")
      .then((r) => (r.ok ? r.json() : { swimmers: [] }))
      .then((b: { swimmers: Followed[] }) => setSwimmers(b.swimmers))
      .catch(() => setSwimmers([]));
  }, [signedIn]);

  const isLive = (s: Followed) =>
    Boolean(s.nextCompetition && s.nextCompetition.startDate <= today);
  const all = swimmers ?? [];
  // Une ligne de trois, par priorité : favori en compétition > autre nageur suivi en compétition
  // > favori (les favoris sont les premiers de Mes nageurs, dans l'ordre choisi)
  const favorites = all.slice(0, HOME_SWIMMERS);
  const shown = [
    ...favorites.filter(isLive),
    ...all.slice(HOME_SWIMMERS).filter(isLive),
    ...favorites.filter((s) => !isLive(s)),
  ].slice(0, HOME_SWIMMERS);

  const loading = me === null || (signedIn && swimmers === null);
  // Une seule ligne à réserver dès qu'il y a un favori
  useEffect(() => {
    if (!loading) rememberFollowedRows(signedIn && shown.length > 0 ? 1 : 0);
  }, [loading, signedIn, shown.length]);

  if (loading) return <FollowedSkeleton />;
  if (shown.length === 0) return null;

  return (
    <section>
      <SectionTitle
        aside={
          <Link
            href="/mes-nageurs"
            className="flex items-center gap-1 font-semibold text-ink underline underline-offset-2"
          >
            Voir tout
            <Chevron className="text-ink" />
          </Link>
        }
      >
        Favoris
      </SectionTitle>
      <ul className="grid grid-cols-3 gap-1.5 px-3">
        {shown.map((s) => {
          const c = s.nextCompetition;
          const live = Boolean(c && isLive(s));
          const place = c?.location ? titleCase(c.location) : (c?.name ?? "");
          return (
            <li key={s.iuf} className="min-w-0">
              <Link
                href={live && c ? `/nageur/${s.iuf}/${c.id}` : `/nageur/${s.iuf}`}
                className={`relative overflow-hidden ${TILE} ${live ? "pb-5" : ""}`}
              >
                {/* Initiales en filigrane, à la verticale sur le bord droit */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 -right-1 -translate-y-1/2 select-none font-display text-[2.5rem] leading-none font-extrabold text-surface uppercase [writing-mode:vertical-rl]"
                >
                  {`${s.firstName.charAt(0)}${s.lastName.charAt(0)}`}
                </span>
                {live ? (
                  <span
                    className="live-dot absolute top-2 right-2 size-1.5 [--live-dot-color:#6a4ce2]"
                    role="img"
                    aria-label="En compétition"
                  />
                ) : null}
                <span className="display-xs relative line-clamp-2 font-semibold">
                  {cap(s.firstName)} {cap(s.lastName)}
                </span>
                {live && c ? (
                  // En compétition : pied de tuile violet qui fait défiler le lieu
                  <span className="absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-[#6a4ce2] py-0.5 pr-0.5 pl-2.5 text-on-ink">
                    <span className="min-w-0 flex-1 overflow-hidden">
                      <span className="marquee text-xs font-bold">
                        <span>{place}</span>
                        <span aria-hidden="true">{place}</span>
                      </span>
                    </span>
                    <Chevron className="shrink-0 text-on-ink" />
                  </span>
                ) : (
                  // Le club en sous-titre
                  <span className="relative truncate text-xs text-text-muted">
                    {s.clubName ? titleCase(s.clubName) : ""}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Case d'un favori : prénom, puis nom (ou heure de course) ; même hauteur dans le squelette */
const TILE = "flex h-16 flex-col justify-center gap-0.5 rounded-md bg-surface-sunken px-2.5";

/**
 * Squelette de « Mes nageurs » : même titre, mêmes lignes, le temps de lire le compte. Chaque
 * ligne ne s'affiche que si l'appareil en a réservé la place (voir lib/followed-rows.ts).
 */
function FollowedSkeleton() {
  return (
    <section aria-hidden="true" style={{ display: "var(--mn-r0, none)" }}>
      <SectionTitle>Favoris</SectionTitle>
      <ul className="grid grid-cols-3 gap-1.5 px-3">
        {Array.from({ length: HOME_SWIMMERS }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: cases vides, toutes pareilles
          <li key={i} className={TILE}>
            <SkeletonLine className="display-xs w-12" />
            <SkeletonLine className="display-xs w-14" />
            <SkeletonLine className="w-12 text-xs" />
          </li>
        ))}
      </ul>
    </section>
  );
}
