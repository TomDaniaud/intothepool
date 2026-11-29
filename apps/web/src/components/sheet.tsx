"use client";

import { type ReactNode, useEffect, useId, useRef } from "react";

/**
 * Panneau qui monte du bas et couvre 80 % de l'écran (Design System : série, épreuve).
 * Fermé par la croix, la touche Échap ou un toucher sur le fond.
 */
export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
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
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
      className="mx-auto mt-auto mb-0 h-[80dvh] max-h-none w-full max-w-xl bg-surface p-0 text-ink backdrop:bg-ink/60 open:animate-[itp-sheet_220ms_ease-out]"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-3 bg-ink px-4 py-3 text-on-ink">
          <div className="flex min-w-0 flex-col">
            <span id={titleId} className="display-s truncate uppercase">
              {title}
            </span>
            {subtitle ? (
              <span className="truncate text-[13px] text-on-ink-secondary">{subtitle}</span>
            ) : null}
          </div>
          <button
            type="button"
            aria-label="Fermer"
            className="grid size-11 shrink-0 place-items-center bg-ink-raised"
            onClick={onClose}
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
          </button>
        </div>
        <div className="flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom)]">
          {open ? children : null}
        </div>
      </div>
    </dialog>
  );
}
