import "server-only";
import { type Account, getAccount, roleAtLeast, setAccountRole } from "@intothepool/core";
import { getDb } from "@/lib/server";
import type { CurrentUser } from "./server";

/**
 * Superadministrateurs de départ : identifiants Neon Auth ou e-mails, séparés par des
 * virgules, dans `ADMIN_USER_IDS`. Ils sont promus en base à leur première visite ; ensuite,
 * les niveaux de tous les comptes se gèrent depuis l'administration.
 */
function isBootstrapSuperadmin(user: CurrentUser): boolean {
  const allowed = (process.env.ADMIN_USER_IDS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(user.id.toLowerCase()) || allowed.includes(user.email.toLowerCase());
}

/** Niveau et réglages du compte connecté (classic sans ligne en base) */
export async function getUserAccount(user: CurrentUser | null): Promise<Account | null> {
  if (!user) return null;
  const db = getDb();
  const account = await getAccount(db, user.id);
  if (account.role !== "superadmin" && isBootstrapSuperadmin(user)) {
    await setAccountRole(db, user.id, "superadmin");
    return { ...account, role: "superadmin" };
  }
  return account;
}

export const isAdminAccount = (account: Account | null) =>
  account !== null && roleAtLeast(account.role, "admin");
