"use client";

import { useRouter } from "next/navigation";
import { RowContent, rowClass } from "@/components/settings-list";
import { authClient } from "@/lib/auth/client";
import { forgetMe } from "@/lib/me";

export function SignOutButton({ row = false }: { row?: boolean }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className={row ? rowClass : "min-h-12 w-full bg-tile-soft px-4 font-bold text-ink"}
      onClick={async () => {
        await authClient.signOut();
        forgetMe();
        router.push("/");
        router.refresh();
      }}
    >
      {row ? <RowContent label="Se déconnecter" chevron={false} /> : "Se déconnecter"}
    </button>
  );
}
