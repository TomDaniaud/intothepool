import { getUserAccount } from "@/lib/auth/admin";
import { getCurrentUser } from "@/lib/auth/server";

/** Le compte connecté, pour les pages publiques en cache : sa fiche de nageur s'il en est un */
export async function GET() {
  const user = await getCurrentUser();
  const account = await getUserAccount(user);
  return Response.json(
    { signedIn: Boolean(user), swimmerIuf: account?.swimmerIuf ?? null },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
