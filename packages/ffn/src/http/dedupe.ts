/**
 * Fusion des requêtes identiques simultanées :
 * tant qu'une requête pour une clé est en vol, les appels suivants
 * reçoivent la même promesse au lieu d'en relancer une.
 */
export function createDeduper() {
  const inflight = new Map<string, Promise<unknown>>();

  return {
    run<T>(key: string, task: () => Promise<T>): Promise<T> {
      const existing = inflight.get(key);
      if (existing) return existing as Promise<T>;

      const promise = task().finally(() => inflight.delete(key));
      inflight.set(key, promise);
      return promise;
    },
    get size() {
      return inflight.size;
    },
  };
}
