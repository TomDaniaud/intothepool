/**
 * Tolère une valeur mal saisie dans Vercel : vide, sans « https:// » (« intothepool.fr »),
 * avec une barre finale ou des espaces. Une adresse invalide ferait échouer tout le build.
 */
export function normalizeSiteUrl(configured?: string, vercelHost?: string): string {
  for (const raw of [configured, vercelHost]) {
    const value = raw?.trim();
    if (!value) continue;
    const candidate = /^https?:\/\//i.test(value) ? value : `https://${value}`;
    try {
      return new URL(candidate).origin;
    } catch {
      // valeur inutilisable : on essaie la suivante
    }
  }
  return "http://localhost:3000";
}
