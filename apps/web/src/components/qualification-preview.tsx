"use client";

import type { EventQualification } from "@intothepool/core/qualifications";
import { useEffect, useState } from "react";
import { QualificationEmpty, QualificationTarget } from "@/components/qualification-summary";
import { ITEM_TITLE, LockedCard, Skeleton } from "@/components/ui";

type Preview =
  | { state: "loading" | "anonymous" | "locked" | "empty" | "none" }
  | { state: "ok"; target: EventQualification; since: string };

/**
 * Aperçu des qualifications sur la fiche nageur (lu dans le navigateur : la fiche reste une page
 * publique en cache). Offre premium : l'épreuve cible se calcule avec l'historique Extranat. Sans
 * accès, une case d'exemple grisée et l'invitation à créer un compte ou à passer premium.
 */
export function QualificationPreview({ iuf }: { iuf: string }) {
  const [preview, setPreview] = useState<Preview>({ state: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/qualifications/${iuf}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((body: Preview) => setPreview(body))
      .catch(() => {
        if (!controller.signal.aborted) setPreview({ state: "none" });
      });
    return () => controller.abort();
  }, [iuf]);

  const href = `/nageur/${iuf}/qualifications`;
  // Squelette : la case d'invitation (cas le plus courant), invisible, donne la hauteur
  if (preview.state === "loading") {
    return (
      <Skeleton className="mx-3 rounded-md">
        <span className="invisible block">
          <Locked href={href} anonymous />
        </span>
      </Skeleton>
    );
  }
  if (preview.state === "ok")
    return <QualificationTarget q={preview.target} href={`/nageur/${iuf}/qualifications`} />;
  if (preview.state === "empty" || preview.state === "none") return <QualificationEmpty />;
  return <Locked href={href} anonymous={preview.state === "anonymous"} />;
}

/** Sans accès : une case d'exemple grisée et l'invitation à créer un compte ou à s'abonner */
function Locked({ href, anonymous }: { href: string; anonymous: boolean }) {
  return (
    <LockedCard
      href={anonymous ? `/connexion?suite=${encodeURIComponent(href)}` : href}
      sample={
        <span className="flex flex-col gap-1">
          <span className="eyebrow">objectif · championnats de France</span>
          <span className="flex items-baseline justify-between gap-3">
            <span className={ITEM_TITLE}>100 NL · 50 m</span>
            <span className="figure-s">58.40</span>
          </span>
        </span>
      }
      text={
        anonymous
          ? "L'épreuve la plus proche d'une qualification : créez un compte gratuit pour la voir."
          : "L'épreuve la plus proche d'une qualification, d'après l'historique FFN : offre premium."
      }
      action={anonymous ? "Créer un compte" : "Voir"}
    />
  );
}
