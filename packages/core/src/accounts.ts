/**
 * Comptes : niveau d'accès (classic < premium < admin < superadmin) et réglages, en base.
 * Les identités viennent de Neon Auth (schéma `neon_auth`), lues par valeur sans clé étrangère.
 */
import { eq, inArray, sql } from "drizzle-orm";
import type { Database } from "./db/client";
import { ACCOUNT_ROLES, accountSettings, SYNC_ALERTS } from "./db/schema";

export type AccountRole = (typeof ACCOUNT_ROLES)[number];
export type SyncAlerts = (typeof SYNC_ALERTS)[number];
export { ACCOUNT_ROLES, SYNC_ALERTS };

export interface Account {
  role: AccountRole;
  syncAlerts: SyncAlerts;
}

const DEFAULT_ACCOUNT: Account = { role: "classic", syncAlerts: "errors" };

/** Vrai si `role` vaut au moins `min` */
export function roleAtLeast(role: AccountRole, min: AccountRole): boolean {
  return ACCOUNT_ROLES.indexOf(role) >= ACCOUNT_ROLES.indexOf(min);
}

export const isAccountRole = (v: unknown): v is AccountRole =>
  typeof v === "string" && (ACCOUNT_ROLES as readonly string[]).includes(v);
export const isSyncAlerts = (v: unknown): v is SyncAlerts =>
  typeof v === "string" && (SYNC_ALERTS as readonly string[]).includes(v);

export async function getAccount(db: Database, userId: string): Promise<Account> {
  const [row] = await db.select().from(accountSettings).where(eq(accountSettings.userId, userId));
  return row ? { role: row.role, syncAlerts: row.syncAlerts } : DEFAULT_ACCOUNT;
}

export async function setAccountRole(db: Database, userId: string, role: AccountRole) {
  await db
    .insert(accountSettings)
    .values({ userId, role })
    .onConflictDoUpdate({ target: accountSettings.userId, set: { role, updatedAt: new Date() } });
}

export async function setSyncAlerts(db: Database, userId: string, syncAlerts: SyncAlerts) {
  await db
    .insert(accountSettings)
    .values({ userId, syncAlerts })
    .onConflictDoUpdate({
      target: accountSettings.userId,
      set: { syncAlerts, updatedAt: new Date() },
    });
}

export interface AccountRow {
  userId: string;
  email: string;
  name: string | null;
  role: AccountRole;
  createdAt: Date | null;
}

/** Tous les comptes Neon Auth avec leur niveau (administration) */
export async function listAccounts(db: Database): Promise<AccountRow[]> {
  const result = await db.execute(sql`
    select u.id::text as "userId", u.email, u.name, u."createdAt" as "createdAt",
           coalesce(s.role, 'classic') as role
    from neon_auth."user" u
    left join account_settings s on s.user_id = u.id::text
    order by u."createdAt" asc`);
  const rows =
    (result as unknown as { rows?: AccountRow[] }).rows ?? (result as unknown as AccountRow[]);
  return rows.map((r) => ({
    ...r,
    role: isAccountRole(r.role) ? r.role : "classic",
    createdAt: r.createdAt ? new Date(r.createdAt) : null,
  }));
}

/** Comptes à prévenir d'un passage de synchro : administrateurs, selon leur réglage */
export async function listSyncAlertRecipients(db: Database, failed: boolean): Promise<string[]> {
  const rows = await db
    .select({ userId: accountSettings.userId, syncAlerts: accountSettings.syncAlerts })
    .from(accountSettings)
    .where(inArray(accountSettings.role, ["admin", "superadmin"]));
  return rows
    .filter((r) => r.syncAlerts === "all" || (failed && r.syncAlerts === "errors"))
    .map((r) => r.userId);
}
