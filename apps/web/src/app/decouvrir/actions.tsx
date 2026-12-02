"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { isStandalone, openInstallGuide } from "@/components/install-guide";
import { installPlatform } from "@/lib/install-platform";

type Where = "loading" | "phone" | "desktop" | "installed";

function useWhere(): Where {
  const [where, setWhere] = useState<Where>("loading");
  useEffect(() => {
    if (isStandalone()) setWhere("installed");
    else
      setWhere(
        installPlatform(navigator.userAgent, navigator.maxTouchPoints) === "other"
          ? "desktop"
          : "phone",
      );
  }, []);
  return where;
}

const base =
  "flex min-h-13 items-center justify-center gap-2 px-4 text-[0.9375rem] font-extrabold uppercase tracking-wide";

const Arrow = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

/**
 * Les actions de la page, en cases jointives : installer l'app (tutoriel du téléphone) et, sauf
 * quand la barre de recherche est déjà là, chercher un nageur. Déjà installée : « Mes nageurs ».
 * Sur ordinateur, rien à installer : une ligne explique comment l'avoir sur le téléphone.
 */
export function DiscoverActions({
  tone = "dark",
  withSearch = true,
}: {
  tone?: "dark" | "light";
  /** Sans le lien « Chercher un nageur » quand la barre de recherche est déjà à côté */
  withSearch?: boolean;
}) {
  const where = useWhere();
  const primary = tone === "dark" ? "bg-level-dep text-ink" : "bg-ink text-on-ink";
  const secondary = tone === "dark" ? "bg-ink-raised text-on-ink" : "bg-tile-strong text-ink";
  const search = withSearch && (
    <Link href="/#recherche" className={`${base} ${where === "desktop" ? primary : secondary}`}>
      Chercher un nageur
    </Link>
  );

  return (
    <div className="flex flex-col gap-2">
      <div
        className={`grid grid-cols-1 gap-0.5 ${where !== "desktop" && withSearch ? "min-[420px]:grid-cols-2" : ""}`}
      >
        {where === "installed" ? (
          <Link href="/mes-nageurs" className={`${base} ${primary}`}>
            Mes nageurs <Arrow />
          </Link>
        ) : where === "desktop" ? null : (
          <button
            type="button"
            onClick={openInstallGuide}
            // Avant la détection de l'appareil, la case est là (pas de saut de mise en page)
            disabled={where === "loading"}
            className={`${base} ${primary}`}
          >
            Installer l'app <Arrow />
          </button>
        )}
        {search}
      </div>
      {where === "desktop" ? (
        <p
          className={`text-[0.8125rem] ${tone === "dark" ? "text-on-ink-muted" : "text-text-muted"}`}
        >
          Pour l'installer, ouvrez intothepool.fr sur votre téléphone.
        </p>
      ) : null}
    </div>
  );
}

/** Partager la page (feuille de partage du téléphone, sinon copie du lien) : pour les clubs */
export function SharePageButton() {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = `${location.origin}/decouvrir`;
    const data = {
      title: "Intothepool",
      text: "Suivez vos nageurs en compétition : heure de passage, série, couloir et résultats en direct. Gratuit.",
      url,
    };
    try {
      if (navigator.share) {
        await navigator.share(data);
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Partage annulé : rien à faire
    }
  }

  return (
    <button
      type="button"
      onClick={share}
      className={`${base} w-full bg-ink text-on-ink`}
      aria-live="polite"
    >
      {copied ? "Lien copié" : "Partager cette page"}
    </button>
  );
}
