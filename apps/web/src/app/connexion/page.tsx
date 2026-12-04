import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
// Seules les redirections internes sont acceptées après connexion
import { safeNext } from "@/lib/safe-path";

export const metadata: Metadata = { title: "Connexion", robots: { index: false, follow: false } };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ suite?: string | string[]; erreur?: string }>;
}) {
  const { suite, erreur } = await searchParams;
  return (
    <main className="flex flex-col gap-6 px-4 pt-6">
      <AuthForm next={safeNext(suite, "/")} googleError={erreur === "google"} />
      <p className="text-xs text-text-muted">
        Le compte donne accès aux analyses. La consultation des engagements et résultats reste
        libre, sans compte.
      </p>
    </main>
  );
}
