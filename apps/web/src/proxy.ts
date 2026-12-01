import { type NextRequest, NextResponse } from "next/server";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Protection des API qui modifient un compte (suivis, notifications, suppression…) :
 * une requête envoyée depuis un autre site est refusée, même si le navigateur y joignait
 * le cookie de session. Les cookies SameSite=Lax couvrent déjà le cas ; ceci en est le doublon.
 * /api/auth est exclu : Neon Auth y vérifie lui-même l'origine.
 */
export function proxy(request: NextRequest) {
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

export const config = { matcher: ["/api/((?!auth/).*)"] };
