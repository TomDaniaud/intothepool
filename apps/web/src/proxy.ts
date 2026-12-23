import { type NextRequest, NextResponse } from "next/server";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Robots refusés avant tout rendu : robots.txt les écarte aussi (app/robots.ts), mais seulement
 * quand ils le relisent. Le 23/12/2026, leurs lectures de fiches tenaient la base éveillée jour et
 * nuit, à 5 % de la fin du quota de calcul du mois.
 */
const REFUSED_BOTS = /SERankingBacklinksBot|MJ12bot|Reflectionbot|SemrushBot/i;

/**
 * Protection des API qui modifient un compte (suivis, notifications, suppression…) :
 * une requête envoyée depuis un autre site est refusée, même si le navigateur y joignait
 * le cookie de session. Les cookies SameSite=Lax couvrent déjà le cas ; ceci en est le doublon.
 * /api/auth est exclu : Neon Auth y vérifie lui-même l'origine.
 */
export function proxy(request: NextRequest) {
  if (REFUSED_BOTS.test(request.headers.get("user-agent") ?? ""))
    return new NextResponse(null, { status: 403 });
  if (SAFE_METHODS.has(request.method)) return NextResponse.next();
  const origin = request.headers.get("origin");
  const crossSite = request.headers.get("sec-fetch-site") === "cross-site";
  let foreign = crossSite;
  if (origin) {
    try {
      foreign ||= new URL(origin).host !== request.nextUrl.host;
    } catch {
      foreign = true;
    }
  }
  if (foreign) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/api/((?!auth/).*)",
    // Les pages ne passent ici que pour ces robots (même liste que REFUSED_BOTS : Next exige un
    // texte fixe) ; robots.txt leur reste lisible
    {
      source: "/((?!robots.txt|_next/).*)",
      has: [
        {
          type: "header",
          key: "user-agent",
          value: ".*(SERankingBacklinksBot|MJ12bot|Reflectionbot|SemrushBot).*",
        },
      ],
    },
  ],
};
