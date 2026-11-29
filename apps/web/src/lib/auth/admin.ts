import "server-only";
import type { CurrentUser } from "./server";

/**
 * Administrateurs : identifiants Neon Auth ou e-mails, séparés par des virgules,
 * dans `ADMIN_USER_IDS`. Sans la variable, personne n'est administrateur.
 */
export function isAdmin(user: CurrentUser | null): boolean {
  if (!user) return false;
  const allowed = (process.env.ADMIN_USER_IDS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(user.id.toLowerCase()) || allowed.includes(user.email.toLowerCase());
}
