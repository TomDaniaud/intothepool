"use client";

import { useRouter } from "next/navigation";
import { RowContent, rowClass } from "@/components/settings-list";
import { buttonClass } from "@/components/ui";
import { authClient } from "@/lib/auth/client";
import { forgetMe } from "@/lib/me";

export function SignOutButton({ row = false }: { row?: boolean }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className={row ? rowClass : `w-full ${buttonClass("secondary")}`}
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
