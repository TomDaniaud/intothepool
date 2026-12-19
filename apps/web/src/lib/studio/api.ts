import { RANKING_MAX_AGE, RANKING_MIN_AGE } from "@intothepool/ffn";
import { z } from "zod";

/** Réponses réservées au compte connecté : jamais gardées par un cache */
export const noStore = { "Cache-Control": "private, no-store" };

export const fail = (status: number, error: string) =>
  Response.json({ error }, { status, headers: noStore });

/** Critères d'un classement dans l'adresse, communs aux lectures du studio */
export const RankingParams = z.object({
  season: z.coerce.number().int(),
  pool: z.enum(["25", "50"]),
  gender: z.enum(["F", "M"]),
  distance: z.coerce.number().int(),
  stroke: z.enum(["NL", "DOS", "BRASSE", "PAP", "4N"]),
  age: z.coerce.number().int().min(RANKING_MIN_AGE).max(RANKING_MAX_AGE),
});
