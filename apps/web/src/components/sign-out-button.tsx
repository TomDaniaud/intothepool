"use client";

import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";
import { forgetMe } from "@/lib/me";

export function SignOutButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      className="min-h-12 w-full bg-tile-soft px-4 font-bold text-ink"
      onClick={async () => {
        await authClient.signOut();
        forgetMe();
        router.push("/");
        router.refresh();
      }}
    >
      Se déconnecter
    </button>
  );
}
