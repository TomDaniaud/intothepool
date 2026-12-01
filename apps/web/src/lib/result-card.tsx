import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  getResultCard,
  getStoredHistory,
  getSwimmerRaces,
  isFinal,
  isPersonalBest,
  isPodium,
  previousBest,
  qualificationStatus,
  type ResultCard,
  seasonStart,
} from "@intothepool/core";
import { ImageResponse } from "next/og";
import {
  categoryLabel,
  displayName,
  formatIsoDate,
  formatTime,
  humanizeCategories,
  raceLabel,
} from "@/lib/format";
import { getQualificationGrids } from "@/lib/qualification-grids";
import { getDb } from "@/lib/server";

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1920;

export const isResultId = (id: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

export interface CardData extends ResultCard {
  /** Record précédent, quand la course en bat un */
  previousBestCs: number | null;
  personalBest: boolean;
  podium: boolean;
  final: boolean;
  /** Championnats dont la course bat le temps de qualification */
  championships: string[];
}

/** Résultat et ce qu'il représente (record, podium, finale, qualification) */
export async function loadCard(resultId: string): Promise<CardData | null> {
  if (!isResultId(resultId)) return null;
  const db = getDb();
  const card = await getResultCard(db, resultId);
  if (!card) return null;
  const [races, history, grids] = await Promise.all([
    getSwimmerRaces(db, card.swimmer.iuf),
    getStoredHistory(db, card.swimmer.iuf),
    getQualificationGrids(),
  ]);
  // Qualifications : la course bat le temps de la grille de son bassin, pour l'âge du nageur
  const championships = qualificationStatus(
    grids,
    card.swimmer,
    [{ ...card.race, resultId: card.race.resultId }],
    seasonStart(card.race.date),
  )
    .filter((q) => q.qualified)
    .map((q) => q.gridName);
  const previous = previousBest(card.race, races, history);
  const personalBest = isPersonalBest(card.race, previous);
  return {
    ...card,
    previousBestCs: personalBest ? previous : null,
    personalBest,
    podium: isPodium(card.race),
    final: isFinal(card.race),
    championships: [...new Set(championships)],
  };
}

/** « LÉA » ou « léa » → « Léa » */
export const capitalize = (w: string) =>
  w.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (m) => m.toUpperCase());

export function placeLabel(rank: number | null, gender: string | null) {
  if (!rank) return null;
  return rank === 1 ? (gender === "F" ? "1re" : "1er") : `${rank}e`;
}

/** Texte court de la carte, pour le partage et l'aperçu des liens */
export function cardSummary(c: CardData): string {
  const name = displayName(c.swimmer.lastName, capitalize(c.swimmer.firstName));
  const place = placeLabel(c.race.rank, c.swimmer.gender);
  return [
    `${name} : ${formatTime(c.race.timeCs)} au ${raceLabel({ ...c.race, isRelay: false })}`,
    c.race.round,
    place ? `${place} sur ${c.rankedCount}${c.race.provisional ? " (provisoire)" : ""}` : null,
    c.personalBest ? "record personnel" : null,
    c.championships.length ? `qualifié : ${c.championships.join(", ")}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

// ---------------------------------------------------------------------------
// Image (format story 9:16)
// ---------------------------------------------------------------------------

const LOGO = `data:image/svg+xml;base64,${readFileSync(join(process.cwd(), "public/logo.svg")).toString("base64")}`;

const LEVEL: Record<string, { bg: string; fg: string; label: string }> = {
  DEPARTEMENTAL: { bg: "#00bfb3", fg: "#0e1f33", label: "Départemental" },
  REGIONAL: { bg: "#1f5bff", fg: "#ffffff", label: "Régional" },
  NATIONAL: { bg: "#6a3df0", fg: "#ffffff", label: "National" },
  INTERNATIONAL: { bg: "#f5b700", fg: "#0e1f33", label: "International" },
};
const MEDAL = ["#f2c230", "#c3ccd6", "#d9965b"];

type Font = { name: string; data: ArrayBuffer; weight: 600 | 800; style: "normal" };
let fonts: Promise<Font[]> | undefined;

/**
 * Polices du Design System (Barlow, Barlow Condensed) lues sur Google Fonts une fois par instance.
 * Sans user-agent de navigateur, l'API renvoie du TrueType, seul format accepté par next/og.
 * En cas d'échec, la police par défaut de next/og prend le relais.
 */
function loadFonts(): Promise<Font[]> {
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

const condensed = { fontFamily: "Barlow Condensed", fontWeight: 800 } as const;

export async function cardImage(c: CardData): Promise<ImageResponse> {
  const level = LEVEL[c.race.level] ?? (LEVEL.REGIONAL as (typeof LEVEL)[string]);
  const place = placeLabel(c.race.rank, c.swimmer.gender);
  const medal = c.podium && c.race.rank ? MEDAL[c.race.rank - 1] : undefined;
  const gain = c.previousBestCs !== null ? c.previousBestCs - c.race.timeCs : null;
  const first = capitalize(c.swimmer.firstName);
  const last = c.swimmer.lastName.toUpperCase();
  const race = raceLabel({ ...c.race, isRelay: false }).toUpperCase();
  const round = [c.race.round, categoryLabel(c.race.category)].filter(Boolean).join(" · ");

  return new ImageResponse(
    <div
      style={{
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        display: "flex",
        flexDirection: "column",
        background: "#0e1f33",
        color: "#ffffff",
        fontFamily: "Barlow",
        fontWeight: 600,
      }}
    >
      {/* Bande du niveau de compétition */}
      <div style={{ display: "flex", height: 24, background: level.bg }} />

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          flex: 1,
          padding: "88px 88px 0",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div
            style={{
              display: "flex",
              background: level.bg,
              color: level.fg,
              padding: "10px 22px",
              fontSize: 34,
              fontWeight: 800,
              textTransform: "uppercase",
              letterSpacing: 2,
            }}
          >
            {level.label}
          </div>
          <span style={{ fontSize: 34, color: "#9fb4cc" }}>{formatIsoDate(c.race.date)}</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", marginTop: 96 }}>
          <span style={{ ...condensed, fontSize: 110, lineHeight: 0.92 }}>{first}</span>
          <span style={{ ...condensed, fontSize: 130, lineHeight: 0.92 }}>{last}</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", marginTop: 72 }}>
          <span style={{ ...condensed, fontSize: 72, lineHeight: 1 }}>{race}</span>
          {round ? (
            <span style={{ fontSize: 40, color: "#c9d6e5", marginTop: 12 }}>{round}</span>
          ) : null}
        </div>

        {/* Le temps, donnée reine */}
        <div
          style={{
            display: "flex",
            marginTop: 64,
            ...condensed,
            fontSize: 300,
            lineHeight: 0.9,
            letterSpacing: -4,
          }}
        >
          {formatTime(c.race.timeCs)}
        </div>

        <div style={{ display: "flex", gap: 4, marginTop: 56 }}>
          {place ? (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                padding: "24px 32px",
                background: medal ?? "#17304d",
                color: medal ? "#0e1f33" : "#ffffff",
              }}
            >
              <span style={{ ...condensed, fontSize: 96, lineHeight: 1 }}>{place}</span>
              <span style={{ fontSize: 32 }}>
                {c.race.provisional
                  ? "classement provisoire"
                  : c.podium && c.race.rank
                    ? ["médaille d'or", "médaille d'argent", "médaille de bronze"][c.race.rank - 1]
                    : `sur ${c.rankedCount}`}
              </span>
            </div>
          ) : null}
          {c.race.points ? (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                padding: "24px 32px",
                background: "#22406a",
              }}
            >
              <span style={{ ...condensed, fontSize: 96, lineHeight: 1 }}>{c.race.points}</span>
              <span style={{ fontSize: 32, color: "#c9d6e5" }}>points</span>
            </div>
          ) : null}
        </div>

        {c.personalBest ? (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginTop: 40,
              padding: "28px 36px",
              background: "#f2c230",
              color: "#0e1f33",
            }}
          >
            <span style={{ ...condensed, fontSize: 64, textTransform: "uppercase" }}>
              Record personnel
            </span>
            {gain !== null && gain > 0 ? (
              <span style={{ ...condensed, fontSize: 64 }}>−{formatTime(gain)}</span>
            ) : null}
          </div>
        ) : null}

        {c.championships.length > 0 ? (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              marginTop: c.personalBest ? 4 : 40,
              padding: "24px 36px",
              background: "#6a3df0",
              color: "#ffffff",
            }}
          >
            <span style={{ ...condensed, fontSize: 56, textTransform: "uppercase" }}>
              {c.swimmer.gender === "F" ? "Qualifiée" : "Qualifié"}
            </span>
            <span style={{ fontSize: 36 }}>{c.championships.join(" · ")}</span>
          </div>
        ) : null}

        <div style={{ display: "flex", flexDirection: "column", marginTop: "auto", gap: 8 }}>
          <span style={{ ...condensed, fontSize: 56, textTransform: "uppercase" }}>
            {humanizeCategories(c.race.location ?? c.race.competitionName)}
          </span>
          {c.race.location ? (
            <span style={{ fontSize: 34, color: "#c9d6e5" }}>
              {humanizeCategories(c.race.competitionName)}
              {c.race.poolSize ? ` · bassin de ${c.race.poolSize}\u00a0m` : ""}
            </span>
          ) : null}
        </div>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 24,
          padding: "56px 88px 88px",
        }}
      >
        {/* biome-ignore lint/performance/noImgElement: rendu d'image côté serveur (next/og) */}
        <img src={LOGO} width={62} height={64} alt="" />
        <span style={{ ...condensed, fontSize: 44, textTransform: "uppercase", letterSpacing: 3 }}>
          Intothepool
        </span>
      </div>
    </div>,
    {
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
      fonts: await loadFonts(),
      headers: {
        // Compétition archivée : image figée, gardée un jour par le CDN ; sinon la place peut
        // encore changer, l'image est régénérée au plus toutes les 5 minutes
        "Cache-Control": c.race.provisional
          ? "public, max-age=60, s-maxage=300"
          : "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
      },
    },
  );
}
