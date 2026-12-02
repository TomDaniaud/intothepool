import { getUserAccount } from "@/lib/auth/admin";
import { getCurrentUser } from "@/lib/auth/server";

/**
 * Le compte connecté, pour les pages publiques en cache : sa fiche de nageur s'il en est un,
 * et s'il est superadministrateur (ses visites ne sont alors pas comptées dans l'audience).
 */
export async function GET() {
  const user = await getCurrentUser();
  const account = await getUserAccount(user);
  return Response.json(
    {
      signedIn: Boolean(user),
      swimmerIuf: account?.swimmerIuf ?? null,
      superadmin: account?.role === "superadmin",
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
