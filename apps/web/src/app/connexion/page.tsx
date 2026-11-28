import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Connexion", robots: { index: false, follow: false } };

/** Seules les redirections internes sont acceptées après connexion */
function safeNext(value: string | string[] | undefined): string {
  const next = Array.isArray(value) ? value[0] : value;
  return next?.startsWith("/") && !next.startsWith("//") ? next : "/";
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ suite?: string | string[] }>;
}) {
  const { suite } = await searchParams;
  return (
    <main className="mx-auto flex max-w-sm flex-col gap-6">
      <AuthForm next={safeNext(suite)} />
      <p className="text-xs text-neutral-500">
        Le compte donne accès aux analyses. La consultation des engagements et résultats reste
        libre, sans compte.
      </p>
    </main>
  );
}
