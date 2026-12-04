import { getCompetition, getCompetitionEvents, listCompetitionSwimmers } from "@intothepool/core";
import { formatShortRange, humanizeCategories } from "@/lib/format";
import { LEVEL, ogImage } from "@/lib/og";
import { competitionPlace } from "@/lib/seo-competition";
import { getDb } from "@/lib/server";

/**
 * Aperçu d'une compétition quand son lien est partagé (1200 × 630) : niveau, lieu, nom, dates,
 * bassin, nombre d'épreuves et d'engagés. Aucun nageur n'y est nommé.
 */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) return new Response("Not found", { status: 404 });
  const db = getDb();
  const competition = await getCompetition(db, id);
  if (!competition) return new Response("Not found", { status: 404 });
  const [events, swimmers] = await Promise.all([
    getCompetitionEvents(db, id),
    listCompetitionSwimmers(db, id),
  ]);
  const level = LEVEL[competition.level] ?? (LEVEL.REGIONAL as (typeof LEVEL)[string]);
  const place = competitionPlace(competition);
  const name = humanizeCategories(competition.name);
  return ogImage({
    band: [level.bg],
    chip: { label: level.label, bg: level.bg, fg: level.fg },
    eyebrow: formatShortRange(competition.startDate, competition.endDate),
    title: place ? [place] : [name],
    subtitle: place ? name : undefined,
    stats: [
      ...(competition.poolSize ? [{ value: `${competition.poolSize} m`, label: "bassin" }] : []),
      ...(events.length
        ? [{ value: String(events.length), label: events.length > 1 ? "épreuves" : "épreuve" }]
        : []),
      ...(swimmers.length
        ? [{ value: String(swimmers.length), label: swimmers.length > 1 ? "engagés" : "engagé" }]
        : []),
    ],
    footer: "Programme, séries et résultats en direct",
    frozen: competition.status === "frozen",
  });
}
