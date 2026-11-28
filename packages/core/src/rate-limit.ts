/**
 * Limitation de débit à fenêtres fixes, stockée dans Postgres (aucun service supplémentaire).
 * Une seule requête atomique par fenêtre : insertion ou incrément, puis lecture du compteur.
 */
import { createHash } from "node:crypto";
import { lt, sql } from "drizzle-orm";
import type { Database } from "./db/client";
import { rateLimits } from "./db/schema";

export interface RateLimitRule {
  /** Nom de la règle, ex. "search-minute" */
  name: string;
  limit: number;
  windowSeconds: number;
}

export interface RateLimitResult {
  allowed: boolean;
  /** Secondes avant la fin de la fenêtre la plus contraignante dépassée */
  retryAfterSeconds: number;
}

/** Début de la fenêtre contenant `now` */
export function windowStart(now: Date, windowSeconds: number): Date {
  const size = windowSeconds * 1000;
  return new Date(Math.floor(now.getTime() / size) * size);
}

/**
 * Empreinte d'un visiteur : SHA-256(sel + jour + IP), tronquée.
 * Le jour dans le hachage empêche de suivre un visiteur d'un jour à l'autre.
 */
export function visitorFingerprint(ip: string, salt: string, now: Date = new Date()): string {
  const day = now.toISOString().slice(0, 10);
  return createHash("sha256").update(`${salt}|${day}|${ip}`).digest("hex").slice(0, 32);
}

/** Incrémente les compteurs de toutes les règles ; refuse si l'une est dépassée */
export async function consumeRateLimit(
  db: Database,
  visitor: string,
  rules: RateLimitRule[],
  now: Date = new Date(),
): Promise<RateLimitResult> {
  const counts = await Promise.all(
    rules.map(async (rule) => {
      const start = windowStart(now, rule.windowSeconds);
      const [row] = await db
        .insert(rateLimits)
        .values({ key: `${rule.name}:${visitor}`, windowStart: start, count: 1 })
        .onConflictDoUpdate({
          target: [rateLimits.key, rateLimits.windowStart],
          set: { count: sql`${rateLimits.count} + 1` },
        })
        .returning({ count: rateLimits.count });
      const resetsInMs = start.getTime() + rule.windowSeconds * 1000 - now.getTime();
      return {
        exceeded: (row?.count ?? 0) > rule.limit,
        retryAfterSeconds: Math.ceil(resetsInMs / 1000),
      };
    }),
  );
  const exceeded = counts.filter((c) => c.exceeded);
  return {
    allowed: exceeded.length === 0,
    retryAfterSeconds: Math.max(0, ...exceeded.map((c) => c.retryAfterSeconds)),
  };
}

/** Supprime les compteurs de plus d'un jour */
export async function purgeRateLimits(db: Database, now: Date = new Date()): Promise<void> {
  await db
    .delete(rateLimits)
    .where(lt(rateLimits.windowStart, new Date(now.getTime() - 24 * 3600 * 1000)));
}
