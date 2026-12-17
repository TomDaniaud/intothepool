/**
 * En-tête des pages d'un nageur : nom, nombre d'abonnés, club ; actions Suivre et Partager.
 */
import type { getSwimmer } from "@intothepool/core";
import { FollowButton, ShareButton } from "@/components/follow-button";
import Link from "@/components/link";
import { PageHeader } from "@/components/ui";
import { titleCase } from "@/lib/format";

export function capitalize(word: string) {
  return word.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (m) => m.toUpperCase());
}

type Swimmer = NonNullable<Awaited<ReturnType<typeof getSwimmer>>>;

export function SwimmerHeader({
  iuf,
  swimmer,
  followers,
}: {
  iuf: string;
  swimmer: Swimmer;
  /** Nombre de comptes qui suivent le nageur */
  followers: number;
}) {
  // IUF négatif = nageur étranger sans historique FFN : pas de suivi
  const ffn = !iuf.startsWith("-");
  const name = `${capitalize(swimmer.firstName)} ${capitalize(swimmer.lastName)}`;
  return (
    <PageHeader
      back={{ href: "/", label: "Accueil" }}
      tiles={
        <div className={`grid gap-1.5 ${ffn ? "grid-cols-2" : "grid-cols-1"}`}>
          {ffn && <FollowButton iuf={iuf} gender={swimmer.gender} />}
          <ShareButton title={name} />
        </div>
      }
    >
      <div className="flex items-end justify-between gap-3">
        <h1 className="display-xl mt-1 uppercase">
          {capitalize(swimmer.firstName)}
          <br />
          {capitalize(swimmer.lastName)}
        </h1>
        {followers > 0 && (
          <span className="shrink-0 pb-1 text-[0.8125rem] font-bold text-on-ink-secondary">
            {followers} abonné{followers > 1 ? "s" : ""}
          </span>
        )}
      </div>
      <p className="text-[0.9375rem] text-on-ink-secondary">
        {swimmer.birthYear}
        {swimmer.birthYear && swimmer.club ? " · " : ""}
        {swimmer.club ? (
          <Link href={`/club/${encodeURIComponent(swimmer.club.id)}`} className="underline">
            {titleCase(swimmer.club.name)}
          </Link>
        ) : null}
      </p>
    </PageHeader>
  );
}
