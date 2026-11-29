/**
 * Adresse publique du site, pour les liens absolus (plan du site, balisage, canoniques).
 * NEXT_PUBLIC_SITE_URL l'emporte ; sur Vercel, le domaine de production ; sinon le local.
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "http://localhost:3000")
).replace(/\/$/, "");

export const absoluteUrl = (path: string) => `${SITE_URL}${path}`;

/** Balisage schema.org dans la page ; « < » échappé pour ne jamais fermer la balise script */
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON sérialisé et échappé ci-dessous
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
