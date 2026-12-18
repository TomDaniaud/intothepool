import type { ReactNode } from "react";
import { CloseLink } from "@/components/back-link";

/**
 * Écran plein, par-dessus la barre du site, en paysage : sur un téléphone tenu droit, le contenu
 * est tourné d'un quart de tour (on tourne le téléphone pour le lire) ; jamais sur un ordinateur. Seule une
 * croix en haut à gauche ramène à la page précédente (ou à `close`), comme un bouton retour. Utilisé par le studio d'analyse.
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
        <CloseLink
          href={close}
          label={`Fermer et revenir à ${closeLabel}`}
          className="absolute top-3 left-3 z-10 flex size-11 items-center justify-center rounded-md bg-tile-soft text-ink hover:bg-tile-strong"
        />
        {children}
      </div>
    </div>
  );
}
