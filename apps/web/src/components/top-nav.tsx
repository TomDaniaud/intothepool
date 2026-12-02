"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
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

/** Barre de navigation en haut : la marque (accueil) à gauche, trois cases à droite */
export function TopNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Navigation principale"
      className="sticky top-0 z-20 flex items-stretch justify-between gap-0.5 bg-ink pt-[env(safe-area-inset-top)] text-on-ink"
    >
      {/* Historique interne de l'onglet, pour les boutons retour des en-têtes */}
      <BackTracker />
      {/* Le nom de l'app mène à sa présentation ; l'accueil reste dans l'onglet Accueil */}
      <Link
        href="/decouvrir"
        aria-current={pathname === "/decouvrir" ? "page" : undefined}
        className="flex items-center px-4 font-display text-lg font-extrabold uppercase tracking-wider"
      >
        Intothepool
      </Link>
      <div className="grid grid-cols-3 gap-0.5">
        {TABS.map((t) => {
          const active = t.match(pathname);
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={active ? "page" : undefined}
              className={`label-tab flex min-h-14 w-[76px] flex-col items-center justify-center gap-1 px-1 text-[0.75rem] ${
                active ? "bg-on-ink font-extrabold text-ink" : "bg-ink-raised text-on-ink-secondary"
              }`}
            >
              {icon(t.path, active && t.fillable)}
              {t.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
