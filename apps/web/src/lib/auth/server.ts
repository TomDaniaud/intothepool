import "server-only";
import { ANONYMOUS, type Viewer } from "@intothepool/core";
import { createNeonAuth } from "@neon/auth/next/server";

type NeonAuth = ReturnType<typeof createNeonAuth>;
let auth: NeonAuth | undefined;

/** Instance créée à la première utilisation : le build ne doit pas exiger les secrets */
export function getAuth(): NeonAuth {
  const baseUrl = process.env.NEON_AUTH_BASE_URL;
  const secret = process.env.NEON_AUTH_COOKIE_SECRET;
  if (!baseUrl || !secret)
    throw new Error("NEON_AUTH_BASE_URL ou NEON_AUTH_COOKIE_SECRET manquant");
  auth ??= createNeonAuth({ baseUrl, cookies: { secret } });
  return auth;
}

/**
 * Premium actif par défaut pour tout compte (décision produit du lancement).
 * Le jour où l'accès devient payant, seule cette fonction change.
 */
const PREMIUM_BY_DEFAULT = true;

export interface CurrentUser {
  id: string;
  email: string;
  name: string | null;
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  try {
    const { data } = await getAuth().getSession();
    const user = data?.user;
    return user ? { id: user.id, email: user.email, name: user.name ?? null } : null;
  } catch (error) {
    console.error("Session indisponible", error);
    return null;
  }
}

export async function getViewer(): Promise<{ user: CurrentUser | null; viewer: Viewer }> {
  const user = await getCurrentUser();
  if (!user) return { user: null, viewer: ANONYMOUS };
  return { user, viewer: { userId: user.id, isPremium: PREMIUM_BY_DEFAULT } };
}
