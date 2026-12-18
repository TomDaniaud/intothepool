"use client";

import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import Link from "@/components/link";
import { BackTracker } from "./back-link";

const icon = (path: ReactNode, filled: boolean) => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill={filled ? "currentColor" : "none"}
    stroke={filled ? "none" : "currentColor"}
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {path}
  </svg>
);

const TABS = [
  {
    href: "/",
    label: "Accueil",
    // L'accueil porte aussi la recherche
    match: (p: string) => p === "/",
    path: (
      <>
        <path d="M3 11.5L12 4l9 7.5" />
        <path d="M5.5 9.5V20h13V9.5" />
      </>
    ),
    fillable: false,
  },
  {
    href: "/mes-nageurs",
    label: "Mes nageurs",
    match: (p: string) => p.startsWith("/mes-nageurs"),
    path: <path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z" />,
    fillable: true,
  },
  {
    href: "/compte",
    label: "Compte",
    match: (p: string) => p.startsWith("/compte") || p.startsWith("/connexion"),
    path: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
      </>
    ),
    fillable: false,
  },
];

/** « /index » (régénération de l'accueil) et barre finale → chemin de la page */
const normalize = (p: string) => (p === "/index" ? "/" : p.replace(/(.)\/$/, "$1"));

/**
 * Barre de navigation en haut : la marque (présentation) à gauche, à droite un sélecteur compact
 * de trois onglets en icônes (nom lu par les lecteurs d'écran). Une pastille blanche glisse
 * sous l'onglet actif d'une page à l'autre.
 */
export function TopNav() {
  const pathname = normalize(usePathname());
  // Une page pré-générée (accueil en ISR) peut sortir du serveur sans onglet actif (chemin
  // « /index » à la régénération), et l'hydratation ne corrige pas les classes : les onglets
  // sont recréés une fois la page affichée, avec le chemin réel.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const activeIndex = TABS.findIndex((t) => t.match(pathname));
  return (
    <nav
      aria-label="Navigation principale"
      className="sticky top-0 z-20 flex items-center justify-between gap-2 bg-ink py-2 pr-2 pl-3 pt-[max(8px,env(safe-area-inset-top))] text-on-ink [view-transition-name:barre]"
    >
      {/* Historique interne de l'onglet, pour les boutons retour des en-têtes */}
      <BackTracker />
      {/* Le nom de l'app mène à sa présentation ; l'accueil reste dans l'onglet Accueil */}
      <Link
        href="/decouvrir"
        aria-current={pathname === "/decouvrir" ? "page" : undefined}
        className="flex min-h-10 items-center font-display text-[0.9375rem] font-extrabold uppercase"
      >
        Intothepool
      </Link>
      {/* Trois icônes ; une pastille blanche glisse sous l'onglet actif */}
      <div
        key={hydrated ? "client" : "server"}
        className="relative grid grid-cols-3 rounded-[10px] bg-ink-raised p-[3px]"
      >
        <span
          aria-hidden="true"
          className={`absolute top-[3px] left-[3px] h-[38px] w-11 rounded-[7px] bg-on-ink transition-[transform,opacity] duration-300 ease-out motion-reduce:transition-none ${
            activeIndex < 0 ? "opacity-0" : "opacity-100"
          }`}
          style={{ transform: `translateX(${Math.max(activeIndex, 0) * 100}%)` }}
        />
        {TABS.map((t, i) => {
          const active = i === activeIndex;
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={active ? "page" : undefined}
              title={t.label}
              className={`relative grid h-[38px] w-11 place-items-center transition-colors duration-300 motion-reduce:transition-none ${
                active ? "text-ink" : "text-on-ink-secondary"
              }`}
            >
              {icon(t.path, active && t.fillable)}
              <span className="sr-only">{t.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
