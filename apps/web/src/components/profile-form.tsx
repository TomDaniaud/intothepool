"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { forgetMe } from "@/lib/me";
import type { SearchHit } from "@/lib/search";

type SwimmerHit = Extract<SearchHit, { type: "swimmer" }>;

const input =
  "h-14 w-full bg-surface-sunken px-4 text-[1.0625rem] font-semibold text-ink shadow-[inset_0_-3px_0_var(--color-line-strong)] focus:shadow-[inset_0_-3px_0_var(--color-ink)]";

const cap = (w: string) => w.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (m) => m.toUpperCase());

/**
 * « Êtes-vous nageur ? » : le nom et le prénom servent à retrouver la fiche FFN. Un nageur
 * reçoit toutes les notifications de sa fiche (suivie automatiquement) ; un visiteur
 * (parent, supporter) le programme, la veille et les résultats des nageurs qu'il suit.
 */
export function ProfileForm({
  firstName: initialFirst,
  lastName: initialLast,
  next,
}: {
  firstName: string;
  lastName: string;
  next: string;
}) {
  const router = useRouter();
  const [firstName, setFirstName] = useState(initialFirst);
  const [lastName, setLastName] = useState(initialLast);
  const [hits, setHits] = useState<SwimmerHit[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function search(e?: FormEvent) {
    e?.preventDefault();
    const q = `${lastName} ${firstName}`.trim();
    if (q.length < 3) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
      const body = (await res.json()) as { hits: SearchHit[] };
      setHits(body.hits.filter((h): h is SwimmerHit => h.type === "swimmer"));
    } catch {
      setError("Recherche indisponible pour le moment.");
    }
    setBusy(false);
  }

  async function choose(profile: "swimmer" | "visitor", swimmerIuf?: string) {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/account", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ profile, swimmerIuf }),
    }).catch(() => null);
    if (!res?.ok) {
      setError("Enregistrement impossible pour le moment. Réessayez.");
      setBusy(false);
      return;
    }
    forgetMe();
    router.push(next);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-5">
      <form onSubmit={search} className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-sm font-bold text-text-secondary">
            Prénom
            <input
              className={input}
              required
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              autoComplete="given-name"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-bold text-text-secondary">
            Nom
            <input
              className={input}
              required
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              autoComplete="family-name"
            />
          </label>
        </div>
        <button
          type="submit"
          disabled={busy}
          className="flex min-h-12 items-center justify-center bg-ink px-4 font-bold text-on-ink disabled:opacity-60"
        >
          Retrouver ma fiche de nageur
        </button>
      </form>

      {hits !== null && (
        <section className="flex flex-col">
          <h2 className="display-xs pb-2 uppercase">
            {hits.length > 0 ? "Est-ce vous ?" : "Aucune fiche trouvée à ce nom"}
          </h2>
          <ul className="flex flex-col gap-0.5">
            {hits.map((h) => (
              <li key={h.iuf}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => choose("swimmer", h.iuf)}
                  className="flex w-full items-center justify-between gap-3 bg-tile px-4 py-3 text-left disabled:opacity-60"
                >
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="display-xs truncate uppercase">
                      {cap(h.firstName)} {cap(h.lastName)}
                    </span>
                    <span className="truncate text-[0.8125rem] text-text-muted">
                      {[h.birthYear, h.clubName].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-extrabold">C'est moi</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <button
        type="button"
        disabled={busy}
        onClick={() => choose("visitor")}
        className="flex min-h-12 flex-col items-center justify-center bg-tile-strong px-4 py-2 text-ink disabled:opacity-60"
      >
        <span className="font-bold">Je ne suis pas nageur</span>
        <span className="text-[0.8125rem] text-text-secondary">Parent, proche, supporter</span>
      </button>

      {error && <p className="text-[0.9375rem] font-semibold text-danger">{error}</p>}
    </div>
  );
}
