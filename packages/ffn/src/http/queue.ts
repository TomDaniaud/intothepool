/**
 * File d'attente à concurrence limitée, avec un délai minimal
 * entre deux démarrages de requêtes (politesse envers la source).
 */
export interface QueueOptions {
  /** Nombre maximal de tâches en parallèle */
  concurrency: number;
  /** Délai minimal (ms) entre deux démarrages */
  minIntervalMs: number;
}

export function createQueue({ concurrency, minIntervalMs }: QueueOptions) {
  if (concurrency < 1) throw new RangeError("concurrency doit être >= 1");

  let active = 0;
  let lastStart = 0;
  const waiting: Array<() => void> = [];

  const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

  async function acquire(): Promise<void> {
    if (active < concurrency) {
      active++;
    } else {
      // La place est transmise directement par release() : active ne bouge pas.
      await new Promise<void>((resolve) => waiting.push(resolve));
    }
    // On mesure l'écart réel au réveil (et non un créneau réservé d'avance) : si le processus
    // était occupé, plusieurs minuteries peuvent expirer ensemble sans produire de rafale.
    for (
      let wait = lastStart + minIntervalMs - Date.now();
      wait > 0;
      wait = lastStart + minIntervalMs - Date.now()
    ) {
      await sleep(wait);
    }
    lastStart = Date.now();
  }

  function release(): void {
    const next = waiting.shift();
    if (next) next();
    else active--;
  }

  return {
    async run<T>(task: () => Promise<T>): Promise<T> {
      await acquire();
      // Heure réelle de départ : si le processus a été bloqué entre l'attribution de la place
      // et ce point, les suivants se calent sur ce départ effectif, pas sur l'attribution
      lastStart = Date.now();
      try {
        return await task();
      } finally {
        release();
      }
    },
    get active() {
      return active;
    },
    get pending() {
      return waiting.length;
    },
  };
}
