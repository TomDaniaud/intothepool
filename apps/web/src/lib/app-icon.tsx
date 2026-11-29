import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ImageResponse } from "next/og";

/** Logo blanc (public/logo.svg), cadré sur son tracé */
const LOGO = `data:image/svg+xml;base64,${readFileSync(join(process.cwd(), "public/logo.svg")).toString("base64")}`;

/**
 * Icône de l'app : le logo en blanc sur le fond encre.
 * `safe` réduit le dessin dans la zone sûre d'une icône « maskable » (Android la rogne en rond).
 */
export function appIcon(size: number, safe = false) {
  const logo = size * (safe ? 0.58 : 0.74);
  return new ImageResponse(
    <div
      style={{
        width: size,
        height: size,
        background: "#0e1f33",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {/* biome-ignore lint/performance/noImgElement: rendu d'image côté serveur (next/og) */}
      <img src={LOGO} width={logo} height={(logo * 640) / 620} alt="" />
    </div>,
    { width: size, height: size },
  );
}
