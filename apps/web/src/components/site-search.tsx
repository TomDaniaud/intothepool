"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { Chevron, CompetitionRow } from "@/components/ui";
import { formatShortRange } from "@/lib/format";

interface Results {
  swimmers: Array<{
    iuf: string;
    lastName: string;
    firstName: string;
    birthYear: number | null;
    clubName: string | null;
  }>;
  competitions: Array<{
    id: string;
    name: string;
    location: string | null;
    level: string;
    startDate: string;
    endDate: string | null;
  }>;
  clubs: Array<{ id: string; name: string; region: string | null }>;
}

const EMPTY: Results = { swimmers: [], competitions: [], clubs: [] };
const MIN = 3;

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <li>
      <h2 className="label-band bg-tile-soft px-4 pt-2.5 pb-2">{title}</h2>
      <ul className="flex flex-col">{children}</ul>
    </li>
  );
}

/** Champ de recherche principal (nageurs, compétitions, clubs), posé dans un en-tête sombre */
export function SiteSearch() {
  const inputId = useId();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Results>(EMPTY);
  const [state, setState] = useState<"idle" | "loading" | "done" | "error" | "limited">("idle");

  useEffect(() => {
    const q = query.trim();
    if (q.length < MIN) {
      setHits(EMPTY);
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
          setHits(EMPTY);
          setState("limited");
          return;
        }
        if (!res.ok) throw new Error(String(res.status));
        setHits((await res.json()) as Results);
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
  const total = hits.swimmers.length + hits.competitions.length + hits.clubs.length;
  return (
    <div className="flex flex-col gap-2.5">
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
          autoComplete="off"
          placeholder="Ex. Vernay Léa, Lyon, Dauphins"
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
        {state === "done" && total === 0 && (
          <p className="px-4 pb-1 text-sm text-on-ink-secondary">
            Rien trouvé. Seuls les nageurs inscrits à une compétition suivie sur LiveFFN sont
            référencés.
          </p>
        )}
        {total > 0 && (
          <ul className="flex flex-col bg-surface text-ink">
            {hits.swimmers.length > 0 && (
              <Group title="Nageurs">
                {hits.swimmers.map((h) => (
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
              </Group>
            )}
            {hits.competitions.length > 0 && (
              <Group title="Compétitions">
                {hits.competitions.map((c, i) => (
                  <li key={c.id}>
                    <CompetitionRow
                      href={`/competition/${c.id}`}
                      level={c.level}
                      title={c.location ?? c.name}
                      subtitle={c.name}
                      dates={formatShortRange(c.startDate, c.endDate)}
                      striped={i % 2 === 1}
                    />
                  </li>
                ))}
              </Group>
            )}
            {hits.clubs.length > 0 && (
              <Group title="Clubs">
                {hits.clubs.map((c) => (
                  <li key={c.id} className="border-b border-line">
                    <Link
                      href={`/club/${encodeURIComponent(c.id)}`}
                      className="flex items-center gap-3 px-4 py-3"
                    >
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="display-xs truncate uppercase">{c.name}</span>
                        {c.region && (
                          <span className="truncate text-[13px] text-text-muted">{c.region}</span>
                        )}
                      </span>
                      <Chevron />
                    </Link>
                  </li>
                ))}
              </Group>
            )}
          </ul>
        )}
      </div>
    </div>
  );
}
