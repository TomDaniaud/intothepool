import type { Metadata } from "next";
import { ListRow, Notice, PageHeader, PageTitle, SectionTitle } from "@/components/ui";
import { INTERNATIONAL_GRIDS, INTERNATIONAL_SEASON } from "@/lib/international-grids";
import { getQualificationGrids } from "@/lib/qualification-grids";
import { breadcrumbs, keywords, shareMetadata } from "@/lib/seo";
import { absoluteUrl, JsonLd } from "@/lib/site";

export const revalidate = 86400;
const DESCRIPTION =
  "Les temps à réaliser pour se qualifier aux championnats de France de natation, par âge et par épreuve, et les temps de sélection en équipe de France pour les championnats d'Europe et du monde, d'après la FFN.";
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
    "temps de sélection championnats du monde",
    "temps de sélection championnats d'Europe",
  ),
  ...shareMetadata({
    title: "Grilles de qualification : France, Europe et monde",
    description: DESCRIPTION,
    path: "/qualifications",
    image: "/qualifications/apercu",
    imageAlt:
      "Grilles de qualification aux championnats de France, d'Europe et du monde de natation",
  }),
};

/** Liste des grilles de qualification : championnats nationaux, puis Europe et monde */
export default async function QualificationsPage() {
  const grids = await getQualificationGrids();
  const season = grids[0]?.season;
  const all = [...grids, ...INTERNATIONAL_GRIDS];
  return (
    <main>
      <JsonLd data={breadcrumbs([{ name: "Grilles de qualification", path: "/qualifications" }])} />
      {all.length > 0 && (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: "Grilles de qualification aux championnats de France, d'Europe et du monde",
            numberOfItems: all.length,
            itemListElement: all.map((g, i) => ({
              "@type": "ListItem",
              position: i + 1,
              name: g.name,
              url: absoluteUrl(`/qualifications/${g.id}`),
            })),
          }}
        />
      )}
      <PageHeader back={{ href: "/", label: "Accueil" }}>
        <PageTitle
          sub={
            <>
              Les temps à réaliser pour les championnats de France, d'Europe et du monde, d'après la
              FFN.
            </>
          }
        >
          Grilles de qualification
        </PageTitle>
      </PageHeader>
      <SectionTitle aside={season ? `saison ${season - 1}-${season}` : undefined}>
        Championnats de France
      </SectionTitle>
      {grids.length === 0 ? (
        <div>
          <Notice tone="warning">Les grilles sont momentanément indisponibles.</Notice>
        </div>
      ) : (
        <ul className="flex flex-col">
          {grids.map((g) => (
            <li key={g.id}>
              <ListRow
                href={`/qualifications/${g.id}`}
                title={g.name}
                meta={`${g.poolSize ? `Bassin de ${g.poolSize} m` : "Bassin non précisé"}${
                  g.sections.every((s) => s.rows.every((r) => r.cells.every((c) => !c?.timeCs)))
                    ? " · sélection au classement"
                    : ""
                }`}
              />
            </li>
          ))}
        </ul>
      )}
      <SectionTitle aside={`saison ${INTERNATIONAL_SEASON - 1}-${INTERNATIONAL_SEASON}`}>
        Europe et monde
      </SectionTitle>
      <ul className="flex flex-col pb-6">
        {INTERNATIONAL_GRIDS.map((g) => (
          <li key={g.id}>
            <ListRow
              href={`/qualifications/${g.id}`}
              title={g.name}
              meta={`${g.place} · ${g.dates}`}
            />
          </li>
        ))}
      </ul>
    </main>
  );
}
