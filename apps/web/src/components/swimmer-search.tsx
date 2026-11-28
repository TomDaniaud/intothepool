"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";

interface Hit {
  iuf: string;
  lastName: string;
  firstName: string;
  birthYear: number | null;
  clubName: string | null;
}

const MIN = 3;

export function SwimmerSearch() {
  const inputId = useId();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "done" | "error" | "limited">("idle");

  useEffect(() => {
    const q = query.trim();
    if (q.length < MIN) {
      setHits([]);
      setState("idle");
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setState("loading");
      try {
        const res = await fetch(`/api/swimmers/search?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        });
        if (res.status === 429) {
          setHits([]);
          setState("limited");
          return;
        }
        if (!res.ok) throw new Error(String(res.status));
        setHits(((await res.json()) as { hits: Hit[] }).hits);
        setState("done");
      } catch {
        if (!controller.signal.aborted) setState("error");
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  return (
    <div className="w-full">
      <label htmlFor={inputId} className="mb-2 block text-sm font-medium text-neutral-700">
        Nom du nageur ou de la nageuse
      </label>
      <input
        id={inputId}
        type="search"
        autoComplete="off"
        placeholder="ex. Dupont Léa"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-base shadow-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-200"
      />
      <div aria-live="polite" className="mt-2">
        {query.trim().length > 0 && query.trim().length < MIN && (
          <p className="text-sm text-neutral-500">Encore {MIN - query.trim().length} lettre(s)…</p>
        )}
        {state === "error" && (
          <p className="text-sm text-red-600">La recherche est momentanément indisponible.</p>
        )}
        {state === "limited" && (
          <p className="text-sm text-amber-800">
            Beaucoup de recherches d'affilée : patientez une minute avant de réessayer.
          </p>
        )}
        {state === "done" && hits.length === 0 && (
          <p className="text-sm text-neutral-500">
            Aucun nageur trouvé. Seuls les inscrits à une compétition suivie sur LiveFFN sont
            référencés.
          </p>
        )}
        {hits.length > 0 && (
          <ul className="divide-y divide-neutral-100 overflow-hidden rounded-xl border border-neutral-200 bg-white">
            {hits.map((h) => (
              <li key={h.iuf}>
                <Link
                  href={`/nageur/${h.iuf}`}
                  className="flex items-baseline justify-between gap-3 px-4 py-3 hover:bg-sky-50"
                >
                  <span className="font-medium">
                    {h.lastName} <span className="font-normal">{h.firstName}</span>
                  </span>
                  <span className="shrink-0 text-right text-sm text-neutral-500">
                    {h.birthYear ?? ""}
                    {h.clubName ? ` · ${h.clubName}` : ""}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
