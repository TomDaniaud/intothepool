"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Chevron, SectionTitle } from "@/components/ui";
import { authClient } from "@/lib/auth/client";
import { formatShortRange } from "@/lib/format";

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
 * « Mes nageurs en compétition » sur l'accueil : lu dans le navigateur pour que l'accueil
 * reste une page publique en cache. Rien n'est affiché sans compte ni nageur en compétition.
 */
export function FollowedLive({ today }: { today: string }) {
  const { data: session } = authClient.useSession();
  const [swimmers, setSwimmers] = useState<Followed[] | null>(null);
  const signedIn = Boolean(session?.user);

  useEffect(() => {
    if (!signedIn) return;
    fetch("/api/follows")
      .then((r) => (r.ok ? r.json() : { swimmers: [] }))
      .then((b: { swimmers: Followed[] }) => setSwimmers(b.swimmers))
      .catch(() => setSwimmers([]));
  }, [signedIn]);

  const live = (swimmers ?? []).filter(
    (s) => s.nextCompetition && s.nextCompetition.startDate <= today,
  );
  if (live.length === 0) return null;

  return (
    <section>
      <div className="flex items-center gap-2.5">
        <SectionTitle>Mes nageurs en compétition</SectionTitle>
        <span className="live-dot -ml-1 mt-3" role="img" aria-label="En direct" />
      </div>
      <ul className="flex flex-col">
        {live.map((s) => {
          const c = s.nextCompetition as NonNullable<Followed["nextCompetition"]>;
          return (
            <li key={s.iuf} className="border-b border-line">
              <Link href={`/nageur/${s.iuf}/${c.id}`} className="flex items-center gap-3 px-4 py-3">
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="display-xs truncate uppercase">
                    {cap(s.firstName)} {cap(s.lastName)}
                  </span>
                  <span className="truncate text-[13px] text-text-muted">
                    {c.location ?? c.name} · {formatShortRange(c.startDate, c.endDate)}
                  </span>
                </span>
                <Chevron />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
