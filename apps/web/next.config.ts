import { existsSync } from "node:fs";
import { resolve } from "node:path";
import type { NextConfig } from "next";

// En local, les variables sont dans le .env à la racine du monorepo (sur Vercel, dans le projet)
const rootEnv = resolve(process.cwd(), "../../.env");
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

/** Cache du CDN Vercel seul : `seconds` frais, puis `stale` servi pendant la relecture */
const cdnCache = (seconds: number, stale: number) => ({
  key: "Vercel-CDN-Cache-Control",
  value: `max-age=${seconds}, stale-while-revalidate=${stale}`,
});

const nextConfig: NextConfig = {
  reactCompiler: true,
  // Les paquets du workspace sont livrés en TypeScript source
  transpilePackages: ["@intothepool/core", "@intothepool/ffn", "@intothepool/studio"],
  // Le service worker est relu à chaque visite : une nouvelle version s'installe aussitôt
  async headers() {
    return [
      {
        // En-têtes de sécurité de toutes les pages
        source: "/:path*",
        headers: [
          // Le site ne s'affiche jamais dans le cadre d'un autre (détournement de clics)
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
          // Un fichier est lu selon son type déclaré, jamais deviné
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Les sites externes voient d'où l'on vient (le domaine), jamais la page exacte
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Ni caméra, ni micro, ni position : l'app n'en a pas besoin
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          // HTTPS obligatoire pendant deux ans, une fois le site visité
          { key: "Strict-Transport-Security", value: "max-age=63072000" },
        ],
      },
      // Pages publiques rendues à chaque demande (fiches nageur, nageurs d'un club) : le CDN de
      // Vercel les garde quelques minutes, sans écriture ISR. L'en-tête Vercel-CDN-Cache-Control
      // ne vaut que pour le CDN (le navigateur ne le voit pas) et Next ne le réécrit pas.
      // Progression et qualifications dépendent de la session : jamais mises en cache.
      ...["/nageur/:iuf", "/nageur/:iuf/:section(competitions|moments)", "/club/:id/nageurs"].map(
        (source) => ({ source, headers: [cdnCache(300, 600)] }),
      ),
      // Frise d'une compétition en direct (relue toutes les 2 min par la page) : une minute au plus
      { source: "/nageur/:iuf/:competitionId(\\d+)", headers: [cdnCache(60, 60)] },
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
};

export default nextConfig;
