import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ImageResponse } from "next/og";

/**
 * Images d'aperçu des liens (Open Graph, 1200 × 630) : WhatsApp, iMessage, Messenger, réseaux.
 * Le format paysage est celui que toutes les messageries affichent sans rogner.
 */
export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

export const INK = "#0e1f33";
export const LOGO = `data:image/svg+xml;base64,${readFileSync(join(process.cwd(), "public/logo.svg")).toString("base64")}`;

/** Couleur et libellé de chaque niveau de compétition (Design System) */
export const LEVEL: Record<string, { bg: string; fg: string; label: string }> = {
  DEPARTEMENTAL: { bg: "#00bfb3", fg: "#0e1f33", label: "Départemental" },
  REGIONAL: { bg: "#1f5bff", fg: "#ffffff", label: "Régional" },
  NATIONAL: { bg: "#6a3df0", fg: "#ffffff", label: "National" },
  INTERNATIONAL: { bg: "#f5b700", fg: "#0e1f33", label: "International" },
};
export const ALL_LEVELS = ["#00bfb3", "#1f5bff", "#6a3df0", "#f5b700"];
export const MEDAL = ["#f2c230", "#c3ccd6", "#d9965b"];

type Font = { name: string; data: ArrayBuffer; weight: 600 | 800; style: "normal" };
let fonts: Promise<Font[]> | undefined;

/**
 * Polices du Design System (Barlow, Barlow Condensed) lues sur Google Fonts une fois par instance.
 * Sans user-agent de navigateur, l'API renvoie du TrueType, seul format accepté par next/og.
 * En cas d'échec, la police par défaut de next/og prend le relais.
 */
export function loadFonts(): Promise<Font[]> {
  fonts ??= Promise.all([
    googleFont("Barlow Condensed", 800),
    googleFont("Barlow", 600),
    googleFont("Barlow", 800),
  ])
    .then((list) => list.filter((f): f is Font => f !== null))
    .catch(() => {
      fonts = undefined;
      return [];
    });
  return fonts;
}

async function googleFont(family: string, weight: 600 | 800): Promise<Font | null> {
  const css = await fetch(
    `https://fonts.googleapis.com/css2?family=${family.replace(/ /g, "+")}:wght@${weight}`,
  ).then((r) => (r.ok ? r.text() : ""));
  const url = css.match(/src: url\((.+?)\) format\('(?:truetype|opentype)'\)/)?.[1];
  if (!url) return null;
  const data = await fetch(url).then((r) => (r.ok ? r.arrayBuffer() : null));
  return data ? { name: family, data, weight, style: "normal" } : null;
}

export const condensed = { fontFamily: "Barlow Condensed", fontWeight: 800 } as const;

/** En-têtes de cache : données figées un jour au CDN, sinon cinq minutes */
export const imageCache = (frozen: boolean) => ({
  "Cache-Control": frozen
    ? "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800"
    : "public, max-age=300, s-maxage=600, stale-while-revalidate=3600",
});

export interface Stat {
  value: string;
  label: string;
  /** Fond de la case (médaille, niveau) ; ardoise par défaut */
  bg?: string;
  fg?: string;
}

/**
 * Gabarit commun des aperçus : bande de couleur, surtitre, titre sur deux lignes au plus,
 * sous-titre, chiffres clés en cases, logo en pied.
 */
export async function ogImage({
  band,
  eyebrow,
  chip,
  title,
  subtitle,
  stats = [],
  footer,
  frozen = false,
}: {
  /** Couleurs de la bande du haut (une seule ou les quatre niveaux) */
  band: string[];
  eyebrow?: string;
  chip?: { label: string; bg: string; fg: string };
  title: string[];
  subtitle?: string;
  stats?: Stat[];
  footer?: string;
  frozen?: boolean;
}): Promise<ImageResponse> {
  const longest = Math.max(...title.map((t) => t.length));
  // Le titre tient sur la largeur utile (1072 px) : capitales condensées ≈ 0,52 em par signe
  const titleSize = Math.min(128, Math.floor(1072 / (Math.max(longest, 1) * 0.52)));
  return new ImageResponse(
    <div
      style={{
        width: OG_WIDTH,
        height: OG_HEIGHT,
        display: "flex",
        flexDirection: "column",
        background: INK,
        color: "#ffffff",
        fontFamily: "Barlow",
        fontWeight: 600,
      }}
    >
      <div style={{ display: "flex", height: 16 }}>
        {band.map((c, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: bandes fixes, jamais réordonnées
          <div key={i} style={{ flex: 1, background: c }} />
        ))}
      </div>
      <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: "48px 64px 0" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          {chip ? (
            <div
              style={{
                display: "flex",
                background: chip.bg,
                color: chip.fg,
                padding: "6px 16px",
                fontSize: 26,
                fontWeight: 800,
                textTransform: "uppercase",
                letterSpacing: 2,
              }}
            >
              {chip.label}
            </div>
          ) : null}
          {eyebrow ? <span style={{ fontSize: 28, color: "#9fb4cc" }}>{eyebrow}</span> : null}
        </div>
        <div
          style={{
            ...condensed,
            display: "flex",
            flexDirection: "column",
            fontSize: titleSize,
            lineHeight: 0.92,
            marginTop: 28,
            flexShrink: 0,
            textTransform: "uppercase",
          }}
        >
          {title.slice(0, 2).map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
        {subtitle ? (
          <span style={{ fontSize: 36, color: "#c9d6e5", marginTop: 20, flexShrink: 0 }}>
            {subtitle}
          </span>
        ) : null}
        {stats.length > 0 ? (
          <div style={{ display: "flex", gap: 4, marginTop: "auto", paddingTop: 24 }}>
            {stats.slice(0, 4).map((s) => (
              <div
                key={s.label}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  padding: "16px 28px",
                  background: s.bg ?? "#17304d",
                  color: s.fg ?? "#ffffff",
                }}
              >
                <span style={{ ...condensed, fontSize: 72, lineHeight: 1 }}>{s.value}</span>
                <span style={{ fontSize: 26 }}>{s.label}</span>
              </div>
            ))}
          </div>
        ) : null}
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "28px 64px 36px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          {/* biome-ignore lint/performance/noImgElement: rendu d'image côté serveur (next/og) */}
          <img src={LOGO} width={42} height={40} alt="" />
          <span style={{ ...condensed, fontSize: 32, letterSpacing: 3 }}>INTOTHEPOOL</span>
        </div>
        {footer ? <span style={{ fontSize: 24, color: "#9fb4cc" }}>{footer}</span> : null}
      </div>
    </div>,
    {
      width: OG_WIDTH,
      height: OG_HEIGHT,
      fonts: await loadFonts(),
      headers: imageCache(frozen),
    },
  );
}
