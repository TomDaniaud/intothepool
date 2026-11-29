import type { MetadataRoute } from "next";

/** L'app s'installe sur l'écran d'accueil et s'ouvre sans la barre du navigateur */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Intothepool",
    short_name: "Intothepool",
    description: "Engagements, séries et résultats de natation en direct.",
    lang: "fr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0e1f33",
    theme_color: "#0e1f33",
    icons: [
      { src: "/pwa-icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa-icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pwa-icon/maskable-512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
