"use client";

import type { ReactNode } from "react";
import Link from "@/components/link";
import { useMe } from "@/lib/me";

/** Vrai quand ce nageur est celui du compte connecté (lu dans le navigateur) */
export function useIsOwnSwimmer(iuf: string): boolean {
  return useMe()?.swimmerIuf === iuf;
}

/** Lien « Carte à partager » : seulement pour son propre nageur */
export function ShareCardLink({ iuf, resultId }: { iuf: string; resultId: string }) {
  if (!useIsOwnSwimmer(iuf)) return null;
  return (
    <Link
      href={`/carte/${resultId}`}
      className="flex min-h-9 items-center gap-1.5 self-start text-[0.8125rem] font-bold underline decoration-2 underline-offset-4"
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
