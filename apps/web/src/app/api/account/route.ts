import {
  deleteAccount,
  getSwimmer,
  isAccountProfile,
  isNotificationScope,
  isNotificationType,
  isSyncAlerts,
  setAccountProfile,
  setNotificationChoice,
  setSyncAlerts,
} from "@intothepool/core";
import { cookies } from "next/headers";
import { getUserAccount, isAdminAccount } from "@/lib/auth/admin";
import { getCurrentUser } from "@/lib/auth/server";
import { getDb } from "@/lib/server";

/**
 * Réglages du compte connecté :
 * - `profile` (+ `swimmerIuf`) : nageur lié à sa fiche, ou visiteur ;
 * - `notification` : active ou coupe un type de notification, pour les nageurs suivis
 *   (`scope` absent ou « followed ») ou pour sa propre fiche (« self ») ;
 * - `syncAlerts` : alertes de synchro (administrateurs).
 */
export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  const account = await getUserAccount(user);
  if (!user || !account) return Response.json({ error: "unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as {
    syncAlerts?: unknown;
    profile?: unknown;
    swimmerIuf?: unknown;
    notification?: { type?: unknown; enabled?: unknown; scope?: unknown };
  } | null;
  const db = getDb();

  if (body?.syncAlerts !== undefined) {
    if (!isAdminAccount(account) || !isSyncAlerts(body.syncAlerts))
      return Response.json({ error: "invalid" }, { status: 400 });
    await setSyncAlerts(db, user.id, body.syncAlerts);
  }

  if (body?.profile !== undefined) {
    if (!isAccountProfile(body.profile))
      return Response.json({ error: "invalid" }, { status: 400 });
    let iuf: string | null = null;
    if (body.profile === "swimmer") {
      // Seule une fiche existante (et non retirée) peut être liée
      if (typeof body.swimmerIuf !== "string" || !/^\d+$/.test(body.swimmerIuf))
        return Response.json({ error: "invalid" }, { status: 400 });
      if (!(await getSwimmer(db, body.swimmerIuf)))
        return Response.json({ error: "not_found" }, { status: 404 });
      iuf = body.swimmerIuf;
    }
    await setAccountProfile(db, user.id, body.profile, iuf);
  }

  if (body?.notification !== undefined) {
    const { type, enabled, scope = "followed" } = body.notification;
    if (!isNotificationType(type) || typeof enabled !== "boolean" || !isNotificationScope(scope))
      return Response.json({ error: "invalid" }, { status: 400 });
    await setNotificationChoice(db, user.id, type, enabled, scope);
  }

  return Response.json({ ok: true });
}

/**
 * Suppression du compte connecté, en libre-service (droit à l'effacement).
 * Le corps doit confirmer `{ confirm: "SUPPRIMER" }`. Les cookies de session sont effacés ensuite :
 * l'identité n'existe plus, la session ne doit plus être lue depuis le cache du cookie.
 */
export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  const account = await getUserAccount(user);
  if (!user || !account) return Response.json({ error: "unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { confirm?: unknown } | null;
  if (body?.confirm !== "SUPPRIMER") return Response.json({ error: "invalid" }, { status: 400 });
  // Le dernier recours de l'administration ne part pas par erreur : il faut d'abord céder le rôle
  if (account.role === "superadmin") return Response.json({ error: "superadmin" }, { status: 409 });

  await deleteAccount(getDb(), user.id);

  const jar = await cookies();
  for (const { name } of jar.getAll())
    if (name.startsWith("__Secure-neon-auth") || name.startsWith("neon-auth")) jar.delete(name);
  return Response.json({ ok: true });
}
