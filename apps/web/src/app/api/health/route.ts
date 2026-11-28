import { canAccess } from "@intothepool/core";

export function GET() {
  // Vérifie que l'app résout bien le paquet core du workspace
  return Response.json(
    { status: "ok", publicAccess: canAccess("public", { isPremium: false }) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
