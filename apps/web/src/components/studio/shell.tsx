"use client";

import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";
import Link from "@/components/link";
import { displayName } from "@/lib/format";
import type { SearchHit } from "@/lib/search";
import { useStudio } from "./context";

const PAGES = [
  { path: "", label: "Mes épreuves", question: "Où suis-je le meilleur ?" },
  { path: "/courses", label: "Mes courses", question: "Quand et où suis-je rapide ?" },
  { path: "/passages", label: "Passages", question: "Où est-ce que je perds du temps ?" },
  { path: "/classements", label: "Classements", question: "Qui sont les meilleurs ?" },
  { path: "/club", label: "Mon club", question: "Qui nage quoi, qui progresse ?" },
  { path: "/comparer", label: "Comparer", question: "Qui est devant, et où ?" },
  { path: "/nageurs", label: "Mes nageurs", question: "Qui progresse ?" },
];

/** Cadre du studio : nageur affiché, pages à gauche (en haut sur téléphone), contenu */
export function StudioShell({ children }: { children: ReactNode }) {
  const { swimmer, syncedAt, races } = useStudio();
  const pathname = usePathname();
  const base = `/studio/${swimmer.iuf}`;
  const isActive = (path: string) =>
    path === ""
      ? pathname === base || pathname.startsWith(`${base}/epreuve`)
      : pathname.startsWith(base + path);
  const tabs = useRef<HTMLElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: recentre l'onglet à chaque page
  useEffect(() => {
    tabs.current
      ?.querySelector("[aria-current]")
      ?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [pathname]);

  return (
    <div data-wide="" className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="flex flex-col bg-ink text-on-ink lg:sticky lg:top-14 lg:h-[calc(100dvh-56px)]">
        <SwimmerPicker />
        <nav
          ref={tabs}
          aria-label="Studio"
          className="flex gap-1 overflow-x-auto px-3 pb-2.5 [scrollbar-width:none] lg:flex-col lg:px-2 lg:pt-2"
        >
          {PAGES.map((p) => {
            const active = isActive(p.path);
            return (
              <Link
                key={p.path}
                href={base + p.path}
                aria-current={active ? "page" : undefined}
                className={`shrink-0 rounded-md px-3 py-2 text-sm font-semibold whitespace-nowrap ${
                  active ? "bg-on-ink text-ink" : "text-on-ink-secondary hover:bg-ink-raised"
                }`}
              >
                {p.label}
                <span
                  className={`block text-xs font-normal max-lg:hidden ${active ? "text-text-secondary" : "text-on-ink-muted"}`}
                >
                  {p.question}
                </span>
              </Link>
            );
          })}
        </nav>
        <p className="mt-auto px-5 pb-5 text-xs leading-relaxed text-on-ink-muted max-lg:hidden">
          {races.length} courses individuelles, historique FFN du{" "}
          {new Date(syncedAt).toLocaleDateString("fr-FR")}.
        </p>
      </aside>
      <main className="min-w-0">{children}</main>
    </div>
  );
}

/** Nageur affiché ; ouvre les nageurs suivis et la recherche */
function SwimmerPicker() {
  const { swimmer, followed } = useStudio();
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const section = pathname.split("/")[3];
  const go = (iuf: string) => {
    setOpen(false);
    router.push(`/studio/${iuf}${section && section !== "epreuve" ? `/${section}` : ""}`);
  };
  return (
    <div className="relative px-3 pt-3 pb-2.5 lg:px-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between gap-3 rounded-md bg-ink-raised px-3 py-2 text-left"
      >
        <span className="min-w-0">
          <span className="block truncate font-semibold">{swimmer.name}</span>
          <span className="block truncate text-xs text-on-ink-muted">
            {[swimmer.birthYear, swimmer.clubName].filter(Boolean).join(" · ")}
          </span>
        </span>
        <span aria-hidden="true" className={`transition-transform ${open ? "rotate-180" : ""}`}>
          ⌄
        </span>
      </button>
      {open ? (
        <div className="absolute inset-x-3 top-full z-40 rounded-md bg-surface p-2 text-ink shadow-[0_12px_40px_rgb(14_31_51/0.35)] lg:inset-x-2 lg:w-80">
          <SwimmerSearch
            autoFocus
            suggestions={followed.filter((f) => f.iuf !== swimmer.iuf)}
            onPick={(s) => go(s.iuf)}
          />
        </div>
      ) : null}
    </div>
  );
}

export interface PickedSwimmer {
  iuf: string;
  name: string;
}

/** Recherche d'un nageur ; champ vide : les nageurs suivis */
export function SwimmerSearch({
  suggestions,
  onPick,
  autoFocus = false,
}: {
  suggestions: Array<PickedSwimmer & { clubName: string | null; birthYear: number | null }>;
  onPick: (swimmer: PickedSwimmer) => void;
  autoFocus?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<typeof suggestions | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (autoFocus) input.current?.focus();
  }, [autoFocus]);
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setHits(null);
      setMessage(null);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error();
        const all = ((await res.json()) as { hits?: SearchHit[] }).hits ?? [];
        const swimmers = all.flatMap((h) =>
          // Identifiant négatif : nageur étranger, sans historique FFN à analyser
          h.type === "swimmer" && /^\d+$/.test(h.iuf)
            ? [
                {
                  iuf: h.iuf,
                  name: displayName(h.lastName, h.firstName),
                  clubName: h.clubName,
                  birthYear: h.birthYear,
                },
              ]
            : [],
        );
        setHits(swimmers);
        setMessage(swimmers.length ? null : "Aucun nageur trouvé.");
      } catch {
        if (!controller.signal.aborted) setMessage("Recherche indisponible, réessayez.");
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);
  const list = hits ?? suggestions;
  return (
    <div>
      <input
        ref={input}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Chercher un nageur"
        aria-label="Chercher un nageur"
        className="h-10 w-full rounded-md bg-surface-sunken px-3 text-sm font-medium placeholder:font-normal placeholder:text-text-muted max-sm:text-base"
      />
      <p aria-live="polite" className="px-1 text-xs text-text-muted">
        {message}
      </p>
      <ul className="mt-1 max-h-72 overflow-y-auto">
        {list.map((s) => (
          <li key={s.iuf}>
            <button
              type="button"
              onClick={() => onPick(s)}
              className="w-full rounded-md px-3 py-2 text-left hover:bg-tile-soft"
            >
              <span className="block text-sm font-semibold">{s.name}</span>
              <span className="block truncate text-xs text-text-muted">
                {[s.birthYear, s.clubName].filter(Boolean).join(" · ")}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
