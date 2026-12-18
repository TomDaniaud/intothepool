"use client";

import { useEffect, useSyncExternalStore } from "react";
import { type RankingData, type RankingDepth, type RankingKey, rankingKey } from "./types";

/**
 * Classements partagés par toutes les pages du studio : chacun n'est demandé qu'une fois par
 * visite, deux à la fois au plus (Extranat est lu au même rythme côté serveur).
 */
interface Entry {
  data?: RankingData;
  /** Profondeurs déjà lues */
  loaded: Set<RankingDepth>;
  pending: Set<RankingDepth>;
  /** Demandes en échec, à refaire sur « Réessayer » */
  failed: Array<{ query: RankingKey; depth: RankingDepth }>;
  error: string | null;
}

/** Attente entre deux essais quand les lectures sont rationnées, et nombre d'essais */
const WAIT_MS = 10_000;
const MAX_WAITS = 12;

const entries = new Map<string, Entry>();
const listeners = new Set<() => void>();
let version = 0;
const queue: Array<() => Promise<void>> = [];
let running = 0;

function notify() {
  version++;
  for (const listener of listeners) listener();
}

function pump() {
  while (running < 2) {
    const job = queue.shift();
    if (!job) return;
    running++;
    void job().finally(() => {
      running--;
      pump();
    });
  }
}

function entryOf(key: string): Entry {
  let entry = entries.get(key);
  if (!entry) {
    entry = { loaded: new Set(), pending: new Set(), failed: [], error: null };
    entries.set(key, entry);
  }
  return entry;
}

/** Un classement détaillé ou complet répond aussi aux demandes plus légères */
function covers(entry: Entry, depth: RankingDepth): boolean {
  if (entry.loaded.has(depth) || entry.loaded.has("full")) return true;
  if (depth === "times") return entry.loaded.size > 0;
  // Tous les temps sont déjà là : rien de plus à lire
  return depth === "full" && !!entry.data && entry.data.times.length >= entry.data.total;
}

export function requestRanking(query: RankingKey, depth: RankingDepth, urgent = false) {
  const entry = entryOf(rankingKey(query));
  if (urgent) entry.error = null;
  if (covers(entry, depth) || entry.pending.has(depth) || entry.error) return;
  entry.pending.add(depth);
  const job = async () => {
    try {
      const params = new URLSearchParams({
        season: String(query.season),
        pool: String(query.pool),
        gender: query.gender,
        distance: String(query.distance),
        stroke: query.stroke,
        depth,
        ...(query.age === null ? {} : { age: String(query.age) }),
      });
      let res = await fetch(`/api/studio/ranking?${params}`);
      // Lectures rationnées pour tout le site : on attend son tour plutôt que d'échouer
      for (let i = 0; res.status === 429 && i < MAX_WAITS; i++) {
        await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
        res = await fetch(`/api/studio/ranking?${params}`);
      }
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Classement indisponible");
      const data = body as RankingData;
      const before = entry.data;
      entry.data = {
        ...data,
        // Une lecture légère n'efface pas ce qu'une plus complète avait apporté
        ...(before && before.times.length > data.times.length ? { times: before.times } : {}),
        ...(!data.rows && before?.rows ? { rows: before.rows } : {}),
      };
      entry.loaded.add(depth);
    } catch (error) {
      entry.failed.push({ query, depth });
      entry.error = error instanceof Error ? error.message : "Classement indisponible";
    } finally {
      entry.pending.delete(depth);
      notify();
    }
  };
  if (urgent) queue.unshift(job);
  else queue.push(job);
  if (urgent) notify();
  pump();
}

/** Redemande ce qui a échoué */
export function retryRankings() {
  for (const entry of entries.values()) {
    const { failed } = entry;
    entry.error = null;
    entry.failed = [];
    for (const { query, depth } of failed) requestRanking(query, depth);
  }
  notify();
}

const seeded = new Map<string, Promise<void>>();
/** Charge d'un coup les classements déjà en base pour l'âge d'un nageur */
export function seedRankings(iuf: string): Promise<void> {
  let seed = seeded.get(iuf);
  if (!seed) {
    seed = fetch(`/api/studio/standings?iuf=${iuf}`)
      .then((r) =>
        r.ok
          ? (r.json() as Promise<Record<string, RankingData>>)
          : ({} as Record<string, RankingData>),
      )
      .catch((): Record<string, RankingData> => ({}))
      .then((all) => {
        for (const [key, data] of Object.entries(all)) {
          const entry = entryOf(key);
          if (entry.data) continue;
          entry.data = data;
          entry.loaded.add("times");
        }
        notify();
      });
    seeded.set(iuf, seed);
  }
  return seed;
}

export interface RankingState {
  data: RankingData | null;
  loading: boolean;
  error: string | null;
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/**
 * Lit des classements et demande ceux qui manquent. `after` : nageur dont les classements déjà en
 * base sont chargés d'abord, pour ne demander que le reste.
 */
export function useRankings(
  queries: RankingKey[],
  depth: RankingDepth = "times",
  after?: string,
): (query: RankingKey) => RankingState {
  const current = useSyncExternalStore(
    subscribe,
    () => version,
    () => 0,
  );
  const wanted = JSON.stringify(queries);
  useEffect(() => {
    let active = true;
    const ask = () => {
      if (!active) return;
      for (const query of JSON.parse(wanted) as RankingKey[]) requestRanking(query, depth);
    };
    if (after) void seedRankings(after).then(ask);
    else ask();
    return () => {
      active = false;
    };
  }, [wanted, depth, after]);
  // `current` fait relire les classements à chaque arrivée (le compilateur React mémorise sinon)
  return (query) => readState(query, depth, current);
}

function readState(query: RankingKey, depth: RankingDepth, _version: number): RankingState {
  const entry = entries.get(rankingKey(query));
  return {
    data: entry?.data ?? null,
    loading: !entry || (!covers(entry, depth) && !entry.error),
    error: entry?.error ?? null,
  };
}
