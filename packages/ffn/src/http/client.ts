import { FfnError } from "../errors";
import { createDeduper } from "./dedupe";
import { createQueue } from "./queue";

export interface HttpClientOptions {
  /**
   * User-Agent envoyé aux sources. Mettez-y le nom de votre application
   * et un moyen de contact : c'est la façon polie de scraper.
   */
  userAgent?: string;
  /** Requêtes simultanées maximum vers les sources (défaut : 2) */
  concurrency?: number;
  /** Délai minimal entre deux requêtes, en ms (défaut : 250) */
  minIntervalMs?: number;
  /** Délai maximal d'une requête, en ms (défaut : 15 000) */
  timeoutMs?: number;
  /** Nombre de nouvelles tentatives sur erreur transitoire (défaut : 2) */
  retries?: number;
  /** Base du backoff exponentiel, en ms (défaut : 500) */
  retryBaseDelayMs?: number;
  /** Implémentation de fetch (injectable pour les tests) */
  fetch?: typeof globalThis.fetch;
}

export interface HttpClient {
  /** Récupère le corps texte d'une URL (dédupliqué, mis en file, avec timeout et retry) */
  getText(url: string): Promise<string>;
}

export const DEFAULT_USER_AGENT = "ffn-client/0.1.0";

export function createHttpClient(options: HttpClientOptions = {}): HttpClient {
  const {
    userAgent = DEFAULT_USER_AGENT,
    concurrency = 2,
    minIntervalMs = 250,
    timeoutMs = 15_000,
    retries = 2,
    retryBaseDelayMs = 500,
    fetch: fetchImpl = globalThis.fetch,
  } = options;

  const deduper = createDeduper();
  const queue = createQueue({ concurrency, minIntervalMs });

  async function attempt(url: string): Promise<string> {
    let response: Response;
    try {
      response = await fetchImpl(url, {
        headers: { "User-Agent": userAgent, Accept: "text/html,application/xhtml+xml" },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (cause) {
      const isTimeout = cause instanceof DOMException && cause.name === "TimeoutError";
      throw new FfnError(
        isTimeout ? "TIMEOUT" : "NETWORK",
        isTimeout ? `Délai dépassé (${timeoutMs} ms)` : "Échec réseau",
        { url, cause },
      );
    }

    if (!response.ok) {
      const status = response.status;
      if (status === 404) throw new FfnError("NOT_FOUND", "Ressource introuvable", { url, status });
      if (status === 403 || status === 429) {
        throw new FfnError("BLOCKED", `Accès refusé par la source (${status})`, { url, status });
      }
      throw new FfnError("HTTP", `Réponse HTTP ${status}`, { url, status });
    }

    return response.text();
  }

  async function withRetry(url: string): Promise<string> {
    for (let tryIndex = 0; ; tryIndex++) {
      try {
        return await queue.run(() => attempt(url));
      } catch (error) {
        const canRetry = error instanceof FfnError && error.retryable && tryIndex < retries;
        if (!canRetry) throw error;
        const delay = retryBaseDelayMs * 2 ** tryIndex;
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  return {
    getText: (url) => deduper.run(url, () => withRetry(url)),
  };
}
