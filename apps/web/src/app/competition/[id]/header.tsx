import { type getCompetition, todayInParis } from "@intothepool/core";
import { LevelChip, PageHeader, PageTitle, SegmentedLinks } from "@/components/ui";
import { UpdatedAgo } from "@/components/updated-ago";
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
  const today = todayInParis();
  const ongoing =
    competition.status === "active" &&
    competition.startDate <= today &&
    (competition.endDate ?? competition.startDate) >= today;
  return (
    <PageHeader
      back={{ href: "/", label: "Accueil" }}
      aside={
        competition.status === "frozen" ? (
          "résultats définitifs"
        ) : ongoing && competition.lastSyncedAt ? (
          // Fraîcheur du programme et des inscrits, relus sur LiveFFN par la synchro horaire
          <UpdatedAgo at={competition.lastSyncedAt.toISOString()} />
        ) : undefined
      }
      tabs={
        <SegmentedLinks
          options={[
            { href: base, label: "Programme", active: view === "programme" },
            {
              href: `${base}/nageurs`,
              label: `Nageurs${swimmers ? ` (${swimmers})` : ""}`,
              active: view === "nageurs",
            },
            // Médailles dès le début de la compétition (provisoires jusqu'à l'archivage)
            ...(competition.status === "frozen" || competition.startDate <= today
              ? [{ href: `${base}/medailles`, label: "Médailles", active: view === "medailles" }]
              : []),
          ]}
        />
      }
    >
      <LevelChip level={competition.level} />
      <PageTitle
        sub={[
          humanizeCategories(competition.name),
          competition.poolSize ? `${competition.poolSize} m` : null,
          formatShortRange(competition.startDate, competition.endDate),
        ]
          .filter(Boolean)
          .join(" · ")}
      >
        {humanizeCategories(competition.location ?? competition.name)}
      </PageTitle>
    </PageHeader>
  );
}
