import { FfnError } from "../errors";
import { createDeduper } from "./dedupe";
import { createQueue } from "./queue";

export interface HttpClientOptions {
  /**
   * User-Agent envoyé aux sources. Mettez-y le nom de votre application
   * et un moyen de contact : c'est la façon polie de scraper.
   */
  userAgent?: string;
  /** Requêtes simultanées maximum vers les sources (défaut : 1) */
  concurrency?: number;
  /** Délai minimal entre deux requêtes, en ms (défaut : 2 000) */
  minIntervalMs?: number;
  /** Délai maximal d'une requête, en ms (défaut : 15 000) */
  timeoutMs?: number;
  /** Nombre de nouvelles tentatives sur erreur transitoire (défaut : 2) */
  retries?: number;
  /** Base du backoff exponentiel, en ms (défaut : 500) */
  retryBaseDelayMs?: number;
  /**
   * Après un refus de la source (403/429), toutes les requêtes échouent immédiatement
   * pendant cette durée, sans toucher au réseau (défaut : 30 min).
   */
  blockedCooldownMs?: number;
  /**
   * Autorisation demandée avant chaque requête réseau (nouvelles tentatives comprises) : un
   * plafond partagé entre plusieurs serveurs, par exemple. `false` : la requête n'est pas
   * envoyée et la lecture échoue en BLOCKED.
   */
  acquire?: (url: string) => boolean | Promise<boolean>;
  /** Implémentation de fetch (injectable pour les tests) */
  fetch?: typeof globalThis.fetch;
  /**
   * Appelé après chaque requête réellement envoyée à une source (tentatives de retry comprises,
   * pas les refus immédiats du disjoncteur) : permet de mesurer la charge imposée aux sources.
   */
  onRequest?: (event: RequestEvent) => void;
  /**
   * Appelé quand une lecture d'une source échoue (réseau, HTTP, blocage, ressource absente,
   * page que le parseur ne reconnaît plus), une fois les nouvelles tentatives épuisées.
   * Ne doit pas lever : une exception y est ignorée. L'erreur est ensuite levée comme d'habitude.
   */
  onError?: (event: FfnErrorEvent) => void;
}

/** Une lecture d'une source qui a échoué */
export interface FfnErrorEvent {
  source: "liveffn" | "extranat";
  /** Méthode du client appelée, ex. "getResults" */
  operation: string;
  /** URL lue, ou undefined si elle n'a pas pu être construite (identifiant invalide) */
  url: string | undefined;
  /** Le plus souvent une FfnError ; toute autre exception est transmise telle quelle */
  error: unknown;
}

/**
 * Exécute une lecture et signale son échec à `onError` sans jamais en changer l'issue.
 * Partagé par les clients de chaque source.
 */
export async function reportingErrors<T>(
  onError: ((event: FfnErrorEvent) => void) | undefined,
  context: { source: FfnErrorEvent["source"]; operation: string },
  buildUrl: () => string,
  read: (url: string) => Promise<T>,
): Promise<T> {
  let url: string | undefined;
  try {
    url = buildUrl();
    return await read(url);
  } catch (error) {
    try {
      onError?.({ ...context, url, error });
    } catch {
      // Le crochet ne doit jamais masquer l'erreur d'origine
    }
    throw error;
  }
}

/** Une requête envoyée à une source */
export interface RequestEvent {
  url: string;
  /** Statut HTTP, ou null si aucune réponse (timeout, échec réseau) */
  status: number | null;
  durationMs: number;
}

/** Limites propres à une requête (page très lourde), à la place de celles du client */
export interface RequestLimits {
  timeoutMs?: number;
  retries?: number;
}

export interface HttpClient {
  /** Récupère le corps texte d'une URL (dédupliqué, mis en file, avec timeout et retry) */
  getText(url: string, options?: RequestLimits): Promise<string>;
}

export const DEFAULT_USER_AGENT = "ffn-client/0.1.0";

/**
 * Décode selon le charset annoncé par la source (Response.text() décode toujours en UTF-8,
 * ce qui corromprait les accents d'une réponse ISO-8859-1, comme l'API de recherche d'Extranat).
 * Les octets invalides sont remplacés plutôt que de faire échouer la requête.
 */
export function decodeBody(body: ArrayBuffer, contentType: string | null): string {
  const declared = contentType?.match(/charset=["']?([\w-]+)/i)?.[1]?.toLowerCase();
  try {
    return new TextDecoder(declared ?? "utf-8").decode(body);
  } catch {
    // Charset inconnu de TextDecoder : repli en UTF-8
    return new TextDecoder("utf-8").decode(body);
  }
}

/** Message d'une lecture refusée par `acquire` (plafond atteint), reconnu par le journal */
export const PLAFOND_MESSAGE = "Plafond de lectures atteint : requête non envoyée";

export function createHttpClient(options: HttpClientOptions = {}): HttpClient {
  const {
    userAgent = DEFAULT_USER_AGENT,
    concurrency = 1,
    minIntervalMs = 2_000,
    timeoutMs = 15_000,
    retries = 2,
    retryBaseDelayMs = 500,
    blockedCooldownMs = 30 * 60 * 1000,
    fetch: fetchImpl = globalThis.fetch,
    onRequest,
    acquire,
  } = options;

  // Disjoncteur : après un blocage, on ne sollicite plus la source pendant un moment
  let blockedUntil = 0;

  const deduper = createDeduper();
  const queue = createQueue({ concurrency, minIntervalMs });

  async function attempt(url: string, limitMs: number): Promise<string> {
    if (Date.now() < blockedUntil) {
      const minutes = Math.ceil((blockedUntil - Date.now()) / 60_000);
      throw new FfnError(
        "BLOCKED",
        `Source en pause après un refus d'accès (encore ~${minutes} min)`,
        { url },
      );
    }
    let response: Response;
    const startedAt = Date.now();
    try {
      response = await fetchImpl(url, {
        headers: { "User-Agent": userAgent, Accept: "text/html,application/xhtml+xml" },
        signal: AbortSignal.timeout(limitMs),
      });
    } catch (cause) {
      onRequest?.({ url, status: null, durationMs: Date.now() - startedAt });
      const isTimeout = cause instanceof DOMException && cause.name === "TimeoutError";
      throw new FfnError(
        isTimeout ? "TIMEOUT" : "NETWORK",
        isTimeout ? `Délai dépassé (${limitMs} ms)` : "Échec réseau",
        { url, cause },
      );
    }

    onRequest?.({ url, status: response.status, durationMs: Date.now() - startedAt });
    if (!response.ok) {
      const status = response.status;
      if (status === 404) throw new FfnError("NOT_FOUND", "Ressource introuvable", { url, status });
      if (status === 403 || status === 429) {
        blockedUntil = Date.now() + blockedCooldownMs;
        throw new FfnError("BLOCKED", `Accès refusé par la source (${status})`, { url, status });
      }
      throw new FfnError("HTTP", `Réponse HTTP ${status}`, { url, status });
    }

    return decodeBody(await response.arrayBuffer(), response.headers.get("content-type"));
  }

  async function withRetry(url: string, limits: RequestLimits = {}): Promise<string> {
    for (let tryIndex = 0; ; tryIndex++) {
      try {
        if (acquire && Date.now() >= blockedUntil && !(await acquire(url)))
          throw new FfnError("BLOCKED", PLAFOND_MESSAGE, { url });
        return await queue.run(() => attempt(url, limits.timeoutMs ?? timeoutMs));
      } catch (error) {
        const canRetry =
          error instanceof FfnError && error.retryable && tryIndex < (limits.retries ?? retries);
        if (!canRetry) throw error;
        const delay = retryBaseDelayMs * 2 ** tryIndex;
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  return {
    getText: (url, limits) => deduper.run(url, () => withRetry(url, limits)),
  };
}
