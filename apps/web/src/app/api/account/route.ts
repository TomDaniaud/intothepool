import { isSyncAlerts, setSyncAlerts } from "@intothepool/core";
import { getUserAccount, isAdminAccount } from "@/lib/auth/admin";
import { getCurrentUser } from "@/lib/auth/server";
import { getDb } from "@/lib/server";

/** Réglages du compte connecté : alertes de synchro (administrateurs) */
export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  const account = await getUserAccount(user);
  if (!user || !account) return Response.json({ error: "unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { syncAlerts?: unknown } | null;
  if (body?.syncAlerts !== undefined) {
    if (!isAdminAccount(account) || !isSyncAlerts(body.syncAlerts))
      return Response.json({ error: "invalid" }, { status: 400 });
    await setSyncAlerts(getDb(), user.id, body.syncAlerts);
  }
  return Response.json({ ok: true });
}
