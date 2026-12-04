import { ALL_LEVELS, ogImage } from "@/lib/og";

/** Aperçu par défaut des liens du site (pages sans image propre) */
export const alt = "Intothepool : engagements, séries et résultats de natation FFN en direct";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return ogImage({
    band: ALL_LEVELS,
    eyebrow: "Natation · données publiques de la FFN",
    title: ["Qui nage", "aujourd'hui ?"],
    subtitle: "Engagements, séries, résultats en direct et temps de qualification.",
    footer: "intothepool.fr",
    frozen: true,
  });
}
