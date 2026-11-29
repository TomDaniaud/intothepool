import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/site";

/**
 * Les pages qui nomment des nageurs restent explorables mais portent « noindex » : les bloquer ici
 * empêcherait les moteurs de lire cette consigne.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/compte", "/connexion"] }],
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
