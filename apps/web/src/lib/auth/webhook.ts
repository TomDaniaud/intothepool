import "server-only";
import { createPublicKey, type JsonWebKey, type KeyObject, verify } from "node:crypto";

/** Au-delà, une requête signée est refusée (rejeu) : recommandation de Neon */
const MAX_AGE_MS = 5 * 60 * 1000;

let keys = new Map<string, KeyObject>();
let lastFetch = 0;

/** Clés publiques de Neon Auth, en cache ; relues si une clé inconnue arrive (rotation) */
async function publicKey(kid: string): Promise<KeyObject> {
  const cached = keys.get(kid);
  if (cached) return cached;
  // Une relecture au plus toutes les 30 s, pour qu'une signature fantaisiste n'en provoque pas
  if (Date.now() - lastFetch < 30_000) throw new Error(`Clé ${kid} inconnue`);
  lastFetch = Date.now();
  const base = process.env.NEON_AUTH_BASE_URL;
  if (!base) throw new Error("NEON_AUTH_BASE_URL manquant");
  const res = await fetch(`${base}/.well-known/jwks.json`, { cache: "no-store" });
  if (!res.ok) throw new Error(`JWKS indisponible (${res.status})`);
  const jwks = (await res.json()) as { keys: (JsonWebKey & { kid: string })[] };
  keys = new Map(jwks.keys.map((k) => [k.kid, createPublicKey({ key: k, format: "jwk" })]));
  const key = keys.get(kid);
  if (!key) throw new Error(`Clé ${kid} inconnue`);
  return key;
}

/**
 * Vérifie la signature d'un webhook Neon Auth (JWS détaché Ed25519) et renvoie le corps lu.
 * Lève une erreur si la signature est absente, fausse ou trop ancienne.
 */
export async function verifyNeonWebhook(rawBody: string, headers: Headers): Promise<unknown> {
  const signature = headers.get("x-neon-signature");
  const kid = headers.get("x-neon-signature-kid");
  const timestamp = headers.get("x-neon-timestamp");
  if (!signature || !kid || !timestamp) throw new Error("En-têtes de signature manquants");

  const age = Date.now() - Number.parseInt(timestamp, 10);
  if (!Number.isFinite(age) || age > MAX_AGE_MS || age < -MAX_AGE_MS)
    throw new Error("Horodatage hors délai");

  const [header, empty, sig] = signature.split(".");
  if (!header || empty !== "" || !sig) throw new Error("Signature mal formée");
  const payload = Buffer.from(`${timestamp}.${Buffer.from(rawBody).toString("base64url")}`);
  const signingInput = `${header}.${payload.toString("base64url")}`;
  const ok = verify(
    null,
    Buffer.from(signingInput),
    await publicKey(kid),
    Buffer.from(sig, "base64url"),
  );
  if (!ok) throw new Error("Signature invalide");
  return JSON.parse(rawBody);
}
