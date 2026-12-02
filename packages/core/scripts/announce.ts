/**
 * Annonce envoyée par notification push à tous les appareils abonnés (changement d'adresse, etc.).
 *
 *   pnpm --filter @intothepool/core announce --title … --body … --url … --key clé            aperçu
 *   pnpm --filter @intothepool/core announce --title … --body … --url … --key clé --send     envoi
 *
 * Sans --send, rien n'est envoyé ni marqué : le script compte seulement les comptes et appareils.
 * Chaque compte ne reçoit l'annonce qu'une fois par --key, même si le script est relancé.
 * Variables : DATABASE_URL ; pour envoyer, NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY.
 */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import webpush from "web-push";
import { createDb } from "../src/db/client";
import { pushSubscriptions } from "../src/db/schema";
import { type PushSender, pushOnce } from "../src/push";

const rootEnv = resolve(import.meta.dirname, "../../../.env");
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const { values } = parseArgs({
  options: {
    title: { type: "string" },
    body: { type: "string" },
    url: { type: "string" },
    key: { type: "string" },
    send: { type: "boolean" },
  },
});

const { title, body, url, key } = values;
if (!title || !body || !url || !key) {
  console.error("Usage : announce --title … --body … --url … --key … [--send]");
  process.exit(1);
}

const db = createDb();
const devices = await db.select().from(pushSubscriptions);
const userIds = [...new Set(devices.map((d) => d.userId))];
console.log(`[announce] ${devices.length} appareil(s), ${userIds.length} compte(s)`);
console.log(`[announce] « ${title} » : ${body} → ${url}`);

if (!values.send) {
  console.log("[announce] aperçu seulement : rien n'a été envoyé (ajouter --send)");
  process.exit(0);
}

const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
const privateKey = process.env.VAPID_PRIVATE_KEY;
if (!publicKey || !privateKey) {
  console.error("[announce] clés VAPID manquantes : rien n'est envoyé");
  process.exit(1);
}
webpush.setVapidDetails(process.env.VAPID_SUBJECT ?? new URL(url).origin, publicKey, privateKey);
const send: PushSender = async (subscription, message) => {
  try {
    await webpush.sendNotification(subscription, JSON.stringify(message), { TTL: 86_400 });
    return "ok";
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return "gone";
    throw error;
  }
};
const reached = await pushOnce(db, send, userIds, `announce:${key}`, {
  title,
  body,
  url,
  tag: `announce-${key}`,
});
console.log(`[announce] envoyé à ${reached} appareil(s)`);
process.exit(0);
