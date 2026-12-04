import "server-only";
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
import { condensed, imageCache, LEVEL, LOGO, loadFonts, MEDAL, ogImage, type Stat } from "@/lib/og";
import { getQualificationGrids } from "@/lib/qualification-grids";
import { getDb } from "@/lib/server";

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1920;
/** Marges des stories laissées aux interfaces des réseaux (≈ 13 % en haut et en bas) */
const SAFE_TOP = 250;
const SAFE_BOTTOM = 250;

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

export async function cardImage(c: CardData): Promise<ImageResponse> {
  const level = LEVEL[c.race.level] ?? (LEVEL.REGIONAL as (typeof LEVEL)[string]);
  const place = placeLabel(c.race.rank, c.swimmer.gender);
  const medal = c.podium && c.race.rank ? MEDAL[c.race.rank - 1] : undefined;
  const gain = c.previousBestCs !== null ? c.previousBestCs - c.race.timeCs : null;
  // Record et qualification à la fois : espacements resserrés pour tout garder en zone sûre
  const dense = c.personalBest && c.championships.length > 0;
  const first = capitalize(c.swimmer.firstName);
  const last = c.swimmer.lastName.toUpperCase();
  // Noms longs plus petits : toujours sur une ligne chacun quand c'est possible
  const firstSize = first.length > 14 ? 84 : 104;
  const lastSize = last.length > 18 ? 84 : last.length > 13 ? 100 : 122;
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
          // Zones sûres des stories (Instagram, Snapchat, WhatsApp) : ~250 px en haut (barre de
          // progression, profil) et en bas (champ de réponse) restent sans texte important
          padding: `${SAFE_TOP - 24}px 88px 0`,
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

        <div style={{ display: "flex", flexDirection: "column", marginTop: dense ? 48 : 72 }}>
          <span style={{ ...condensed, fontSize: firstSize, lineHeight: 0.92 }}>{first}</span>
          <span style={{ ...condensed, fontSize: lastSize, lineHeight: 0.92 }}>{last}</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", marginTop: dense ? 40 : 56 }}>
          <span style={{ ...condensed, fontSize: 72, lineHeight: 1 }}>{race}</span>
          {round ? (
            <span style={{ fontSize: 40, color: "#c9d6e5", marginTop: 12 }}>{round}</span>
          ) : null}
        </div>

        {/* Le temps, donnée reine */}
        <div
          style={{
            display: "flex",
            marginTop: dense ? 32 : 48,
            ...condensed,
            fontSize: dense ? 220 : 272,
            flexShrink: 0,
            lineHeight: 0.9,
            letterSpacing: -4,
          }}
        >
          {formatTime(c.race.timeCs)}
        </div>

        <div style={{ display: "flex", flexShrink: 0, gap: 4, marginTop: dense ? 32 : 48 }}>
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
              flexShrink: 0,
              marginTop: dense ? 24 : 40,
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
              flexShrink: 0,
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

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            marginTop: "auto",
            paddingTop: 32,
            gap: 8,
          }}
        >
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
          padding: `40px 88px ${SAFE_BOTTOM}px`,
        }}
      >
        {/* biome-ignore lint/performance/noImgElement: rendu d'image côté serveur (next/og) */}
        <img src={LOGO} width={67} height={64} alt="" />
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
        ...imageCache(!c.race.provisional),
        // Nageur souvent mineur : l'image n'entre jamais dans un moteur de recherche d'images
        "X-Robots-Tag": "noindex",
      },
    },
  );
}

// ---------------------------------------------------------------------------
// Aperçu du lien (paysage 1200 × 630) : la story ne s'affiche pas sans être rognée dans les
// messageries, qui attendent une image large
// ---------------------------------------------------------------------------

export async function cardPreview(c: CardData): Promise<ImageResponse> {
  const level = LEVEL[c.race.level] ?? (LEVEL.REGIONAL as (typeof LEVEL)[string]);
  const place = placeLabel(c.race.rank, c.swimmer.gender);
  const medal = c.podium && c.race.rank ? MEDAL[c.race.rank - 1] : undefined;
  const gain = c.previousBestCs !== null ? c.previousBestCs - c.race.timeCs : null;
  const stats: Stat[] = [
    {
      value: formatTime(c.race.timeCs),
      label: c.race.round ?? "temps",
      bg: "#ffffff",
      fg: "#0e1f33",
    },
    ...(place
      ? [
          {
            value: place,
            label: c.race.provisional ? "provisoire" : `sur ${c.rankedCount}`,
            ...(medal ? { bg: medal, fg: "#0e1f33" } : {}),
          },
        ]
      : []),
    ...(c.personalBest
      ? [
          {
            value: gain !== null && gain > 0 ? `−${formatTime(gain)}` : "RP",
            label: "record personnel",
            bg: "#f2c230",
            fg: "#0e1f33",
          },
        ]
      : []),
    ...(c.championships.length
      ? [
          {
            value: c.swimmer.gender === "F" ? "Qualifiée" : "Qualifié",
            label: c.championships[0] as string,
            bg: "#6a3df0",
          },
        ]
      : []),
  ];
  const image = await ogImage({
    band: [level.bg],
    chip: { label: level.label, bg: level.bg, fg: level.fg },
    eyebrow: `${formatIsoDate(c.race.date)} · ${humanizeCategories(c.race.location ?? c.race.competitionName)}`,
    title: [`${capitalize(c.swimmer.firstName)} ${c.swimmer.lastName.toUpperCase()}`],
    subtitle: [raceLabel({ ...c.race, isRelay: false }), categoryLabel(c.race.category)]
      .filter(Boolean)
      .join(" · "),
    stats,
    frozen: !c.race.provisional,
  });
  image.headers.set("X-Robots-Tag", "noindex");
  return image;
}
