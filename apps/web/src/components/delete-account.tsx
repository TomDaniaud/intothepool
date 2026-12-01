"use client";

import { useId, useState, useTransition } from "react";

const WORD = "SUPPRIMER";

/**
 * Suppression du compte en libre-service : un premier bouton ouvre la confirmation,
 * qui demande de taper SUPPRIMER. Tout est effacé, sans retour possible.
 */
export function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const inputId = useId();

  if (!open)
    return (
      <button
        type="button"
        className="min-h-12 w-full px-4 text-sm font-semibold text-danger underline"
        onClick={() => setOpen(true)}
      >
        Supprimer mon compte
      </button>
    );

  const confirm = () =>
    startTransition(async () => {
      setError(null);
      const res = await fetch("/api/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: WORD }),
      }).catch(() => null);
      if (res?.ok) {
        // Rechargement complet : plus aucune trace de la session dans l'app
        window.location.assign("/");
        return;
      }
      const code = res ? ((await res.json().catch(() => null)) as { error?: string } | null) : null;
      setError(
        code?.error === "superadmin"
          ? "Ce compte est superadministrateur : cédez d'abord ce rôle à un autre compte."
          : "La suppression a échoué. Réessayez dans un instant.",
      );
    });

  return (
    <section
      aria-labelledby={`${inputId}-title`}
      className="flex flex-col gap-3 border border-danger px-4 py-4"
    >
      <h2 id={`${inputId}-title`} className="display-xs uppercase text-danger">
        Supprimer mon compte
      </h2>
      <p className="text-[0.9375rem] text-text-secondary">
        Votre compte, vos nageurs suivis, vos réglages et les notifications de vos appareils sont
        effacés tout de suite et définitivement. Les fiches des nageurs restent sur le site.
      </p>
      <label htmlFor={inputId} className="text-[0.9375rem] font-semibold text-ink">
        Pour confirmer, tapez {WORD}
      </label>
      <input
        id={inputId}
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        className="min-h-12 border border-line-strong bg-surface px-3 text-base text-ink"
      />
      {error && (
        <p role="alert" className="text-[0.9375rem] font-semibold text-danger">
          {error}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          className="min-h-12 bg-tile-soft px-4 font-bold text-ink"
          onClick={() => {
            setOpen(false);
            setTyped("");
            setError(null);
          }}
        >
          Annuler
        </button>
        <button
          type="button"
          disabled={typed.trim().toUpperCase() !== WORD || pending}
          className="min-h-12 bg-danger px-4 font-bold text-white disabled:opacity-50"
          onClick={confirm}
        >
          {pending ? "Suppression…" : "Supprimer"}
        </button>
      </div>
    </section>
  );
}
