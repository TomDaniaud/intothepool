import { ImageResponse } from "next/og";

/** Aperçu de la page Découvrir quand le lien est partagé (WhatsApp, messageries, réseaux) */
export const alt = "Intothepool : ne ratez plus une seule de ses courses";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

async function font(family: string, weight: number): Promise<ArrayBuffer | null> {
  try {
    const css = await fetch(
      `https://fonts.googleapis.com/css2?family=${family.replace(/ /g, "+")}:wght@${weight}`,
    ).then((r) => (r.ok ? r.text() : ""));
    const url = css.match(/src: url\((.+?)\) format\('(?:truetype|opentype)'\)/)?.[1];
    return url ? await fetch(url).then((r) => (r.ok ? r.arrayBuffer() : null)) : null;
  } catch {
    return null;
  }
}

export default async function Image() {
  const [condensed, body] = await Promise.all([font("Barlow Condensed", 800), font("Barlow", 600)]);
  const fonts = [
    condensed && { name: "Barlow Condensed", data: condensed, weight: 800 as const },
    body && { name: "Barlow", data: body, weight: 600 as const },
  ].filter((f) => f !== null && f !== undefined);
  const title = { fontFamily: "Barlow Condensed", fontWeight: 800 } as const;

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: "#0e1f33",
        color: "#ffffff",
        fontFamily: "Barlow",
        fontWeight: 600,
      }}
    >
      <div style={{ display: "flex", height: 16 }}>
        {["#00bfb3", "#1f5bff", "#6a3df0", "#f5b700"].map((c) => (
          <div key={c} style={{ flex: 1, background: c }} />
        ))}
      </div>
      <div style={{ display: "flex", flex: 1, padding: "64px 72px", gap: 56 }}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <span style={{ ...title, fontSize: 36, letterSpacing: 4, color: "#9fb4cc" }}>
            INTOTHEPOOL
          </span>
          <div
            style={{
              ...title,
              fontSize: 104,
              lineHeight: 0.9,
              marginTop: 28,
              display: "flex",
              flexDirection: "column",
            }}
          >
            <span>NE RATEZ PLUS</span>
            <span style={{ color: "#00bfb3" }}>UNE SEULE</span>
            <span>DE SES COURSES</span>
          </div>
          <span style={{ fontSize: 32, color: "#c9d6e5", marginTop: "auto" }}>
            Heure, série, couloir, résultats en direct. Gratuit.
          </span>
        </div>
        {/* Une notification, comme sur l'écran du téléphone */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            width: 380,
            gap: 4,
          }}
        >
          {[
            ["Léa Martin nage à 10:42", "100 Dos · série 3 · couloir 5", "#1f5bff"],
            ["Léa Martin : 1:14.37", "record personnel · 2e", "#f2c230"],
          ].map(([t, b, c]) => (
            <div
              key={t}
              style={{
                display: "flex",
                flexDirection: "column",
                background: "#ffffff",
                color: "#0e1f33",
                padding: "22px 26px",
                borderLeft: `10px solid ${c}`,
              }}
            >
              <span style={{ fontSize: 30, fontWeight: 600 }}>{t}</span>
              <span style={{ fontSize: 24, color: "#3d4e62" }}>{b}</span>
            </div>
          ))}
        </div>
      </div>
    </div>,
    { ...size, fonts },
  );
}
