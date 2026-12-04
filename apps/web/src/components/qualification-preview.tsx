"use client";

import type { EventQualification } from "@intothepool/core/qualifications";
import Link from "next/link";
import { useEffect, useState } from "react";
import { QualificationEmpty, QualificationTarget } from "@/components/qualification-summary";
import { Skeleton } from "@/components/ui";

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
          <LockedCard href={href} anonymous />
        </span>
      </Skeleton>
    );
  }
  if (preview.state === "ok")
    return (
      <QualificationTarget
        q={preview.target}
        since={preview.since}
        href={`/nageur/${iuf}/qualifications`}
      />
    );
  if (preview.state === "empty" || preview.state === "none") return <QualificationEmpty />;
  return <LockedCard href={href} anonymous={preview.state === "anonymous"} />;
}

/** Sans accès : une case d'exemple grisée et l'invitation à créer un compte ou à s'abonner */
function LockedCard({ href, anonymous }: { href: string; anonymous: boolean }) {
  return (
    <Link
      href={anonymous ? `/connexion?suite=${encodeURIComponent(href)}` : href}
      className="mx-3 flex flex-col gap-2 rounded-md bg-tile px-3.5 pt-3 pb-4"
    >
      <span className="flex flex-col gap-1 text-text-disabled" aria-hidden="true">
        <span className="eyebrow">objectif · championnats de France</span>
        <span className="flex items-baseline justify-between gap-3">
          <span className="display-xs uppercase">100 NL · 50 m</span>
          <span className="figure-s">58.40</span>
        </span>
      </span>
      <span className="flex items-center justify-between gap-3">
        <span className="text-[0.875rem] text-text-secondary">
          {anonymous
            ? "L'épreuve la plus proche d'une qualification : créez un compte gratuit pour la voir."
            : "L'épreuve la plus proche d'une qualification, d'après l'historique FFN : offre premium."}
        </span>
        <span className="shrink-0 rounded bg-ink px-3 py-2 text-sm font-extrabold text-on-ink">
          {anonymous ? "Créer un compte" : "Voir"}
        </span>
      </span>
    </Link>
  );
}
