import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  // Les paquets du workspace sont livrés en TypeScript source
  transpilePackages: ["@intothepool/core", "@intothepool/ffn"],
};

export default nextConfig;
