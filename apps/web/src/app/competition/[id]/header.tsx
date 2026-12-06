import { type getCompetition, todayInParis } from "@intothepool/core";
import { LevelChip, PageHeader, SegmentedLinks } from "@/components/ui";
import { formatShortRange, humanizeCategories } from "@/lib/format";

type Competition = NonNullable<Awaited<ReturnType<typeof getCompetition>>>;

/** En-tête commun aux pages d'une compétition, avec le choix Programme / Nageurs / Médailles */
export function CompetitionHeader({
  competition,
  view,
  swimmers,
}: {
  competition: Competition;
  view: "programme" | "nageurs" | "medailles";
  swimmers: number;
}) {
  const base = `/competition/${competition.id}`;
  return (
    <PageHeader
      back={{ href: "/", label: "Accueil" }}
      aside={competition.status === "frozen" ? "résultats définitifs" : undefined}
      tabs={
        // Fond marine sur 1 px en haut, ombre blanche d'un pixel en bas : couvrent les liserés laissés par une hauteur d'en-tête
        // non entière (arrondi des écrans haute densité)
        <div className="relative z-10 bg-[linear-gradient(var(--color-ink-deep)_0_1px,var(--color-surface)_1px)] pb-0.5 shadow-[0_1px_0_var(--color-surface)]">
          <SegmentedLinks
            options={[
              { href: base, label: "Programme", active: view === "programme" },
              {
                href: `${base}/nageurs`,
                label: `Nageurs${swimmers ? ` (${swimmers})` : ""}`,
                active: view === "nageurs",
              },
              // Médailles dès le début de la compétition (provisoires jusqu'à l'archivage)
              ...(competition.status === "frozen" || competition.startDate <= todayInParis()
                ? [{ href: `${base}/medailles`, label: "Médailles", active: view === "medailles" }]
                : []),
            ]}
          />
        </div>
      }
    >
      <LevelChip level={competition.level} />
      <h1 className="display-l mt-1 uppercase">
        {humanizeCategories(competition.location ?? competition.name)}
      </h1>
      <p className="pb-2 text-[0.9375rem] text-on-ink-secondary">
        {[
          humanizeCategories(competition.name),
          competition.poolSize ? `${competition.poolSize} m` : null,
          formatShortRange(competition.startDate, competition.endDate),
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
    </PageHeader>
  );
}
