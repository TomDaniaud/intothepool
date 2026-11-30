import {
  listFollowedSwimmers,
  MAX_FOLLOWS_PER_USER,
  setFollowOrder,
  todayInParis,
} from "@intothepool/core";
import { getCurrentUser } from "@/lib/auth/server";
import { getDb } from "@/lib/server";

const noStore = { "Cache-Control": "no-store" };

/** Nageurs suivis par le compte connecté, dans son ordre, avec leur prochaine compétition (lu par l'accueil) */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ swimmers: [] }, { status: 401, headers: noStore });
  const swimmers = await listFollowedSwimmers(getDb(), user.id, todayInParis());
  return Response.json({ swimmers }, { headers: noStore });
}

/** Nouvel ordre des nageurs suivis : `{ order: string[] }` (IUF, le premier en tête) */
export async function PUT(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401, headers: noStore });
  const body = (await request.json().catch(() => null)) as { order?: unknown } | null;
  const order = body?.order;
  if (
    !Array.isArray(order) ||
    order.length > MAX_FOLLOWS_PER_USER ||
    !order.every((i) => typeof i === "string" && /^\d+$/.test(i))
  )
    return Response.json({ error: "invalid" }, { status: 400, headers: noStore });
  await setFollowOrder(getDb(), user.id, order as string[]);
  return Response.json({ ok: true }, { headers: noStore });
}
