"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { Chevron } from "@/components/ui";

interface Hit {
  iuf: string;
  lastName: string;
  firstName: string;
  birthYear: number | null;
  clubName: string | null;
}

const MIN = 3;

/** Champ de recherche principal, posé dans un en-tête sombre ; résultats en lignes dessous */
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

  const short = query.trim().length > 0 && query.trim().length < MIN;
  return (
    <div className="flex flex-col gap-2.5">
      <label htmlFor={inputId} className="text-sm font-semibold text-on-ink-secondary">
        Nom d'un nageur ou d'une nageuse
      </label>
      <div className="relative">
        <svg
          width="26"
          height="26"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-[18px] -translate-y-1/2 text-ink"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
        <input
          id={inputId}
          type="search"
          autoComplete="off"
          placeholder="Ex. Vernay Léa"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-[68px] w-full bg-on-ink pr-[18px] pl-[58px] text-[21px] font-semibold text-ink shadow-[inset_0_-5px_0_var(--color-live)] outline-offset-[-3px] placeholder:font-medium placeholder:text-text-muted"
        />
      </div>
      <div aria-live="polite" className="-mx-4">
        {short && (
          <p className="px-4 pb-1 text-sm text-on-ink-secondary">
            Encore {MIN - query.trim().length} lettre{MIN - query.trim().length > 1 ? "s" : ""}…
          </p>
        )}
        {state === "error" && (
          <p className="px-4 pb-1 text-sm text-on-ink-secondary">
            La recherche est momentanément indisponible.
          </p>
        )}
        {state === "limited" && (
          <p className="px-4 pb-1 text-sm text-on-ink-secondary">
            Beaucoup de recherches d'affilée : patientez une minute avant de réessayer.
          </p>
        )}
        {state === "done" && hits.length === 0 && (
          <p className="px-4 pb-1 text-sm text-on-ink-secondary">
            Aucun nageur trouvé. Seuls les inscrits à une compétition suivie sur LiveFFN sont
            référencés.
          </p>
        )}
        {hits.length > 0 && (
          <ul className="bg-surface text-ink">
            {hits.map((h) => (
              <li key={h.iuf} className="border-b border-line">
                <Link href={`/nageur/${h.iuf}`} className="flex items-center gap-3 px-4 py-3">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="display-xs truncate uppercase">
                      {h.lastName} {h.firstName}
                    </span>
                    <span className="truncate text-[13px] text-text-muted">
                      {[h.birthYear, h.clubName].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <Chevron />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
