"use client";

import Link from "next/link";
import { type ReactNode, useEffect, useState } from "react";

// Une seule lecture par page vue, partagée par tous les liens
let me: Promise<string | null> | null = null;
const ownSwimmer = () => {
  me ??= fetch("/api/me")
    .then((r) => (r.ok ? r.json() : { swimmerIuf: null }))
    .then((b: { swimmerIuf: string | null }) => b.swimmerIuf)
    .catch(() => null);
  return me;
};

/** Vrai quand ce nageur est celui du compte connecté (lu dans le navigateur) */
export function useIsOwnSwimmer(iuf: string): boolean {
  const [own, setOwn] = useState(false);
  useEffect(() => {
    let alive = true;
    ownSwimmer().then((mine) => alive && setOwn(mine === iuf));
    return () => {
      alive = false;
    };
  }, [iuf]);
  return own;
}

/** Lien « Carte à partager » : seulement pour son propre nageur */
export function ShareCardLink({ iuf, resultId }: { iuf: string; resultId: string }) {
  if (!useIsOwnSwimmer(iuf)) return null;
  return (
    <Link
      href={`/carte/${resultId}`}
      className="flex min-h-9 items-center gap-1.5 self-start text-[13px] font-bold underline decoration-2 underline-offset-4"
    >
      Carte à partager
    </Link>
  );
}

/** Case qui mène à la carte à partager quand le nageur est celui du compte, case simple sinon */
export function OwnCardTile({
  iuf,
  resultId,
  className,
  children,
}: {
  iuf: string;
  resultId: string | null;
  className: string;
  children: ReactNode;
}) {
  const own = useIsOwnSwimmer(iuf);
  return own && resultId ? (
    <Link href={`/carte/${resultId}`} className={className}>
      {children}
    </Link>
  ) : (
    <div className={className}>{children}</div>
  );
}
