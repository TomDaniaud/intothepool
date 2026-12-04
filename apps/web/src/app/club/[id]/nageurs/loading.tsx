import { PageSkeleton } from "@/components/page-skeleton";

export default function Loading() {
  return <PageSkeleton header={{ tiles: 2 }} sections={[{ rows: 8, height: "h-14" }]} />;
}
