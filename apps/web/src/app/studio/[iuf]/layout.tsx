import { getSwimmer } from "@intothepool/core";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { StudioProvider } from "@/components/studio/context";
import { StudioNotice } from "@/components/studio/gate";
import { StudioShell } from "@/components/studio/shell";
import { Skeleton } from "@/components/ui";
import { getDb } from "@/lib/server";
import { loadStudio, studioAccess } from "@/lib/studio/server";

export const dynamic = "force-dynamic";
// Première lecture d'un historique : deux pages Extranat
export const maxDuration = 60;

/**
 * Charge le nageur une fois pour toutes les pages du studio : passer d'une page à l'autre ne relit
 * ni la base ni Extranat.
 */
export default async function StudioSwimmerLayout({
  params,
  children,
}: {
  params: Promise<{ iuf: string }>;
  children: ReactNode;
}) {
  const { iuf } = await params;
  if (!/^\d+$/.test(iuf)) notFound();
  const access = await studioAccess();
  if (access.state !== "ok") return <StudioNotice state={access.state} path={`/studio/${iuf}`} />;
  const swimmer = await getSwimmer(getDb(), iuf);
  if (!swimmer) notFound();
  return (
    <Suspense key={iuf} fallback={<Loading />}>
      <Loaded swimmer={swimmer} userId={access.user.id}>
        {children}
      </Loaded>
    </Suspense>
  );
}

async function Loaded({
  swimmer,
  userId,
  children,
}: {
  swimmer: Parameters<typeof loadStudio>[0];
  userId: string;
  children: ReactNode;
}) {
  const result = await loadStudio(swimmer, userId);
  if ("error" in result) return <StudioNotice state="error" message={result.error} />;
  return (
    <StudioProvider data={result.data}>
      <StudioShell>
        <Suspense>{children}</Suspense>
      </StudioShell>
    </StudioProvider>
  );
}

function Loading() {
  return (
    <div data-wide="" className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <div className="h-28 bg-ink lg:h-[calc(100dvh-56px)]" />
      <main className="flex flex-col gap-3 p-4" aria-busy="true">
        <p className="text-sm text-text-secondary">
          Lecture de l'historique FFN… quelques secondes la première fois.
        </p>
        {Array.from({ length: 8 }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: lignes d'attente identiques
          <Skeleton key={i} className="h-10" />
        ))}
      </main>
    </div>
  );
}
