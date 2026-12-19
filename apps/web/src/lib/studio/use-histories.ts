"use client";

import type { Race } from "@intothepool/studio";
import { useEffect, useSyncExternalStore } from "react";
import { fetchPatiently } from "./fetch-patiently";
import type { StudioGrid, StudioSwimmer } from "./types";

/**
 * Historiques d'autres nageurs (comparaison, nageurs suivis), gardés pour la visite. Lus un par
 * un : une première lecture passe par Extranat, au rythme imposé à tout le site.
 */
export interface History {
  swimmer: StudioSwimmer;
  races: Race[];
  grids: StudioGrid[];
}

export interface HistoryState {
  data: History | null;
  error: string | null;
}

const histories = new Map<string, HistoryState>();
const listeners = new Set<() => void>();
let version = 0;
let chain: Promise<void> = Promise.resolve();

function notify() {
  version++;
  for (const listener of listeners) listener();
}

function request(iuf: string) {
  if (histories.has(iuf)) return;
  histories.set(iuf, { data: null, error: null });
  chain = chain.then(async () => {
    try {
      const res = await fetchPatiently(`/api/studio/races/${iuf}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Historique indisponible");
      histories.set(iuf, { data: body as History, error: null });
    } catch (error) {
      histories.set(iuf, {
        data: null,
        error: error instanceof Error ? error.message : "Historique indisponible",
      });
    }
    notify();
  });
}

/** Oublie les échecs et les redemande */
export function retryHistories() {
  const failed = [...histories.entries()].filter(([, h]) => h.error).map(([iuf]) => iuf);
  for (const iuf of failed) {
    histories.delete(iuf);
    request(iuf);
  }
  notify();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const EMPTY: HistoryState = { data: null, error: null };
const read = (iuf: string, _version: number) => histories.get(iuf) ?? EMPTY;

export function useHistories(iufs: string[]): (iuf: string) => HistoryState {
  const current = useSyncExternalStore(
    subscribe,
    () => version,
    () => 0,
  );
  const wanted = iufs.join(",");
  useEffect(() => {
    for (const iuf of wanted.split(",")) if (iuf) request(iuf);
  }, [wanted]);
  return (iuf) => read(iuf, current);
}
