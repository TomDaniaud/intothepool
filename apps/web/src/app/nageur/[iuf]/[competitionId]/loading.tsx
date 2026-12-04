import { PageSkeleton } from "@/components/page-skeleton";

/** Frise d'une compétition : lue sur LiveFFN pendant la compétition, parfois lente */
export default function Loading() {
  return <PageSkeleton header={{ tiles: 3 }} sections={[{ rows: 4, height: "h-24" }]} />;
}
