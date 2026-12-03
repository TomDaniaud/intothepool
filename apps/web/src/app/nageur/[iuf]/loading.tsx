import { PageSkeleton } from "@/components/page-skeleton";

/** Fiche nageur : en-tête (Suivre, Partager), compétitions, moments, progression */
export default function Loading() {
  return (
    <PageSkeleton
      header={{ big: true, tiles: 2 }}
      sections={[
        { rows: 3, height: "h-16" },
        { rows: 2, height: "h-24" },
        { rows: 1, height: "h-32" },
      ]}
    />
  );
}
