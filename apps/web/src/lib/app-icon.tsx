import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ImageResponse } from "next/og";

/** Logo blanc (public/logo.svg), cadré sur son tracé */
const LOGO = `data:image/svg+xml;base64,${readFileSync(join(process.cwd(), "public/logo.svg")).toString("base64")}`;

/**
 * Icône de l'app : le logo en blanc sur le fond encre.
 * Le dessin est recentré (son tracé est décalé dans le fichier) et garde une marge que les
 * lanceurs peuvent arrondir ; `safe` le réduit encore pour la zone sûre d'une icône « maskable ».
 */
export function appIcon(size: number, safe = false) {
  // Marges laissées aux lanceurs qui arrondissent ou rognent l'icône
  const logo = size * (safe ? 0.56 : 0.64);
  // Le tracé n'est pas centré dans son cadre : son centre est 4 % plus à droite
  const nudge = -logo * 0.04;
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
      <img
        src={LOGO}
        width={logo}
        height={(logo * 640) / 620}
        alt=""
        style={{ marginLeft: nudge * 2 }}
      />
    </div>,
    { width: size, height: size },
  );
}
