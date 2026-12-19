"use client";

import { type ClubRanking, findRankingArea, type RankingArea } from "@intothepool/ffn/pure";
import type { Pool } from "@intothepool/studio";
import { useEffect, useState } from "react";
import { fetchPatiently } from "./fetch-patiently";

export interface ClubKey {
  club: string;
  season: number;
  pool: Pool;
  gender: "F" | "M";
}

interface ClubState {
  data: ClubRanking | null;
  error: string | null;
}

/** Une seule lecture par visite pour chaque club, saison, bassin et genre */
const reads = new Map<string, Promise<ClubRanking>>();

function readClub(params: string): Promise<ClubRanking> {
  let read = reads.get(params);
  if (!read) {
    read = fetchPatiently(`/api/studio/club?${params}`).then(async (res) => {
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Classement du club indisponible");
      return body as ClubRanking;
    });
    // Un échec ne se garde pas : la prochaine ouverture réessaie
    read.catch(() => reads.delete(params));
    reads.set(params, read);
  }
  return read;
}

const WAITING: ClubState = { data: null, error: null };

/** Nageurs classés d'un club ; null : rien à lire (nageur sans club connu) */
export function useClub(key: ClubKey | null): ClubState {
  const params = key
    ? new URLSearchParams({
        club: key.club,
        season: String(key.season),
        pool: String(key.pool),
        gender: key.gender,
      }).toString()
    : null;
  const [state, setState] = useState<ClubState & { params: string | null }>({
    ...WAITING,
    params: null,
  });
  useEffect(() => {
    if (!params) return;
    let active = true;
    readClub(params).then(
      (data) => active && setState({ params, data, error: null }),
      (error: Error) => active && setState({ params, data: null, error: error.message }),
    );
    return () => {
      active = false;
    };
  }, [params]);
  // Les critères viennent de changer : l'ancienne réponse ne vaut plus
  return state.params === params ? state : WAITING;
}

/** Région et département d'un club, d'après son classement */
export const areasOf = (club: ClubRanking | null): RankingArea[] =>
  [findRankingArea("region", club?.region), findRankingArea("department", club?.department)].filter(
    (a) => a !== null,
  );
