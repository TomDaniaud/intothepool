"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth/client";
import { forgetMe } from "@/lib/me";

/**
 * Neon Auth renvoie ici avec un jeton à usage unique (`neon_auth_session_verifier`) : la lecture
 * de la session l'échange contre le cookie de session, puis on part vers la page demandée.
 */
export function OAuthReturn({ target, retry }: { target: string; retry: string }) {
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    authClient
      .getSession()
      .then(({ data }) => {
        if (!alive) return;
        if (!data) return setFailed(true);
        forgetMe();
        router.replace(target);
        router.refresh();
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [router, target]);

  if (failed)
    return (
      <div className="flex flex-col gap-4">
        <h1 className="display-l uppercase">Connexion interrompue</h1>
        <p role="alert" className="text-[0.9375rem] text-text-secondary">
          La connexion avec Google n'a pas abouti. Le lien a peut-être expiré.
        </p>
        <Link
          href={retry}
          className="flex min-h-12 items-center justify-center bg-ink px-4 font-bold text-on-ink"
        >
          Réessayer
        </Link>
      </div>
    );
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <h1 className="display-l uppercase">Connexion…</h1>
      <p role="status" className="text-[0.9375rem] text-text-secondary">
        Ouverture de votre session, un instant.
      </p>
    </div>
  );
}
