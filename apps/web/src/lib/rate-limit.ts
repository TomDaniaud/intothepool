import "server-only";
import { consumeRateLimit, type RateLimitRule, visitorFingerprint } from "@intothepool/core";
import { getDb } from "./server";

/**
 * Règles par usage. Seules les requêtes qui atteignent le serveur (pas celles servies
 * par le cache CDN) sont comptées : une recherche déjà en cache ne coûte rien.
 */
const RULES: Record<"search" | "live", RateLimitRule[]> = {
  // Recherche de nageurs : empêche d'aspirer l'annuaire
  search: [
    { name: "search-min", limit: 20, windowSeconds: 60 },
    { name: "search-day", limit: 300, windowSeconds: 86_400 },
  ],
  // Séries et résultats en direct : protège LiveFFN des appels en rafale
  live: [
    { name: "live-min", limit: 60, windowSeconds: 60 },
    { name: "live-day", limit: 1_000, windowSeconds: 86_400 },
  ],
};

const DEFAULT_SALT = "intothepool-rate-limit";

function clientIp(request: Request): string {
  const headers = request.headers;
  const forwarded = headers.get("x-vercel-forwarded-for") ?? headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || headers.get("x-real-ip") || "local";
}

/**
 * Renvoie une réponse 429 si le visiteur a dépassé sa limite, sinon null.
 * En cas d'erreur de la base, on laisse passer (la limitation ne doit pas casser le site).
 */
export async function rateLimit(
  request: Request,
  kind: keyof typeof RULES,
): Promise<Response | null> {
  try {
    const visitor = visitorFingerprint(
      clientIp(request),
      // Le dépôt est public : sans RATE_LIMIT_SALT, on retombe sur un secret du serveur,
      // jamais sur la valeur écrite ici, sinon une empreinte d'IP se retrouverait par essais
      process.env.RATE_LIMIT_SALT ?? process.env.NEON_AUTH_COOKIE_SECRET ?? DEFAULT_SALT,
    );
    const result = await consumeRateLimit(getDb(), visitor, RULES[kind]);
    if (result.allowed) return null;
    return Response.json(
      { error: "rate_limited" },
      {
        status: 429,
        headers: { "Retry-After": String(result.retryAfterSeconds), "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    console.error("Limitation de débit indisponible", error);
    return null;
  }
}
