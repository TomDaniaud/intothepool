"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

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
    match: (p: string) => p === "/",
    path: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
    fillable: true,
  },
  {
    href: "/recherche",
    label: "Recherche",
    match: (p: string) => p.startsWith("/recherche") || p.startsWith("/nageur"),
    path: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="M20 20l-3.5-3.5" />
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

/** Barre de navigation en cases, collée en bas de l'écran */
export function TabBar() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Navigation principale"
      className="fixed inset-x-0 bottom-0 z-20 mx-auto grid max-w-xl grid-cols-4 gap-0.5 bg-ink pt-0.5 pb-[max(16px,env(safe-area-inset-bottom))]"
    >
      {TABS.map((t) => {
        const active = t.match(pathname);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={`label-tab flex min-h-14 flex-col items-center gap-1 px-1 pt-2.5 pb-2 ${
              active ? "bg-on-ink font-extrabold text-ink" : "bg-ink-raised text-on-ink-secondary"
            }`}
          >
            {icon(t.path, active && t.fillable)}
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
