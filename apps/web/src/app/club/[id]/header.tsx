import type { getClub } from "@intothepool/core";
import { PageHeader, SegmentedLinks } from "@/components/ui";

type Club = NonNullable<Awaited<ReturnType<typeof getClub>>>;

/** En-tête commun aux pages d'un club, avec le choix Compétitions / Nageurs */
export function ClubHeader({
  club,
  view,
  swimmers,
}: {
  club: Club;
  view: "competitions" | "nageurs";
  swimmers: number;
}) {
  const base = `/club/${encodeURIComponent(club.id)}`;
  return (
    <PageHeader
      back={{ href: "/", label: "Accueil" }}
      tabs={
        // Fond marine sur 1 px en haut, ombre blanche d'un pixel en bas : couvrent les liserés laissés par une hauteur d'en-tête
        // non entière (arrondi des écrans haute densité)
        <div className="relative z-10 bg-[linear-gradient(var(--color-ink-deep)_0_1px,var(--color-surface)_1px)] pb-0.5 shadow-[0_1px_0_var(--color-surface)]">
          <SegmentedLinks
            options={[
              { href: base, label: "Compétitions", active: view === "competitions" },
              {
                href: `${base}/nageurs`,
                label: `Nageurs${swimmers ? ` (${swimmers})` : ""}`,
                active: view === "nageurs",
              },
            ]}
          />
        </div>
      }
    >
      <span className="eyebrow text-on-ink-muted">Club</span>
      <h1 className="display-l mt-1 uppercase">{club.name}</h1>
      {club.region && <p className="pb-2 text-[0.9375rem] text-on-ink-secondary">{club.region}</p>}
    </PageHeader>
  );
}

/** Identifiant de club lu dans l'URL, ou null s'il n'a pas la bonne forme */
export function clubIdFrom(raw: string): string | null {
  const id = decodeURIComponent(raw);
  return /^[\w:.-]{1,64}$/.test(id) ? id : null;
}
