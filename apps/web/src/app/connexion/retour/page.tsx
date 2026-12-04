import type { Metadata } from "next";
import { safeNext } from "@/lib/safe-path";
import { OAuthReturn } from "./oauth-return";

export const metadata: Metadata = { title: "Connexion", robots: { index: false, follow: false } };

/** Retour de la connexion avec Google (via Neon Auth) : ouvre la session puis repart */
export default async function OAuthReturnPage({
  searchParams,
}: {
  searchParams: Promise<{ suite?: string | string[]; nouveau?: string }>;
}) {
  const { suite, nouveau } = await searchParams;
  const next = safeNext(suite, "/");
  // Nouveau compte : on demande d'abord s'il s'agit d'un nageur, comme après une inscription
  const target = nouveau === "1" ? `/compte/profil?suite=${encodeURIComponent(next)}` : next;
  return (
    <main className="flex flex-col gap-6 px-4 pt-6">
      <OAuthReturn target={target} retry={`/connexion?suite=${encodeURIComponent(next)}`} />
    </main>
  );
}
