"use client";

import { type ReactNode, useEffect, useState } from "react";
import { Segmented } from "@/components/toggle";
import { PageHeader } from "@/components/ui";

export interface PageTab {
  /** Ancre de l'onglet dans l'adresse (#international) ; le premier onglet n'en a pas */
  id: string;
  label: string;
  content: ReactNode;
}

/**
 * Page à onglets sous l'en-tête, contenus rendus côté serveur : l'onglet choisi est noté dans
 * l'ancre de l'adresse (sans entrée d'historique), pour qu'un retour depuis une page ouverte
 * dans un onglet y ramène, et qu'un lien puisse viser un onglet. La page reste en cache.
 */
export function TabbedPage({
  back,
  label,
  header,
  tabs,
}: {
  back?: { href: string; label: string };
  /** Nom du choix pour les lecteurs d'écran */
  label: string;
  /** Contenu de l'en-tête (titre, sous-titre) */
  header: ReactNode;
  tabs: PageTab[];
}) {
  const ids = tabs.map((t) => t.id);
  const first = ids[0] ?? "";
  const key = ids.join(",");
  const [active, setActive] = useState(first);

  useEffect(() => {
    const known = key.split(",");
    const read = () => {
      const hash = window.location.hash.slice(1);
      setActive(known.includes(hash) ? hash : (known[0] ?? ""));
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [key]);

  const choose = (id: string) => {
    setActive(id);
    const { pathname, search } = window.location;
    const hash = id === first ? "" : `#${id}`;
    // Garde l'état du routeur de Next : seule l'adresse change
    window.history.replaceState(window.history.state, "", `${pathname}${search}${hash}`);
  };

  return (
    <>
      <PageHeader
        back={back}
        tabs={
          <Segmented
            deep
            label={label}
            value={active}
            onChange={choose}
            options={tabs.map((t) => ({ value: t.id, label: t.label }))}
          />
        }
      >
        {header}
      </PageHeader>
      {tabs.map((t) => (
        <div key={t.id} hidden={t.id !== active}>
          {t.content}
        </div>
      ))}
    </>
  );
}
