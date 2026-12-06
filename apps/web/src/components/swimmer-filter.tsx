"use client";

import { FilterList } from "@/components/filter-list";
import { ListRow } from "@/components/ui";

/** Engagés d'une compétition, filtrables par nom ou par club */
export function SwimmerFilter({
  suffix = "",
  swimmers,
  label = "Filtrer par nom ou par club",
  placeholder = "Ex. Dauphins",
}: {
  label?: string;
  placeholder?: string;
  /** Ajouté au lien de chaque nageur (« /95053 » : sa page dans cette compétition) */
  suffix?: string;
  swimmers: Array<{ iuf: string; name: string; meta: string }>;
}) {
  return (
    <FilterList
      label={label}
      placeholder={placeholder}
      unit={["nageur", "nageurs"]}
      empty="Aucun nageur ne correspond."
      items={swimmers.map((s) => ({
        key: s.iuf,
        text: `${s.name} ${s.meta}`,
        node: <ListRow href={`/nageur/${s.iuf}${suffix}`} title={s.name} meta={s.meta} />,
      }))}
    />
  );
}
