import {
  getCompetition,
  getCompetitionMedals,
  listCompetitionSwimmers,
  todayInParis,
} from "@intothepool/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/components/link";
import { Notice, StatusBadge } from "@/components/ui";
import { formatShortRange, humanizeCategories, titleCase } from "@/lib/format";
import {
  competitionBreadcrumbs,
  competitionMetadata,
  competitionPlace,
} from "@/lib/seo-competition";
import { getDb } from "@/lib/server";
import { absoluteUrl, JsonLd } from "@/lib/site";
import { CompetitionHeader } from "../header";

// Pendant la compétition, le tableau se complète au fil des résultats consultés
export const revalidate = 300;
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const competition = /^\d+$/.test(id) ? await getCompetition(getDb(), id) : null;
  if (!competition) return {};
  const place = competitionPlace(competition) ?? humanizeCategories(competition.name);
  return {
    ...competitionMetadata(competition, {
      title: `Médailles par club · ${place}`,
      description: `Tableau des médailles par club (or, argent, bronze) : ${humanizeCategories(competition.name)}, ${place}, ${formatShortRange(competition.startDate, competition.endDate).replace(/\.$/, "")}.`,
      path: `/competition/${id}/medailles`,
      extraKeywords: ["tableau des médailles", "classement des clubs", "podiums natation"],
    }),
    alternates: { canonical: `/competition/${id}/medailles` },
  };
}

const MEDALS = [
  { key: "gold", label: "Or", className: "bg-medal-gold" },
  { key: "silver", label: "Arg.", className: "bg-medal-silver" },
  { key: "bronze", label: "Br.", className: "bg-medal-bronze" },
] as const;

export default async function CompetitionMedalsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const db = getDb();
  const competition = await getCompetition(db, id);
  if (!competition) notFound();
  const frozen = competition.status === "frozen";
  const started = competition.startDate <= todayInParis();
  const [medals, swimmers] = await Promise.all([
    getCompetitionMedals(db, id),
    listCompetitionSwimmers(db, id),
  ]);
  const { clubs } = medals;
  // Avant l'archivage, seuls les tours déjà consultés sont en base
  const partial = !frozen;

  // Rang partagé en cas d'égalité parfaite
  const ranks: number[] = [];
  clubs.forEach((c, i) => {
    const p = clubs[i - 1];
    ranks.push(
      p && p.gold === c.gold && p.silver === c.silver && p.bronze === c.bronze
        ? (ranks[i - 1] as number)
        : i + 1,
    );
  });

  return (
    <main>
      <JsonLd
        data={competitionBreadcrumbs(competition, {
          name: "Médailles",
          path: `/competition/${id}/medailles`,
        })}
      />
      {clubs.length > 0 && (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: `Médailles par club · ${competitionPlace(competition) ?? humanizeCategories(competition.name)}`,
            about: { "@id": absoluteUrl(`/competition/${id}#evenement`) },
            numberOfItems: clubs.length,
            itemListOrder: "https://schema.org/ItemListOrderDescending",
            itemListElement: clubs.slice(0, 50).map((c, i) => ({
              "@type": "ListItem",
              position: ranks[i],
              item: {
                "@type": "SportsOrganization",
                name: c.name,
                sport: "Natation",
                ...(c.id ? { url: absoluteUrl(`/club/${encodeURIComponent(c.id)}`) } : {}),
              },
              description: `${c.gold} or, ${c.silver} argent, ${c.bronze} bronze`,
            })),
          }}
        />
      )}
      <CompetitionHeader competition={competition} view="medailles" swimmers={swimmers.length} />
      {partial && started && (
        <div className="flex items-start gap-3 bg-level-int-tint px-4 py-3">
          <StatusBadge tone="partial">Résultats partiels</StatusBadge>
          <p className="text-[0.8125rem] leading-snug text-ink">
            Tableau provisoire : {medals.ranked} tour{medals.ranked > 1 ? "s" : ""} à médailles
            classé{medals.ranked > 1 ? "s" : ""} sur {medals.rounds}. Il sera complet une fois la
            compétition terminée et archivée.
          </p>
        </div>
      )}
      {!started && !frozen ? (
        <Notice>Les médailles apparaîtront dès les premières finales.</Notice>
      ) : clubs.length === 0 ? (
        <Notice>
          {frozen
            ? "Aucun podium n'a été retrouvé dans les résultats archivés."
            : "Aucun podium n'est encore connu."}
        </Notice>
      ) : (
        <>
          <div>
            <table className="w-full table-fixed border-collapse">
              <caption className="sr-only">Médailles par club</caption>
              <colgroup>
                <col className="w-8" />
                <col />
                <col className="w-9" />
                <col className="w-9" />
                <col className="w-9" />
              </colgroup>
              <thead>
                <tr className="bg-tile-soft">
                  <th scope="col" className="label-band pt-2.5 pb-2 pl-1 text-center">
                    #
                  </th>
                  <th scope="col" className="label-band pt-2.5 pr-2 pb-2 pl-1 text-left">
                    Club
                  </th>
                  {MEDALS.map((m) => (
                    <th
                      key={m.key}
                      scope="col"
                      className={`text-center text-[0.6875rem] font-bold uppercase text-ink ${m.className}`}
                    >
                      {m.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {clubs.map((c, i) => (
                  <tr key={c.id ?? c.name} className="border-b border-line">
                    <td className="h-12 pl-1 text-center text-base font-bold tabular-nums text-text-secondary">
                      {ranks[i]}
                    </td>
                    <th scope="row" className="truncate py-2.5 pr-2 pl-1 text-left">
                      {c.id ? (
                        <Link
                          href={`/club/${encodeURIComponent(c.id)}`}
                          className="text-[0.9375rem] font-semibold"
                        >
                          {titleCase(c.name)}
                        </Link>
                      ) : (
                        <span className="text-[0.9375rem] font-semibold">{titleCase(c.name)}</span>
                      )}
                    </th>
                    {MEDALS.map((m) => (
                      <td
                        key={m.key}
                        className={`text-center text-base font-bold tabular-nums ${
                          c[m.key] === 0 ? "text-text-disabled" : ""
                        }`}
                      >
                        {c[m.key] === 0 ? "–" : c[m.key]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="px-4 pt-4 pb-6 text-xs leading-relaxed text-text-muted">
            Podiums des finales A et des épreuves classées en un seul tour, relais compris ; les
            hors-concours ne comptent pas. Un nageur est rattaché au dernier club connu.
          </p>
        </>
      )}
    </main>
  );
}
