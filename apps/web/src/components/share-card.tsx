"use client";

import { useState } from "react";

const buttonClass =
  "flex min-h-12 items-center justify-center gap-2 px-3 text-[0.9375rem] font-bold disabled:opacity-60";

/**
 * Partage de la carte de résultat : l'image elle-même quand le téléphone sait partager des
 * fichiers (stories, messageries), sinon le lien ; et un bouton pour l'enregistrer.
 */
export function ShareCard({
  imageUrl,
  fileName,
  title,
  text,
}: {
  imageUrl: string;
  fileName: string;
  title: string;
  text: string;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function imageFile() {
    const blob = await fetch(imageUrl).then((r) => {
      if (!r.ok) throw new Error("image");
      return r.blob();
    });
    return new File([blob], fileName, { type: "image/png" });
  }

  async function share() {
    setBusy(true);
    setMessage(null);
    try {
      const file = await imageFile();
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title, text });
      } else if (navigator.share) {
        await navigator.share({ title, text, url: window.location.href });
      } else {
        await navigator.clipboard.writeText(window.location.href);
        setMessage("Lien copié");
      }
    } catch (error) {
      // Partage annulé par l'utilisateur : rien à signaler
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        setMessage("Partage impossible pour le moment.");
      }
    }
    setBusy(false);
  }

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      const url = URL.createObjectURL(await imageFile());
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setMessage("Image indisponible pour le moment.");
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-[1.4fr_1fr] gap-0.5">
        <button
          type="button"
          onClick={share}
          disabled={busy}
          className={`${buttonClass} bg-ink text-on-ink`}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7" />
            <path d="M16 6l-4-4-4 4" />
            <path d="M12 2v13" />
          </svg>
          Partager
        </button>
        <button
          type="button"
          onClick={save}
          disabled={busy}
          className={`${buttonClass} bg-tile-strong text-ink`}
        >
          Enregistrer
        </button>
      </div>
      <p className="min-h-5 text-center text-[0.8125rem] text-text-muted" aria-live="polite">
        {message}
      </p>
    </div>
  );
}
