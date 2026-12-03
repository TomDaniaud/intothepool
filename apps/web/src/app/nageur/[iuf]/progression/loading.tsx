import { PageSkeleton } from "@/components/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton
      sections={[
        { rows: 4, height: "h-16" },
        { rows: 3, height: "h-16" },
      ]}
    />
  );
}
