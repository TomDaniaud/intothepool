/**
 * Squelettes des pages serveur lentes (fichiers loading.tsx) : l'en-tête sombre et des cases
 * grisées à la place des sections, affichés dès le toucher pendant que le serveur lit la base
 * ou LiveFFN.
 */
import { Skeleton, SkeletonLine } from "@/components/ui";

/** En-tête sombre : retour, titre, sous-titre ; `tiles` ajoute la rangée de cases du bas */
export function HeaderSkeleton({ tiles = 0, big = false }: { tiles?: number; big?: boolean }) {
  return (
    <header className="flex flex-col gap-3 bg-ink px-4 pt-3.5">
      <SkeletonLine dark className="w-24 text-sm" />
      <div className={`flex flex-col gap-1.5 ${tiles ? "" : "pb-5"}`}>
        {big ? (
          <>
            <SkeletonLine dark className="display-xl mt-1 w-40" />
            <SkeletonLine dark className="display-xl w-56" />
          </>
        ) : (
          <SkeletonLine dark className="display-l mt-1 w-52" />
        )}
        <SkeletonLine dark className={`w-44 text-[0.9375rem] ${big ? "mb-1" : ""}`} />
      </div>
      {tiles > 0 && (
        <div
          className="-mx-4 mt-1 grid gap-0.5"
          style={{ gridTemplateColumns: `repeat(${tiles}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: tiles }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: cases vides, toutes pareilles
            <Skeleton key={i} dark className="h-12" />
          ))}
        </div>
      )}
    </header>
  );
}

/** Une section : son titre puis `rows` cases de la hauteur donnée */
export function SectionSkeleton({ rows = 3, height = "h-16" }: { rows?: number; height?: string }) {
  return (
    <section>
      <div className="px-4 pt-5 pb-2.5">
        <SkeletonLine className="display-s w-40" />
      </div>
      <div className="flex flex-col gap-0.5">
        {Array.from({ length: rows }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: cases vides, toutes pareilles
          <Skeleton key={i} className={height} />
        ))}
      </div>
    </section>
  );
}

/** Page entière : en-tête puis sections ; annoncée aux lecteurs d'écran */
export function PageSkeleton({
  header = {},
  sections = [{}],
}: {
  header?: { tiles?: number; big?: boolean };
  sections?: Array<{ rows?: number; height?: string }>;
}) {
  return (
    <main aria-busy="true">
      <span className="sr-only" role="status">
        Chargement…
      </span>
      <HeaderSkeleton {...header} />
      {sections.map((s, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: sections vides, toutes pareilles
        <SectionSkeleton key={i} {...s} />
      ))}
    </main>
  );
}
