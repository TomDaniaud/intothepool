"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth/client";

const tileClass =
  "flex min-h-12 items-center justify-center gap-1.5 px-2 text-[15px] disabled:opacity-60";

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
 * en cache. Suivi actif : case claire, étoile pleine ; sinon case foncée.
 */
export function FollowButton({ iuf, gender }: { iuf: string; gender: string | null }) {
  const { data: session, isPending } = authClient.useSession();
  const [following, setFollowing] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const signedIn = Boolean(session?.user);
  const followed = gender === "F" ? "Suivie" : "Suivi";

  useEffect(() => {
    if (!signedIn) return;
    fetch(`/api/follows/${iuf}`)
      .then((res) => (res.ok ? res.json() : { following: false }))
      .then((body: { following: boolean }) => setFollowing(body.following))
      .catch(() => setFollowing(false));
  }, [iuf, signedIn]);

  if (isPending || (signedIn && following === null)) {
    return <span className={`${tileClass} bg-ink-raised`} aria-hidden="true" />;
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
      // Suivi actif : case claire, soulignée d'un trait de couleur pour se détacher de la page
      className={`${tileClass} ${following ? "bg-on-ink font-extrabold text-ink shadow-[inset_0_-5px_0_var(--color-level-reg)]" : "bg-ink-raised font-semibold text-on-ink"}`}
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
