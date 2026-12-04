"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { SkeletonLine } from "@/components/ui";
import { formatShortRange } from "@/lib/format";
import type { SearchHit } from "@/lib/search";

const MIN = 3;

/** Sigle du type de suggestion, à droite de la ligne */
const TYPES: Record<SearchHit["type"], { label: string; className: string }> = {
  swimmer: { label: "Nageur", className: "bg-kind-swimmer-tint text-kind-swimmer" },
  competition: {
    label: "Compétition",
    className: "bg-kind-competition-tint text-kind-competition",
  },
  club: { label: "Club", className: "bg-kind-club-tint text-kind-club" },
};

function describe(hit: SearchHit): { href: string; title: string; meta: string } {
  switch (hit.type) {
    case "swimmer":
      return {
        href: `/nageur/${hit.iuf}`,
        title: `${hit.lastName} ${hit.firstName}`,
        meta: [hit.birthYear, hit.clubName].filter(Boolean).join(" · "),
      };
    case "competition":
      return {
        href: `/competition/${hit.id}`,
        title: hit.location ?? hit.name,
        meta: [formatShortRange(hit.startDate, hit.endDate), hit.location ? hit.name : null]
          .filter(Boolean)
          .join(" · "),
      };
    case "club":
      return {
        href: `/club/${encodeURIComponent(hit.id)}`,
        title: hit.name,
        meta: hit.region ?? "",
      };
  }
}

/**
 * Champ de recherche principal, posé dans un en-tête sombre. Les suggestions (nageurs,
 * compétitions, clubs mêlés par pertinence) s'ouvrent par-dessus la page, en liste déroulante.
 */
export function SiteSearch({
  placeholder = "Ex. Vernay Léa, Lyon, Dauphins",
}: {
  /** Texte indicatif du champ (la page Découvrir en donne un générique) */
  placeholder?: string;
} = {}) {
  const router = useRouter();
  const inputId = useId();
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "done" | "error" | "limited">("idle");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  useEffect(() => {
    const q = query.trim();
    setActive(-1);
    if (q.length < MIN) {
      setHits([]);
      setState("idle");
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setState("loading");
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        });
        if (res.status === 429) {
          setHits([]);
          setState("limited");
          return;
        }
        if (!res.ok) throw new Error(String(res.status));
        setHits(((await res.json()) as { hits?: SearchHit[] }).hits ?? []);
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

  // Un clic ou une tabulation hors du champ et de la liste referme les suggestions
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("focusin", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("focusin", close);
    };
  }, [open]);

  const q = query.trim();
  const short = q.length > 0 && q.length < MIN;
  const message = short
    ? `Encore ${MIN - q.length} lettre${MIN - q.length > 1 ? "s" : ""}…`
    : state === "error"
      ? "La recherche est momentanément indisponible."
      : state === "limited"
        ? "Beaucoup de recherches d'affilée : patientez une minute avant de réessayer."
        : state === "done" && hits.length === 0
          ? "Rien trouvé. Seuls les nageurs inscrits à une compétition suivie sur LiveFFN sont référencés."
          : null;
  // Première réponse attendue : trois lignes de squelette plutôt qu'une liste vide
  const searching = state === "loading" && hits.length === 0;
  const expanded = open && (hits.length > 0 || message !== null || searching);

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      setOpen(false);
      return;
    }
    if (hits.length === 0) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      const step = e.key === "ArrowDown" ? 1 : -1;
      // -1 : retour au champ, sans suggestion choisie
      setActive((i) => ((i + 1 + step + hits.length + 1) % (hits.length + 1)) - 1);
    } else if (e.key === "Enter" && active >= 0 && hits[active]) {
      e.preventDefault();
      setOpen(false);
      router.push(describe(hits[active]).href);
    }
  }

  return (
    <div ref={rootRef} className="flex flex-col gap-2.5">
      <label htmlFor={inputId} className="text-sm font-semibold text-on-ink-secondary">
        Nageur, compétition ou club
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
          role="combobox"
          aria-expanded={expanded}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          autoComplete="off"
          placeholder={placeholder}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          className="h-[68px] w-full bg-on-ink pr-[18px] pl-[58px] text-[1.3125rem] font-semibold text-ink shadow-[inset_0_-5px_0_var(--color-live)] outline-offset-[-3px] placeholder:font-medium placeholder:text-text-muted"
        />

        {/* Par-dessus la page, de bord à bord de la colonne, juste sous l'en-tête sombre (pb-7) */}
        <div
          className={`absolute inset-x-[-16px] top-[calc(100%+28px)] z-40 max-h-[min(65dvh,560px)] overflow-y-auto bg-surface text-ink shadow-[0_16px_32px_rgba(14,31,51,0.35)] ${
            expanded ? "" : "hidden"
          }`}
        >
          <p
            aria-live="polite"
            className={message ? "px-4 py-3 text-sm text-text-secondary" : "sr-only"}
          >
            {message ??
              (state === "done" ? `${hits.length} suggestion${hits.length > 1 ? "s" : ""}` : "")}
          </p>
          {searching && (
            <div aria-hidden="true" className="flex flex-col">
              {["w-44", "w-36", "w-40"].map((w) => (
                <div key={w} className="flex items-center gap-3 border-b border-line px-4 py-3">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <SkeletonLine className={`display-xs ${w}`} />
                    <SkeletonLine className="mt-0.5 w-28 text-[0.8125rem]" />
                  </span>
                  <SkeletonLine className="w-12 text-[0.625rem]" />
                </div>
              ))}
            </div>
          )}
          {hits.length > 0 && (
            <div id={listId} role="listbox" aria-label="Suggestions" className="flex flex-col">
              {hits.map((hit, i) => {
                const d = describe(hit);
                const type = TYPES[hit.type];
                return (
                  <div
                    key={`${hit.type}-${d.href}`}
                    id={`${listId}-${i}`}
                    role="option"
                    tabIndex={-1}
                    aria-selected={i === active}
                    className={`border-b border-line ${i === active ? "bg-tile-soft" : ""}`}
                  >
                    <Link
                      href={d.href}
                      tabIndex={-1}
                      onClick={() => setOpen(false)}
                      className="flex items-center gap-3 px-4 py-3 hover:bg-tile-soft"
                    >
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="display-xs truncate uppercase">{d.title}</span>
                        {d.meta && (
                          <span className="truncate text-[0.8125rem] text-text-muted">
                            {d.meta}
                          </span>
                        )}
                      </span>
                      <span
                        className={`shrink-0 px-1.5 py-px text-[0.625rem] font-extrabold uppercase tracking-wider ${type.className}`}
                      >
                        {type.label}
                      </span>
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
