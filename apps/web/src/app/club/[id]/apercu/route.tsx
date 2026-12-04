import { getClub, listClubCompetitions, listClubSwimmers } from "@intothepool/core";
import { ALL_LEVELS, ogImage } from "@/lib/og";
import { getDb } from "@/lib/server";
import { clubIdFrom } from "../header";

/** Aperçu d'un club quand son lien est partagé (1200 × 630) : nom, région, chiffres clés */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = clubIdFrom((await params).id);
  if (!id) return new Response("Not found", { status: 404 });
  const db = getDb();
  const club = await getClub(db, id);
  if (!club) return new Response("Not found", { status: 404 });
  const [swimmers, competitions] = await Promise.all([
    listClubSwimmers(db, id),
    listClubCompetitions(db, id),
  ]);
  // Nom long coupé en deux lignes équilibrées
  const words = club.name.split(" ");
  const half = Math.ceil(words.length / 2);
  const title =
    club.name.length > 22
      ? [words.slice(0, half).join(" "), words.slice(half).join(" ")]
      : [club.name];
  return ogImage({
    band: ALL_LEVELS,
    chip: { label: "Club", bg: "#ffffff", fg: "#0e1f33" },
    eyebrow: club.region ?? undefined,
    title,
    stats: [
      ...(swimmers.length
        ? [{ value: String(swimmers.length), label: swimmers.length > 1 ? "nageurs" : "nageur" }]
        : []),
      ...(competitions.length
        ? [
            {
              value: String(competitions.length),
              label: competitions.length > 1 ? "compétitions récentes" : "compétition récente",
            },
          ]
        : []),
    ],
    footer: "Compétitions, engagements et résultats",
  });
}
