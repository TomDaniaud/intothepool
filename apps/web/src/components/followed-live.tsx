"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { NextRace } from "@/app/api/next-race/[competitionId]/[iuf]/route";
import { waitLabel } from "@/components/timeline";
import { Chevron, SectionTitle } from "@/components/ui";
import { authClient } from "@/lib/auth/client";
import { formatClock, formatShortRange, raceLabel } from "@/lib/format";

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

  // Prochaine course de chacun (engagements LiveFFN, réponse partagée en cache CDN)
  const [next, setNext] = useState<Record<string, NextRace | null>>({});
  const liveKey = live.map((s) => `${s.nextCompetition?.id}/${s.iuf}`).join(",");
  useEffect(() => {
    if (!liveKey) return;
    const controller = new AbortController();
    for (const key of liveKey.split(",")) {
      fetch(`/api/next-race/${key}`, { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : { next: null }))
        .then((b: { next: NextRace | null }) => setNext((n) => ({ ...n, [key]: b.next })))
        .catch(() => {});
    }
    return () => controller.abort();
  }, [liveKey]);

  if (live.length === 0) return null;
  const now = new Date();

  return (
    <section>
      <div className="flex items-center gap-2.5">
        <SectionTitle>Mes nageurs en compétition</SectionTitle>
        <span className="live-dot -ml-1 mt-3" role="img" aria-label="En direct" />
      </div>
      <ul className="flex flex-col">
        {live.map((s) => {
          const c = s.nextCompetition as NonNullable<Followed["nextCompetition"]>;
          const race = next[`${c.id}/${s.iuf}`];
          const at = race?.startsAt ? new Date(race.startsAt) : null;
          return (
            <li key={s.iuf} className="border-b border-line">
              <Link href={`/nageur/${s.iuf}/${c.id}`} className="flex items-center gap-3 px-4 py-3">
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="display-xs truncate uppercase">
                    {cap(s.firstName)} {cap(s.lastName)}
                  </span>
                  <span className="truncate text-[13px] text-text-muted">
                    {race
                      ? [
                          raceLabel(race),
                          race.round,
                          race.heat ? `série ${race.heat}` : null,
                          race.lane ? `couloir ${race.lane}` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")
                      : `${c.location ?? c.name} · ${formatShortRange(c.startDate, c.endDate)}`}
                  </span>
                </span>
                {at ? (
                  <span className="flex shrink-0 flex-col items-end">
                    <span className="display-s">{formatClock(at).replace(":", "h")}</span>
                    <span className="text-[11px] font-semibold text-text-secondary">
                      {waitLabel(at, now)}
                    </span>
                  </span>
                ) : null}
                <Chevron />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
