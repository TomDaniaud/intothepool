"use client";

import { useEffect, useState } from "react";
import { isStandalone, openInstallGuide } from "@/components/install-guide";
import { actionClass, RowContent, rowClass, SettingsGroup } from "@/components/settings-list";
import { installPlatform } from "@/lib/install-platform";

const DEV = process.env.NODE_ENV !== "production";

type State = "loading" | "hidden" | "installed" | "browser";

/**
 * Où en est l'installation : app déjà installée, téléphone dans le navigateur, ou rien à
 * proposer (ordinateur). En développement, `?tuto=…` force l'affichage comme pour le bandeau.
 */
function useInstallState(): State {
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
  return state;
}

/**
 * Section App du compte : sur téléphone, dans le navigateur, une ligne toujours là pour rouvrir le
 * tutoriel d'installation, même si le bandeau a été fermé. Une fois l'app installée, elle le dit.
 * Sur ordinateur, rien. En développement, `?tuto=…` force l'affichage comme pour le bandeau.
 */
export function InstallAppSection() {
  const state = useInstallState();

  if (state === "loading" || state === "hidden") return null;

  return (
    <SettingsGroup label="App">
      <div className={rowClass}>
        {state === "installed" ? (
          <RowContent
            label="App installée"
            detail="Intothepool est sur l'écran d'accueil de cet appareil."
            chevron={false}
          />
        ) : (
          <RowContent
            label="Installer l'app sur l'écran d'accueil"
            detail="Ouverture en un geste, plein écran, et sur iPhone les notifications."
            chevron={false}
            value={
              <button type="button" onClick={openInstallGuide} className={actionClass()}>
                Voir comment
              </button>
            }
          />
        )}
      </div>
    </SettingsGroup>
  );
}

/**
 * Ligne « Installer l'app » d'une liste de réglages : sur téléphone dans le navigateur, elle
 * rouvre le tutoriel ; une fois l'app installée, elle le dit ; sur ordinateur, rien.
 */
export function InstallAppRow() {
  const state = useInstallState();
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
