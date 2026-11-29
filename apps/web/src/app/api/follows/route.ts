import { listFollowedSwimmers, todayInParis } from "@intothepool/core";
import { getCurrentUser } from "@/lib/auth/server";
import { getDb } from "@/lib/server";

const noStore = { "Cache-Control": "no-store" };

/** Nageurs suivis par le compte connecté, avec leur prochaine compétition (lu par l'accueil) */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ swimmers: [] }, { status: 401, headers: noStore });
  const swimmers = await listFollowedSwimmers(getDb(), user.id, todayInParis());
  return Response.json({ swimmers }, { headers: noStore });
}
