import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/site";

/**
 * Robots qui collectent des pages pour entraîner des modèles d'IA : rien à lire ici. GPTBot a
 * parcouru des dizaines de milliers de fiches de nageurs en décembre 2026. Les moteurs de
 * recherche et les assistants qui citent leurs sources (OAI-SearchBot, ChatGPT-User,
 * Claude-SearchBot, Claude-User, PerplexityBot…) suivent la règle générale.
 */
const AI_TRAINING_BOTS = [
  "GPTBot",
  "ClaudeBot",
  "anthropic-ai",
  "CCBot",
  "Google-Extended",
  "Applebot-Extended",
  "Bytespider",
  "meta-externalagent",
  "FacebookBot",
  "cohere-ai",
  "cohere-training-data-crawler",
  "Diffbot",
  "AI2Bot",
  "Omgilibot",
  "Timpibot",
  "ImagesiftBot",
  "PanguBot",
  "Reflectionbot",
];

/**
 * Robots d'outils de référencement : ils recensent les liens pour leurs clients, sans amener de
 * visiteurs. Le 23/12/2026, les deux premiers et Reflectionbot faisaient 19 000 des 20 000 requêtes du
 * jour, presque toutes sur des fiches de nageurs, donc autant de lectures de la base.
 * Aussi refusés par proxy.ts.
 */
const SEO_TOOL_BOTS = ["SERankingBacklinksBot", "MJ12bot", "SemrushBot"];

/**
 * Les fiches de nageurs restent explorables mais portent « noindex » : les bloquer ici
 * empêcherait les moteurs de lire cette consigne. Leurs sous-pages (compétitions, moments,
 * frise d'une compétition…), aussi en noindex, ne sont pas explorées : des centaines de
 * milliers d'adresses sans intérêt pour un moteur.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/compte", "/connexion", "/nageur/*/"],
      },
      { userAgent: [...AI_TRAINING_BOTS, ...SEO_TOOL_BOTS], disallow: "/" },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
