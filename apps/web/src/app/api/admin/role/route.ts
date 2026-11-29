import { isAccountRole, setAccountRole } from "@intothepool/core";
import { getUserAccount } from "@/lib/auth/admin";
import { getCurrentUser } from "@/lib/auth/server";
import { getDb } from "@/lib/server";

/** Change le niveau d'un compte : réservé aux superadministrateurs, jamais sur soi-même */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  const account = await getUserAccount(user);
  if (!user || account?.role !== "superadmin")
    return Response.json({ error: "not_found" }, { status: 404 });
  const body = (await request.json().catch(() => null)) as {
    userId?: unknown;
    role?: unknown;
  } | null;
  if (typeof body?.userId !== "string" || !isAccountRole(body.role) || body.userId === user.id)
    return Response.json({ error: "invalid" }, { status: 400 });
  await setAccountRole(getDb(), body.userId, body.role);
  return Response.json({ ok: true });
}
