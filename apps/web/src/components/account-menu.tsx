"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";

/** Lu dans le navigateur : l'en-tête reste statique et les pages publiques restent en cache */
export function AccountMenu() {
  const router = useRouter();
  const { data, isPending } = authClient.useSession();
  if (isPending) return <span className="text-xs text-neutral-400">…</span>;
  if (!data?.user) {
    return (
      <Link href="/connexion" className="text-sm text-sky-700 hover:underline">
        Connexion
      </Link>
    );
  }
  return (
    <span className="flex items-center gap-3 text-sm">
      <Link href="/mes-nageurs" className="text-sky-700 hover:underline">
        Mes nageurs
      </Link>
      <span className="hidden text-neutral-600 sm:inline">{data.user.email}</span>
      <button
        type="button"
        className="text-sky-700 hover:underline"
        onClick={async () => {
          await authClient.signOut();
          router.refresh();
        }}
      >
        Déconnexion
      </button>
    </span>
  );
}
