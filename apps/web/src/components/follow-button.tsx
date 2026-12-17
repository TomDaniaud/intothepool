"use client";

import { useEffect, useState } from "react";
import Link from "@/components/link";
import { useMe } from "@/lib/me";

const tileClass =
  "flex min-h-[34px] items-center justify-center gap-1.5 rounded-md px-2 text-[0.9375rem] disabled:opacity-60";

const Star = ({ filled }: { filled: boolean }) => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill={filled ? "currentColor" : "none"}
    stroke={filled ? "none" : "currentColor"}
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z" />
  </svg>
);

/**
 * Case « Suivre » de la fiche nageur. Lue dans le navigateur : la fiche reste une page publique
 * en cache. Suivi actif : case bleu-gris pâle, étoile pleine ; sinon case foncée.
 */
export function FollowButton({ iuf, gender }: { iuf: string; gender: string | null }) {
  const me = useMe();
  const isPending = me === null;
  const [following, setFollowing] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const signedIn = Boolean(me?.signedIn);
  const followed = gender === "F" ? "Suivie" : "Suivi";

  useEffect(() => {
    if (!signedIn) return;
    fetch(`/api/follows/${iuf}`)
      .then((res) => (res.ok ? res.json() : { following: false }))
      .then((body: { following: boolean }) => setFollowing(body.following))
      .catch(() => setFollowing(false));
  }, [iuf, signedIn]);

  if (isPending || (signedIn && following === null)) {
    return (
      <span
        className={`${tileClass} animate-pulse bg-ink-raised motion-reduce:animate-none`}
        aria-hidden="true"
      />
    );
  }
  if (!signedIn) {
    return (
      <Link
        href={`/connexion?suite=/nageur/${iuf}`}
        className={`${tileClass} bg-on-ink font-extrabold text-ink`}
      >
        <Star filled={false} />
        Suivre
      </Link>
    );
  }

  async function toggle() {
    setBusy(true);
    setMessage(null);
    const res = await fetch(`/api/follows/${iuf}`, { method: following ? "DELETE" : "POST" });
    const body = (await res.json().catch(() => ({}))) as { following?: boolean; message?: string };
    if (res.ok) setFollowing(Boolean(body.following));
    else setMessage(body.message ?? "Action impossible pour le moment.");
    setBusy(false);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy}
      aria-pressed={Boolean(following)}
      title={message ?? undefined}
      // Suivi actif : case bleu-gris pâle, sobre, qui se détache de l'en-tête et de la page
      className={`${tileClass} ${following ? "bg-on-ink-secondary font-extrabold text-ink" : "bg-ink-raised font-semibold text-on-ink"}`}
    >
      <Star filled={Boolean(following)} />
      {message ? "Réessayer" : following ? followed : "Suivre"}
    </button>
  );
}

/** Case « Partager » : feuille de partage du téléphone, sinon copie du lien */
export function ShareButton({ title }: { title: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={`${tileClass} bg-ink-raised-3 font-semibold text-on-ink`}
      onClick={async () => {
        const url = window.location.href;
        try {
          if (navigator.share) await navigator.share({ title, url });
          else {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }
        } catch {
          // Partage annulé : rien à faire
        }
      }}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7" />
        <path d="M16 6l-4-4-4 4" />
        <path d="M12 2v13" />
      </svg>
      {copied ? "Lien copié" : "Partager"}
    </button>
  );
}
