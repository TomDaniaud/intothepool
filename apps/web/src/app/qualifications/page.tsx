import type { Metadata } from "next";
import Link from "next/link";
import { Chevron, Notice, PageHeader } from "@/components/ui";
import { getQualificationGrids } from "@/lib/qualification-grids";
import { breadcrumbs, keywords, shareMetadata } from "@/lib/seo";
import { absoluteUrl, JsonLd } from "@/lib/site";

export const revalidate = 86400;
const DESCRIPTION =
  "Les temps à réaliser pour se qualifier aux championnats de France de natation, par âge et par épreuve, d'après les grilles de la FFN.";
export const metadata: Metadata = {
  title: "Grilles de qualification",
  description: DESCRIPTION,
  alternates: { canonical: "/qualifications" },
  keywords: keywords(
    "grilles de qualification natation",
    "temps qualificatifs FFN",
    "temps de qualification championnats de France",
    "championnats de France jeunes",
    "championnats de France élite",
  ),
  ...shareMetadata({
    title: "Grilles de qualification aux championnats de France",
    description: DESCRIPTION,
    path: "/qualifications",
    image: "/qualifications/apercu",
    imageAlt: "Grilles de qualification aux championnats de France de natation",
  }),
};

/** Liste des grilles de qualification nationales de la saison */
export default async function QualificationsPage() {
  const grids = await getQualificationGrids();
  const season = grids[0]?.season;
  return (
    <main>
      <JsonLd data={breadcrumbs([{ name: "Grilles de qualification", path: "/qualifications" }])} />
      {grids.length > 0 && (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: "Grilles de qualification aux championnats de France",
            numberOfItems: grids.length,
            itemListElement: grids.map((g, i) => ({
              "@type": "ListItem",
              position: i + 1,
              name: g.name,
              url: absoluteUrl(`/qualifications/${g.id}`),
            })),
          }}
        />
      )}
      <PageHeader back={{ href: "/", label: "Accueil" }}>
        <h1 className="display-l mt-1 uppercase">Grilles de qualification</h1>
        <p className="text-[0.9375rem] text-on-ink-secondary">
          Les temps à réaliser pour les championnats de France
          {season ? `, saison ${season - 1}-${season}` : ""}, d'après la FFN.
        </p>
      </PageHeader>
      {grids.length === 0 ? (
        <div className="pt-5">
          <Notice tone="warning">Les grilles sont momentanément indisponibles.</Notice>
        </div>
      ) : (
        <ul className="flex flex-col border-t border-line">
          {grids.map((g) => (
            <li key={g.id}>
              <Link
                href={`/qualifications/${g.id}`}
                className="flex items-center justify-between gap-3 border-b border-line px-4 py-3.5"
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="display-xs uppercase">{g.name}</span>
                  <span className="text-[0.8125rem] text-text-muted">
                    {g.poolSize ? `Bassin de ${g.poolSize} m` : "Bassin non précisé"}
                    {g.sections.every((s) => s.rows.every((r) => r.cells.every((c) => !c?.timeCs)))
                      ? " · sélection au classement"
                      : ""}
                  </span>
                </span>
                <Chevron />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
