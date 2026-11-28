/**
 * Erreurs typées de la librairie.
 * Le consommateur réagit au `code`, jamais au message.
 */
export type FfnErrorCode =
  /** Échec réseau (DNS, connexion coupée…) */
  | "NETWORK"
  /** La source n'a pas répondu dans le délai imparti */
  | "TIMEOUT"
  /** Réponse HTTP en erreur (hors cas ci-dessous) */
  | "HTTP"
  /** La source nous refuse l'accès (403) ou nous limite (429) */
  | "BLOCKED"
  /** La ressource demandée n'existe pas */
  | "NOT_FOUND"
  /** La compétition n'est pas (ou plus) ouverte sur LiveFFN */
  | "COMPETITION_CLOSED"
  /** Le HTML ne correspond plus à ce que le parseur attend */
  | "SOURCE_CHANGED";

export class FfnError extends Error {
  readonly code: FfnErrorCode;
  readonly url: string | undefined;
  readonly status: number | undefined;

  constructor(
    code: FfnErrorCode,
    message: string,
    options: { url?: string; status?: number; cause?: unknown } = {},
  ) {
    super(message, { cause: options.cause });
    this.name = "FfnError";
    this.code = code;
    this.url = options.url;
    this.status = options.status;
  }

  /** Une nouvelle tentative a-t-elle une chance de réussir ? */
  get retryable(): boolean {
    if (this.code === "NETWORK" || this.code === "TIMEOUT") return true;
    // Un blocage ne se retente jamais : insister aggraverait la situation
    if (this.code === "BLOCKED") return false;
    if (this.code === "HTTP") return this.status !== undefined && this.status >= 500;
    return false;
  }
}

export function isFfnError(error: unknown): error is FfnError {
  return error instanceof FfnError;
}
