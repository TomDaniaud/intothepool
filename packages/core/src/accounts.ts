/**
 * Comptes : niveau d'accès (classic < premium < admin < superadmin) et réglages, en base.
 * Les identités viennent de Neon Auth (schéma `neon_auth`), lues par valeur sans clé étrangère.
 */
import { eq, inArray, sql } from "drizzle-orm";
import type { Database } from "./db/client";
import {
  ACCOUNT_PROFILES,
  ACCOUNT_ROLES,
  accountSettings,
  follows,
  pushSent,
  pushSubscriptions,
  SYNC_ALERTS,
} from "./db/schema";
import {
  type AccountProfile,
  isNotificationType,
  type NotificationPrefs,
  type NotificationType,
  resolveNotifications,
  resolveSelfNotifications,
  selfKey,
} from "./notifications/types";

export type AccountRole = (typeof ACCOUNT_ROLES)[number];
export type SyncAlerts = (typeof SYNC_ALERTS)[number];
export { ACCOUNT_ROLES, SYNC_ALERTS };

export interface Account {
  role: AccountRole;
  syncAlerts: SyncAlerts;
  /** null tant que le compte n'a pas dit s'il est nageur */
  profile: AccountProfile | null;
  swimmerIuf: string | null;
  /** Réglages effectifs de chaque type de notification, pour les nageurs suivis */
  notifications: Record<NotificationType, boolean>;
  /** Réglages effectifs pour sa propre fiche (compte nageur) */
  selfNotifications: Record<NotificationType, boolean>;
}

const DEFAULT_ACCOUNT: Account = {
  role: "classic",
  syncAlerts: "errors",
  profile: null,
  swimmerIuf: null,
  notifications: resolveNotifications(null, {}),
  selfNotifications: resolveSelfNotifications({}),
};

export const isAccountProfile = (v: unknown): v is AccountProfile =>
  typeof v === "string" && (ACCOUNT_PROFILES as readonly string[]).includes(v);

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
  return row
    ? {
        role: row.role,
        syncAlerts: row.syncAlerts,
        profile: row.profile,
        swimmerIuf: row.swimmerIuf,
        notifications: resolveNotifications(row.profile, row.notifications),
        selfNotifications: resolveSelfNotifications(row.notifications),
      }
    : DEFAULT_ACCOUNT;
}

/**
 * Profil du compte : nageur (lié à sa fiche, qu'il suit alors automatiquement) ou visiteur.
 * Les choix de notifications déjà faits sont gardés ; les autres suivent le nouveau profil.
 */
export async function setAccountProfile(
  db: Database,
  userId: string,
  profile: AccountProfile,
  swimmerIuf: string | null,
) {
  const iuf = profile === "swimmer" ? swimmerIuf : null;
  await db
    .insert(accountSettings)
    .values({ userId, profile, swimmerIuf: iuf })
    .onConflictDoUpdate({
      target: accountSettings.userId,
      set: { profile, swimmerIuf: iuf, updatedAt: new Date() },
    });
  if (iuf) await db.insert(follows).values({ userId, swimmerIuf: iuf }).onConflictDoNothing();
}

export type NotificationScope = "followed" | "self";
export const isNotificationScope = (v: unknown): v is NotificationScope =>
  v === "followed" || v === "self";

/** Active ou coupe un type de notification, pour les nageurs suivis ou pour sa propre fiche */
export async function setNotificationChoice(
  db: Database,
  userId: string,
  type: NotificationType,
  enabled: boolean,
  scope: NotificationScope = "followed",
) {
  if (!isNotificationType(type)) throw new Error(`Type inconnu : ${type}`);
  const key = scope === "self" ? selfKey(type) : type;
  const patch = sql`jsonb_build_object(${key}::text, ${enabled}::boolean)`;
  await db
    .insert(accountSettings)
    .values({ userId, notifications: { [key]: enabled } })
    .onConflictDoUpdate({
      target: accountSettings.userId,
      set: {
        notifications: sql`${accountSettings.notifications} || ${patch}`,
        updatedAt: new Date(),
      },
    });
}

/** Réglages effectifs de plusieurs comptes (comptes sans ligne : visiteur par défaut) */
export async function getNotificationSettings(
  db: Database,
  userIds: string[],
): Promise<Map<string, NotificationPrefs>> {
  const prefs = (
    profile: AccountProfile | null,
    swimmerIuf: string | null,
    choices: Record<string, boolean>,
  ): NotificationPrefs => ({
    followed: resolveNotifications(profile, choices),
    self: resolveSelfNotifications(choices),
    swimmerIuf: profile === "swimmer" ? swimmerIuf : null,
  });
  const map = new Map(userIds.map((id) => [id, prefs(null, null, {})]));
  if (userIds.length === 0) return map;
  const rows = await db
    .select({
      userId: accountSettings.userId,
      profile: accountSettings.profile,
      swimmerIuf: accountSettings.swimmerIuf,
      notifications: accountSettings.notifications,
    })
    .from(accountSettings)
    .where(inArray(accountSettings.userId, userIds));
  for (const r of rows) map.set(r.userId, prefs(r.profile, r.swimmerIuf, r.notifications));
  return map;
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

/**
 * Supprime un compte et tout ce qui s'y rattache, en une seule transaction : nageurs suivis,
 * appareils abonnés, journal des notifications, réglages, puis l'identité Neon Auth
 * (sessions et mot de passe partent en cascade). Rien n'est conservé.
 */
export async function deleteAccount(db: Database, userId: string): Promise<void> {
  await db.batch([
    db.delete(follows).where(eq(follows.userId, userId)),
    db.delete(pushSubscriptions).where(eq(pushSubscriptions.userId, userId)),
    db.delete(pushSent).where(eq(pushSent.userId, userId)),
    db.delete(accountSettings).where(eq(accountSettings.userId, userId)),
    db.execute(sql`delete from neon_auth."user" where id::text = ${userId}`),
  ]);
}
