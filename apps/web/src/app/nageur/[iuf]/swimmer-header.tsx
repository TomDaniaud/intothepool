/**
 * En-tête de la fiche nageur, commun aux onglets « Compétitions » et « Moments ».
 */
import type { getSwimmer } from "@intothepool/core";
import Link from "next/link";
import { FollowButton, ShareButton } from "@/components/follow-button";
import { PageHeader, SegmentedLinks } from "@/components/ui";

export function capitalize(word: string) {
  return word.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (m) => m.toUpperCase());
}

type Swimmer = NonNullable<Awaited<ReturnType<typeof getSwimmer>>>;

export function SwimmerHeader({
  iuf,
  swimmer,
  tab,
  momentCount,
}: {
  iuf: string;
  swimmer: Swimmer;
  tab: "competitions" | "moments";
  momentCount: number;
}) {
  // IUF négatif = nageur étranger sans historique FFN : pas de suivi ni de progression
  const ffn = !iuf.startsWith("-");
  const name = `${capitalize(swimmer.firstName)} ${capitalize(swimmer.lastName)}`;
  return (
    <>
      <PageHeader
        back={{ href: "/", label: "Accueil" }}
        tiles={
          <div className={`grid gap-0.5 ${ffn ? "grid-cols-[1.3fr_1fr_1fr]" : "grid-cols-1"}`}>
            {ffn && <FollowButton iuf={iuf} gender={swimmer.gender} />}
            {ffn && (
              <Link
                href={`/nageur/${iuf}/progression`}
                className="flex min-h-12 items-center justify-center bg-ink-raised px-2 text-[15px] font-semibold text-on-ink"
              >
                Progression
              </Link>
            )}
            <ShareButton title={name} />
          </div>
        }
      >
        <h1 className="display-xl mt-1 uppercase">
          {capitalize(swimmer.firstName)}
          <br />
          {capitalize(swimmer.lastName)}
        </h1>
        <p className="pb-1 text-[15px] text-on-ink-secondary">
          {swimmer.birthYear}
          {swimmer.birthYear && swimmer.club ? " · " : ""}
          {swimmer.club ? (
            <Link href={`/club/${encodeURIComponent(swimmer.club.id)}`} className="underline">
              {swimmer.club.name}
            </Link>
          ) : null}
        </p>
      </PageHeader>
      <div className="pt-0.5">
        <SegmentedLinks
          options={[
            { href: `/nageur/${iuf}`, label: "Compétitions", active: tab === "competitions" },
            {
              href: `/nageur/${iuf}/moments`,
              label: momentCount > 0 ? `Moments (${momentCount})` : "Moments",
              active: tab === "moments",
            },
          ]}
        />
      </div>
    </>
  );
}
