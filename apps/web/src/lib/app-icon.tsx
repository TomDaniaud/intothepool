import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ImageResponse } from "next/og";

/** Logo blanc (public/logo.svg), cadré au plus juste sur son tracé complet */
const LOGO = `data:image/svg+xml;base64,${readFileSync(join(process.cwd(), "public/logo.svg")).toString("base64")}`;

/**
 * Icône de l'app : le logo en blanc sur le fond encre.
 * Le fichier du logo est cadré au plus juste sur son tracé (rien n'est coupé, le dessin est
 * centré dans son cadre) : il suffit de le centrer dans l'icône. Il garde une marge que les
 * lanceurs peuvent arrondir ; `safe` le réduit encore pour la zone sûre d'une icône « maskable ».
 */
export function appIcon(size: number, safe = false) {
  // Largeur du logo : le reste est la marge laissée aux lanceurs qui arrondissent l'icône
  const logo = size * (safe ? 0.56 : 0.66);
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
      <img src={LOGO} width={logo} height={(logo * 619) / 651} alt="" />
    </div>,
    { width: size, height: size },
  );
}
