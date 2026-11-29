import { deletePushSubscription, savePushSubscription } from "@intothepool/core";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/server";
import { getDb } from "@/lib/server";

const Subscription = z.object({
  endpoint: z.string().url().max(1000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

/** Abonne cet appareil aux notifications du compte connecté */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  const parsed = Subscription.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400 });
  await savePushSubscription(getDb(), user.id, parsed.data);
  return Response.json({ ok: true });
}

/** Désabonne cet appareil */
export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  const parsed = z
    .object({ endpoint: z.string() })
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400 });
  await deletePushSubscription(getDb(), user.id, parsed.data.endpoint);
  return Response.json({ ok: true });
}
