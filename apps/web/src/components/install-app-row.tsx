"use client";

import { useEffect, useState } from "react";
import { isStandalone, openInstallGuide } from "@/components/install-guide";
import { RowContent, rowClass } from "@/components/settings-list";
import { SectionTitle } from "@/components/ui";
import { installPlatform } from "@/lib/install-platform";

const DEV = process.env.NODE_ENV !== "production";

type State = "loading" | "hidden" | "installed" | "browser";

/**
 * Section App du compte : sur téléphone, dans le navigateur, une ligne toujours là pour rouvrir le
 * tutoriel d'installation, même si le bandeau a été fermé. Une fois l'app installée, elle le dit.
 * Sur ordinateur, rien. En développement, `?tuto=…` force l'affichage comme pour le bandeau.
 */
export function InstallAppSection() {
  const [state, setState] = useState<State>("loading");

  useEffect(() => {
    if (isStandalone()) {
      setState("installed");
      return;
    }
    const forced = DEV && new URLSearchParams(location.search).has("tuto");
    const phone = installPlatform(navigator.userAgent, navigator.maxTouchPoints) !== "other";
    setState(forced || phone ? "browser" : "hidden");
  }, []);

  if (state === "loading" || state === "hidden") return null;

  return (
    <section>
      <SectionTitle>App</SectionTitle>
      <div className="border-t border-line">
        {state === "installed" ? (
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3.5">
            <span className="flex flex-col gap-0.5">
              <span className="display-xs uppercase">App installée</span>
              <span className="text-[0.8125rem] text-text-muted">
                Intothepool est sur l'écran d'accueil de cet appareil.
              </span>
            </span>
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="shrink-0"
            >
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          </div>
        ) : (
          <button
            type="button"
            onClick={openInstallGuide}
            className="flex w-full items-center justify-between gap-3 border-b border-line px-4 py-3.5 text-left"
          >
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="display-xs uppercase">Installer l'app sur l'écran d'accueil</span>
              <span className="text-[0.8125rem] text-text-muted">
                Ouverture en un geste, plein écran, et sur iPhone les notifications.
              </span>
            </span>
            <span className="min-h-11 shrink-0 content-center bg-ink px-4 text-sm font-extrabold text-on-ink">
              Voir comment
            </span>
          </button>
        )}
      </div>
    </section>
  );
}

/**
 * Ligne « Installer l'app » d'une liste de réglages : sur téléphone dans le navigateur, elle
 * rouvre le tutoriel ; une fois l'app installée, elle le dit ; sur ordinateur, rien.
 */
export function InstallAppRow() {
  const [state, setState] = useState<State>("loading");
  useEffect(() => {
    if (isStandalone()) {
      setState("installed");
      return;
    }
    const forced = DEV && new URLSearchParams(location.search).has("tuto");
    const phone = installPlatform(navigator.userAgent, navigator.maxTouchPoints) !== "other";
    setState(forced || phone ? "browser" : "hidden");
  }, []);
  if (state === "loading" || state === "hidden") return null;
  if (state === "installed") {
    return (
      <div className={rowClass}>
        <RowContent
          label="App installée"
          detail="Sur l'écran d'accueil de cet appareil"
          chevron={false}
        />
      </div>
    );
  }
  return (
    <button type="button" onClick={openInstallGuide} className={rowClass}>
      <RowContent label="Installer l'app" detail="Sur l'écran d'accueil, en quelques gestes" />
    </button>
  );
}
