import type { ReactNode } from "react";
import Link from "@/components/link";

/**
 * Écran plein, toujours en paysage, par-dessus la barre du site : sur un téléphone tenu droit,
 * le contenu est tourné d'un quart de tour (on tourne le téléphone pour le lire). Seule une
 * croix en haut à gauche ramène à `close`. Utilisé par le studio d'analyse.
 */
export function LandscapeStage({
  close,
  closeLabel,
  children,
}: {
  close: string;
  /** Page où ramène la croix, pour les lecteurs d'écran (« Fermer et revenir à … ») */
  closeLabel: string;
  children: ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 overflow-hidden overscroll-none bg-surface text-ink">
      <div className="landscape-stage relative">
        <Link
          href={close}
          aria-label={`Fermer et revenir à ${closeLabel}`}
          className="absolute top-3 left-3 z-10 flex size-11 items-center justify-center rounded-md bg-tile-soft text-ink hover:bg-tile-strong"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </Link>
        {children}
      </div>
    </div>
  );
}
