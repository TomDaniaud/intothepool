"use client";

import { type ReactNode, useEffect, useId, useRef } from "react";

/**
 * Fenêtre plein écran qui monte du bas (épreuve, séries). La fermer ramène exactement où l'on
 * était : croix, touche Échap.
 */
export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  aside,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  /** Sigle à droite du titre (En cours, Résultats) */
  aside?: ReactNode;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-0 mx-auto h-dvh max-h-none w-full max-w-xl bg-surface p-0 text-ink backdrop:bg-ink/60 open:animate-[itp-sheet_220ms_ease-out]"
    >
      <div className="flex h-full flex-col">
        <SheetHeader
          titleId={titleId}
          title={title}
          subtitle={subtitle}
          aside={aside}
          onClose={onClose}
        />
        <div className="flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom)]">
          {open ? children : null}
        </div>
      </div>
    </dialog>
  );
}

/**
 * En-tête d'une fenêtre d'épreuve : titre en capitales, détail, bouton fermer. Sans `onClose`,
 * la croix n'est qu'un dessin (maquette de la page Découvrir).
 */
export function SheetHeader({
  titleId,
  title,
  subtitle,
  aside,
  onClose,
}: {
  titleId?: string;
  title: string;
  subtitle?: string;
  aside?: ReactNode;
  onClose?: () => void;
}) {
  const cross = (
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
  );
  return (
    // Ombre marine d'un pixel : couvre le liseré blanc laissé par une hauteur non entière
    <div className="relative z-20 flex items-center justify-between gap-3 bg-ink shadow-[0_1px_0_var(--color-ink)] px-4 pt-[max(12px,env(safe-area-inset-top))] pb-3 text-on-ink">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span id={titleId} className="display-s uppercase">
          {title}
        </span>
        {subtitle ? (
          <span className="flex items-center gap-2 text-[0.8125rem] text-on-ink-secondary">
            {aside}
            {subtitle}
          </span>
        ) : null}
      </div>
      {onClose ? (
        <button
          type="button"
          aria-label="Fermer"
          className="grid size-11 shrink-0 place-items-center rounded-md bg-ink-raised"
          onClick={onClose}
        >
          {cross}
        </button>
      ) : (
        <span
          aria-hidden="true"
          className="grid size-11 shrink-0 place-items-center rounded-md bg-ink-raised"
        >
          {cross}
        </span>
      )}
    </div>
  );
}
