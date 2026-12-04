import type { Metadata } from "next";
import { absoluteUrl } from "./site";

export const SITE_NAME = "Intothepool";
export const SITE_DESCRIPTION =
  "Engagements, séries et résultats de natation en direct, à partir des données publiques de la FFN : programmes des compétitions, temps de qualification, suivi des nageurs.";

/** Mots-clés communs à tout le site ; chaque page ajoute les siens devant */
export const BASE_KEYWORDS = [
  "natation",
  "FFN",
  "résultats natation",
  "compétition natation",
  "LiveFFN",
  "engagements natation",
  "séries natation",
  "résultats en direct",
  "temps de qualification",
  "championnats de France de natation",
  "club de natation",
];

/** Mots-clés de la page puis ceux du site, sans doublon ni vide */
export const keywords = (...own: Array<string | null | undefined | false>) => [
  ...new Set([...own.filter((k): k is string => Boolean(k)), ...BASE_KEYWORDS]),
];

/** Organisation éditrice, référencée par les autres balisages (`@id`) */
export const ORGANIZATION_ID = absoluteUrl("/#organisation");
export const WEBSITE_ID = absoluteUrl("/#site");

export function siteGraph() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": ORGANIZATION_ID,
        name: SITE_NAME,
        url: absoluteUrl("/"),
        logo: {
          "@type": "ImageObject",
          url: absoluteUrl("/pwa-icon/512"),
          width: 512,
          height: 512,
        },
      },
      {
        "@type": "WebSite",
        "@id": WEBSITE_ID,
        name: SITE_NAME,
        url: absoluteUrl("/"),
        description: SITE_DESCRIPTION,
        inLanguage: "fr-FR",
        publisher: { "@id": ORGANIZATION_ID },
      },
    ],
  };
}

/** Fil d'Ariane schema.org, de l'accueil à la page */
export function breadcrumbs(items: Array<{ name: string; path: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [{ name: "Accueil", path: "/" }, ...items].map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

/**
 * Aperçu du lien partagé : Open Graph et carte X avec l'image paysage donnée.
 * Le titre est complet (sans le gabarit « · Intothepool »), comme l'affichent les messageries.
 */
export function shareMetadata({
  title,
  description,
  path,
  image,
  imageAlt,
  type = "website",
}: {
  title: string;
  description: string;
  path: string;
  image: string;
  imageAlt: string;
  type?: "website" | "article" | "profile";
}): Pick<Metadata, "openGraph" | "twitter"> {
  const images = [{ url: image, width: 1200, height: 630, alt: imageAlt, type: "image/png" }];
  return {
    openGraph: {
      type,
      siteName: SITE_NAME,
      locale: "fr_FR",
      url: path,
      title,
      description,
      images,
    },
    twitter: { card: "summary_large_image", title, description, images },
  };
}
