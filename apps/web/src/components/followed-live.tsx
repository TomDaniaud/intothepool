"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { NextRace } from "@/app/api/next-race/[competitionId]/[iuf]/route";
import { HOME_SWIMMERS } from "@/components/my-swimmers-list";
import { waitLabel } from "@/components/timeline";
import { Chevron, SectionTitle, SkeletonLine } from "@/components/ui";
import { FOLLOWED_ROWS_MAX, rememberFollowedRows } from "@/lib/followed-rows";
import { formatClock, formatShortRange, raceLabel } from "@/lib/format";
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
  const live = all.filter(isLive);
  // Les premiers, puis ceux en compétition plus bas dans la liste
  const shown = all.filter((s, i) => i < HOME_SWIMMERS || isLive(s));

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

  const loading = me === null || (signedIn && swimmers === null);
  useEffect(() => {
    if (!loading) rememberFollowedRows(signedIn ? shown.length : 0);
  }, [loading, signedIn, shown.length]);

  if (loading) return <FollowedSkeleton />;
  if (shown.length === 0) return null;
  const now = new Date();

  return (
    <section>
      <SectionTitle
        aside={
          <Link href="/mes-nageurs" className="font-bold text-ink underline underline-offset-2">
            {all.length > shown.length ? `Tous (${all.length})` : "Gérer"}
          </Link>
        }
      >
        Mes nageurs
      </SectionTitle>
      <ul className="flex flex-col border-t border-line">
        {shown.map((s) => {
          const c = s.nextCompetition;
          if (!c || !isLive(s)) {
            return (
              <li key={s.iuf} className="border-b border-line">
                <Link href={`/nageur/${s.iuf}`} className="flex items-center gap-3 px-4 py-3">
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="display-xs truncate uppercase">
                      {cap(s.firstName)} {cap(s.lastName)}
                    </span>
                    <span className="truncate text-[0.8125rem] text-text-muted">
                      {c
                        ? `Prochaine : ${c.location ?? c.name}`
                        : (s.clubName ?? "Aucune compétition à venir")}
                    </span>
                  </span>
                  {c ? (
                    <span className="shrink-0 text-right text-[0.8125rem] font-bold">
                      {formatShortRange(c.startDate, c.endDate)}
                    </span>
                  ) : null}
                  <Chevron />
                </Link>
              </li>
            );
          }
          const race = next[`${c.id}/${s.iuf}`];
          const at = race?.startsAt ? new Date(race.startsAt) : null;
          return (
            <li key={s.iuf} className="border-b border-line">
              <Link href={`/nageur/${s.iuf}/${c.id}`} className="flex items-center gap-3 px-4 py-3">
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-2">
                    <span className="live-dot scale-75" role="img" aria-label="En compétition" />
                    <span className="display-xs truncate uppercase">
                      {cap(s.firstName)} {cap(s.lastName)}
                    </span>
                  </span>
                  <span className="truncate text-[0.8125rem] text-text-muted">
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
                    <span className="text-[0.6875rem] font-semibold text-text-secondary">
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

/**
 * Squelette de « Mes nageurs » : même titre, mêmes lignes, le temps de lire le compte. Chaque
 * ligne ne s'affiche que si l'appareil en a réservé la place (voir lib/followed-rows.ts).
 */
function FollowedSkeleton() {
  return (
    <section aria-hidden="true" style={{ display: "var(--mn-r0, none)" }}>
      <SectionTitle>Mes nageurs</SectionTitle>
      <ul className="flex flex-col border-t border-line">
        {Array.from({ length: FOLLOWED_ROWS_MAX }, (_, i) => (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: lignes vides, toutes pareilles
            key={i}
            className="border-b border-line"
            style={{ display: `var(--mn-r${i}, none)` }}
          >
            <span className="flex items-center gap-3 px-4 py-3">
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <SkeletonLine className="display-xs w-44" />
                <SkeletonLine className="w-32 text-[0.8125rem]" />
              </span>
              <SkeletonLine className="w-14 text-[0.8125rem]" />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
