import "server-only";
import { getCompetition, getSwimmer } from "@intothepool/core";
import type { Metadata } from "next";
import { humanizeCategories, titleCase } from "@/lib/format";
import { capitalize } from "@/lib/result-card";
import { shareMetadata } from "@/lib/seo";
import { getDb } from "@/lib/server";

// Fiches de nageurs (souvent mineurs) : jamais indexées par les moteurs de recherche
const noindex: Metadata = { robots: { index: false, follow: false } };

const SECTIONS = {
  fiche: { title: "", text: "compétitions, résultats, moments et progression de la saison" },
  competitions: { title: "Compétitions", text: "toutes ses compétitions et ses résultats" },
  moments: { title: "Moments", text: "médailles et qualifications de la saison" },
  progression: { title: "Progression", text: "progression de ses temps, épreuve par épreuve" },
  qualifications: {
    title: "Qualifications",
    text: "ses temps face aux grilles de qualification des championnats de France",
  },
} as const;

/**
 * Titre et aperçu du lien d'une page de nageur : nom, club, section. Le lien partagé dans une
 * messagerie s'affiche avec l'image du nageur ; la page reste hors des moteurs de recherche.
 */
export async function swimmerMetadata(
  iuf: string,
  section: keyof typeof SECTIONS,
  competitionId?: string,
): Promise<Metadata> {
  if (!/^-?\d+$/.test(iuf)) return noindex;
  const db = getDb();
  const [swimmer, competition] = await Promise.all([
    getSwimmer(db, iuf),
    competitionId && /^\d+$/.test(competitionId) ? getCompetition(db, competitionId) : null,
  ]);
  if (!swimmer) return noindex;
  const name = `${capitalize(swimmer.firstName)} ${capitalize(swimmer.lastName)}`;
  const club = swimmer.club?.name ? ` (${swimmer.club.name})` : "";
  const place = competition
    ? ((competition.location ? titleCase(competition.location) : null) ??
      humanizeCategories(competition.name))
    : null;
  const { title: sectionTitle, text } = SECTIONS[section];
  const title = competition
    ? `${name} · ${place}`
    : sectionTitle
      ? `${name} · ${sectionTitle}`
      : name;
  const description = competition
    ? `${name}${club} à ${humanizeCategories(competition.name)} : horaires, séries, couloirs et résultats en direct.`
    : `${name}${club} : ${text}.`;
  return {
    title,
    description,
    ...shareMetadata({
      title,
      description,
      path: `/nageur/${iuf}${competitionId ? `/${competitionId}` : section === "fiche" ? "" : `/${section}`}`,
      image: `/apercu/nageur/${iuf}`,
      imageAlt: `${name}${club}`,
      type: "profile",
    }),
    ...noindex,
  };
}
