/**
 * Règles d'accès : la consultation est ouverte, l'analyse est premium.
 * Elles s'appliquent côté serveur, dans core, jamais côté client.
 */
export type AccessLevel = "public" | "premium";

export interface Viewer {
  /** Absent pour un visiteur anonyme */
  userId?: string;
  isPremium: boolean;
}

export const ANONYMOUS: Viewer = { isPremium: false };

export function canAccess(level: AccessLevel, viewer: Viewer): boolean {
  return level === "public" || viewer.isPremium;
}

/** Jette une erreur métier si le visiteur n'a pas accès */
export function assertAccess(level: AccessLevel, viewer: Viewer): void {
  if (!canAccess(level, viewer)) {
    throw new AccessDeniedError(level);
  }
}

export class AccessDeniedError extends Error {
  readonly level: AccessLevel;
  constructor(level: AccessLevel) {
    super(`Contenu réservé (${level})`);
    this.name = "AccessDeniedError";
    this.level = level;
  }
}
