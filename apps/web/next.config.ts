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
