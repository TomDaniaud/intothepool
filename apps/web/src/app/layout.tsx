import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { AccountMenu } from "@/components/account-menu";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Intothepool", template: "%s · Intothepool" },
  description:
    "Engagements, séries et résultats de natation, à partir des données publiques de la FFN.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body className="min-h-dvh bg-neutral-50 text-neutral-950 antialiased">
        <header className="border-b border-neutral-200 bg-white">
          <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
            <Link href="/" className="font-semibold tracking-tight">
              Intothepool
            </Link>
            <AccountMenu />
          </div>
        </header>
        <div className="mx-auto max-w-3xl px-4 py-8">{children}</div>
        <footer className="mx-auto max-w-3xl px-4 pb-10 text-xs text-neutral-500">
          Données issues de{" "}
          <a
            className="underline"
            href="https://www.liveffn.com/cgi-bin/liste_live.php"
            target="_blank"
            rel="noreferrer"
          >
            LiveFFN
          </a>
          . Intothepool n'est pas affilié à la Fédération Française de Natation.{" "}
          <Link className="underline" href="/confidentialite">
            Mentions légales et confidentialité
          </Link>
          .
        </footer>
      </body>
    </html>
  );
}
