import { existsSync } from "node:fs";
import { resolve } from "node:path";
import type { NextConfig } from "next";

// En local, les variables sont dans le .env à la racine du monorepo (sur Vercel, dans le projet)
const rootEnv = resolve(process.cwd(), "../../.env");
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const nextConfig: NextConfig = {
  reactCompiler: true,
  // Les paquets du workspace sont livrés en TypeScript source
  transpilePackages: ["@intothepool/core", "@intothepool/ffn"],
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
