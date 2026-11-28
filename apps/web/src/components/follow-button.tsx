"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth/client";

/** Lu dans le navigateur : la fiche nageur reste une page publique en cache */
export function FollowButton({ iuf }: { iuf: string }) {
  const { data: session, isPending } = authClient.useSession();
  const [following, setFollowing] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const signedIn = Boolean(session?.user);

  useEffect(() => {
    if (!signedIn) return;
    fetch(`/api/follows/${iuf}`)
      .then((res) => (res.ok ? res.json() : { following: false }))
      .then((body: { following: boolean }) => setFollowing(body.following))
      .catch(() => setFollowing(false));
  }, [iuf, signedIn]);

  if (isPending) return null;
  if (!signedIn) {
    return (
      <Link
        href={`/connexion?suite=/nageur/${iuf}`}
        className="text-sm text-sky-700 hover:underline"
      >
        Se connecter pour suivre ce nageur
      </Link>
    );
  }
  if (following === null) return null;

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
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        className={`w-fit rounded-full border px-4 py-1.5 text-sm font-medium ${
          following
            ? "border-neutral-300 bg-white text-neutral-700"
            : "border-sky-700 bg-sky-700 text-white"
        } disabled:opacity-60`}
      >
        {following ? "✓ Suivi" : "+ Suivre"}
      </button>
      {message && <p className="text-xs text-amber-800">{message}</p>}
    </div>
  );
}
