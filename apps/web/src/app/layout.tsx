import type { Metadata, Viewport } from "next";
import { Barlow, Barlow_Condensed } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { TabBar } from "@/components/tab-bar";
import "./globals.css";

const barlow = Barlow({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-barlow",
  display: "swap",
});
const barlowCondensed = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-barlow-condensed",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Intothepool", template: "%s · Intothepool" },
  description:
    "Engagements, séries et résultats de natation, à partir des données publiques de la FFN.",
};

export const viewport: Viewport = { themeColor: "#0e1f33", viewportFit: "cover" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" className={`${barlow.variable} ${barlowCondensed.variable}`}>
      <body className="min-h-dvh bg-tile-soft antialiased">
        {/* Colonne mobile : sur grand écran, l'app reste centrée à la largeur d'un téléphone large */}
        <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col bg-surface pb-[96px]">
          <div className="flex-1">{children}</div>
          <footer className="px-4 pt-8 pb-4 text-xs text-text-muted">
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
        </div>
        <TabBar />
      </body>
    </html>
  );
}
