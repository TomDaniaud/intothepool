/**
 * Notifications push : abonnements des appareils et envois déjà faits.
 * L'envoi lui-même (Web Push, clés VAPID) est fourni par l'appelant : la synchro en ligne de
 * commande, jamais l'app web.
 */
import { and, eq, inArray } from "drizzle-orm";
import type { Database } from "./db/client";
import { pushSent, pushSubscriptions } from "./db/schema";

export interface PushSubscriptionInput {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface PushMessage {
  title: string;
  body: string;
  /** Page ouverte au toucher */
  url: string;
  /** Une notification remplace la précédente de même tag sur l'appareil */
  tag?: string;
}

/** Envoie un message à un appareil ; renvoie "gone" si l'abonnement n'existe plus */
export type PushSender = (
  subscription: PushSubscriptionInput,
  message: PushMessage,
) => Promise<"ok" | "gone">;

export async function savePushSubscription(
  db: Database,
  userId: string,
  sub: PushSubscriptionInput,
): Promise<void> {
  await db
    .insert(pushSubscriptions)
    .values({ userId, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: { userId, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
    });
}

export async function deletePushSubscription(
  db: Database,
  userId: string,
  endpoint: string,
): Promise<void> {
  await db
    .delete(pushSubscriptions)
    .where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpoint, endpoint)));
}

/**
 * Envoie un message à tous les appareils des comptes donnés, une seule fois par compte et par
 * clé. Les abonnements expirés sont supprimés. Renvoie le nombre d'appareils atteints.
 */
export async function pushOnce(
  db: Database,
  send: PushSender,
  userIds: string[],
  key: string,
  message: PushMessage,
): Promise<number> {
  if (userIds.length === 0) return 0;
  // Réserve la clé d'abord : un passage concurrent ne renverra pas le même message
  const fresh = await db
    .insert(pushSent)
    .values(userIds.map((userId) => ({ userId, key })))
    .onConflictDoNothing()
    .returning({ userId: pushSent.userId });
  if (fresh.length === 0) return 0;
  const devices = await db
    .select()
    .from(pushSubscriptions)
    .where(
      inArray(
        pushSubscriptions.userId,
        fresh.map((f) => f.userId),
      ),
    );
  let reached = 0;
  for (const d of devices) {
    const outcome = await send(
      { endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } },
      message,
    ).catch(() => "error" as const);
    if (outcome === "ok") reached++;
    if (outcome === "gone")
      await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, d.id));
  }
  return reached;
}
