import { ALL_LEVELS, MEDAL, ogImage } from "@/lib/og";
import { capitalize } from "@/lib/result-card";
import { loadSwimmer, season } from "../../../nageur/[iuf]/data";

/**
 * Aperçu d'une fiche nageur quand son lien est partagé (1200 × 630) : nom, club, médailles et
 * qualifications de la saison. Hors de /nageur/… pour que les robots d'aperçu qui lisent
 * robots.txt puissent la charger ; jamais indexée comme image (souvent des mineurs).
 */
export async function GET(_: Request, { params }: { params: Promise<{ iuf: string }> }) {
  const { iuf } = await params;
  if (!/^-?\d+$/.test(iuf)) return new Response("Not found", { status: 404 });
  const { swimmer, since, moments, live, upcoming, past } = await loadSwimmer(iuf);
  const medals = [1, 2, 3].map(
    (rank) => moments.filter((m) => m.kinds.includes("podium") && m.race.rank === rank).length,
  );
  const qualifications = new Set(moments.flatMap((m) => m.championships ?? [])).size;
  const records = moments.filter((m) => m.kinds.includes("record")).length;
  const competitions = [live, ...upcoming, ...past].filter((c) => c && c.startDate >= since).length;
  const image = await ogImage({
    band: ALL_LEVELS,
    eyebrow: swimmer.club?.name ?? undefined,
    title: [capitalize(swimmer.firstName), capitalize(swimmer.lastName)],
    stats: [
      ...medals.flatMap((n, i) =>
        n
          ? [
              {
                value: String(n),
                label: ["or", "argent", "bronze"][i] as string,
                bg: MEDAL[i],
                fg: "#0e1f33",
              },
            ]
          : [],
      ),
      ...(qualifications
        ? [{ value: String(qualifications), label: "qualif.", bg: "#6a3df0" }]
        : []),
      ...(records
        ? [{ value: String(records), label: records > 1 ? "records perso" : "record perso" }]
        : []),
      ...(competitions
        ? [
            {
              value: String(competitions),
              label: competitions > 1 ? "compétitions" : "compétition",
            },
          ]
        : []),
    ],
    footer: `Saison ${season(since)}`,
  });
  image.headers.set("X-Robots-Tag", "noindex");
  return image;
}
