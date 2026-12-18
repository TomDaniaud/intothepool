"use client";

import { usePathname, useRouter } from "next/navigation";
import { type MouseEvent, useEffect, useState } from "react";
/**
 * Bouton retour des en-têtes. Si l'utilisateur est arrivé depuis une page du site, il revient en
 * arrière dans l'historique (avec le titre de la page précédente) ; sinon (lien partagé, nouvel
 * onglet, arrivée depuis un moteur de recherche) il mène à la cible par défaut de la page.
 *
 * L'historique interne est une pile tenue dans sessionStorage par `BackTracker` (monté une fois,
 * dans la barre de navigation) : rien n'est lu côté serveur, les pages restent en cache.
 */
import Link from "@/components/link";

interface Entry {
  path: string;
  label: string | null;
}

const KEY = "itp:historique";
const EVENT = "itp:historique";
const MAX = 50;

/** Libellés des pages dont le titre n'en est pas un (« Qui nage aujourd'hui ? ») */
const FIXED: Record<string, string> = {
  "/": "Accueil",
  "/mes-nageurs": "Mes nageurs",
  "/compte": "Compte",
};

function read(): Entry[] {
  try {
    const raw = sessionStorage.getItem(KEY);
    const stack = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(stack) ? (stack as Entry[]) : [];
  } catch {
    return [];
  }
}

function write(stack: Entry[]) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(stack.slice(-MAX)));
  } catch {
    // Stockage indisponible (navigation privée…) : le retour garde sa cible par défaut
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Titre de la page affichée : le h1 de l'en-tête, les retours à la ligne comptant pour un espace */
function currentLabel(path: string): string | null {
  if (FIXED[path]) return FIXED[path];
  const h1 = document.querySelector("main h1");
  if (!h1) return null;
  const copy = h1.cloneNode(true) as HTMLElement;
  for (const br of copy.querySelectorAll("br")) br.replaceWith(" ");
  const text = (copy.textContent ?? "").replace(/\s+/g, " ").trim();
  return text || null;
}

let firstRun = true;
let popped = false;
let replacing = false;

/** Retient le titre de la page encore affichée (avant qu'un clic ne mène ailleurs) */
function rememberLabel(e?: Event) {
  // Lien qui remplace l'entrée d'historique (onglets d'une même page) : la pile fera de même
  if (e?.type === "click" && e.target instanceof Element) {
    replacing = Boolean(e.target.closest('a[data-history="replace"]'));
  }
  const stack = read();
  const top = stack.at(-1);
  if (!top || top.path !== window.location.pathname) return;
  const label = currentLabel(top.path);
  if (label && label !== top.label) {
    top.label = label;
    write(stack);
  }
}

/** Tient la pile des pages vues dans cet onglet ; à monter une seule fois, dans la mise en page */
export function BackTracker() {
  const pathname = usePathname();

  useEffect(() => {
    const onPop = () => {
      popped = true;
    };
    window.addEventListener("popstate", onPop);
    // Phase de capture : avant que Next ne remplace la page
    document.addEventListener("click", rememberLabel, true);
    document.addEventListener("keydown", rememberLabel, true);
    return () => {
      window.removeEventListener("popstate", onPop);
      document.removeEventListener("click", rememberLabel, true);
      document.removeEventListener("keydown", rememberLabel, true);
    };
  }, []);

  useEffect(() => {
    let stack = read();
    const top = stack.at(-1);
    if (firstRun) {
      firstRun = false;
      // Chargement complet : on ne garde la pile que pour un rechargement ou un retour du
      // navigateur sur cette même page ; une arrivée par lien ou par adresse repart de zéro.
      const nav = performance.getEntriesByType("navigation")[0] as
        | PerformanceNavigationTiming
        | undefined;
      const keep =
        (nav?.type === "reload" || nav?.type === "back_forward") && top?.path === pathname;
      if (!keep) stack = [{ path: pathname, label: null }];
    } else if (popped && stack.at(-2)?.path === pathname) {
      stack.pop();
    } else if (top?.path !== pathname) {
      if (replacing && !popped) stack.pop();
      stack.push({ path: pathname, label: null });
    }
    popped = false;
    replacing = false;
    write(stack);
    // Le titre de la page arrive avec son contenu
    const timer = window.setTimeout(rememberLabel, 300);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  return null;
}

/**
 * Cible d'un retour : la page précédente de l'onglet (retour arrière dans l'historique), sinon
 * `href`. Partagé par le bouton retour des en-têtes et la croix du studio.
 */
function useBack(href: string) {
  const pathname = usePathname();
  const router = useRouter();
  const [previous, setPrevious] = useState<Entry | null>(null);

  useEffect(() => {
    const update = () => {
      const stack = read();
      setPrevious(stack.at(-1)?.path === pathname ? (stack.at(-2) ?? null) : null);
    };
    update();
    window.addEventListener(EVENT, update);
    return () => window.removeEventListener(EVENT, update);
  }, [pathname]);

  return {
    previous,
    link: {
      href: previous?.path ?? href,
      // Sans page précédente, le retour remonte à la page parente en remplaçant celle-ci : sinon
      // le retour de la parente ramènerait ici, et les deux pages se renverraient l'une à l'autre
      replace: !previous,
      "data-history": previous ? undefined : "replace",
      onClick: (e: MouseEvent) => {
        if (!previous || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        router.back();
      },
    },
  };
}

export function BackLink({ href, label }: { href: string; label: string }) {
  const { previous, link } = useBack(href);
  return (
    <Link
      {...link}
      className="flex min-h-8 min-w-0 items-center gap-1.5 text-[0.9375rem] font-semibold text-on-ink"
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="shrink-0"
      >
        <path d="M15 18l-6-6 6-6" />
      </svg>
      <span className="truncate">{previous ? (previous.label ?? "Retour") : label}</span>
    </Link>
  );
}

/** Croix de fermeture (studio) : comme le bouton retour, sans libellé visible */
export function CloseLink({
  href,
  label,
  className,
}: {
  href: string;
  /** Libellé lu par les lecteurs d'écran */
  label: string;
  className?: string;
}) {
  const { link } = useBack(href);
  return (
    <Link {...link} aria-label={label} className={className}>
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </Link>
  );
}
