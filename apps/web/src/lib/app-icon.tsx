import { ImageResponse } from "next/og";

/**
 * Icône de l'app : fond encre, trois lignes d'eau aux couleurs des niveaux, le nageur en tête.
 * `safe` réduit le dessin dans la zone sûre d'une icône « maskable » (Android la rogne en rond).
 */
export function appIcon(size: number, safe = false) {
  const s = size / 100;
  const inset = safe ? 0.72 : 0.86;
  const w = size * inset;
  const lane = 13 * s * inset;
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
      <div style={{ width: w, display: "flex", flexDirection: "column", gap: 9 * s * inset }}>
        {["#00bfb3", "#1f5bff", "#f5b700"].map((c, i) => (
          <div key={c} style={{ display: "flex", alignItems: "center", height: lane }}>
            <div style={{ height: lane, flex: 1, background: c }} />
            {i === 1 ? (
              // Le nageur en tête de sa ligne
              <div
                style={{
                  width: lane * 2.1,
                  height: lane * 2.1,
                  marginLeft: lane * 0.5,
                  borderRadius: "50%",
                  background: "#ffffff",
                }}
              />
            ) : (
              <div style={{ width: lane * 2.6 }} />
            )}
          </div>
        ))}
      </div>
    </div>,
    { width: size, height: size },
  );
}
