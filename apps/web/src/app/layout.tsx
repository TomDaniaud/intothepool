import type { Metadata, Viewport } from "next";
import { Barlow, Barlow_Condensed } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { Audience } from "@/components/audience";
import { InstallGuide } from "@/components/install-guide";
import { ServiceWorkerRegister } from "@/components/sw-register";
import { TopNav } from "@/components/top-nav";
import { SITE_URL } from "@/lib/site";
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
  metadataBase: new URL(SITE_URL),
  title: { default: "Intothepool", template: "%s · Intothepool" },
  description:
    "Engagements, séries et résultats de natation, à partir des données publiques de la FFN.",
  // Installée sur l'écran d'accueil iOS : plein écran, barre d'état sur le fond encre
  appleWebApp: { capable: true, title: "Intothepool", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { themeColor: "#0e1f33", viewportFit: "cover" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" className={`${barlow.variable} ${barlowCondensed.variable}`}>
      <body className="min-h-dvh bg-tile-soft antialiased">
        {/* Colonne mobile : sur grand écran, l'app reste centrée à la largeur d'un téléphone large */}
        <ServiceWorkerRegister />
        <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col bg-surface">
          <TopNav />
          {/* Le pied de page commence au plus haut à 90 % de l'écran (barre de navigation comprise) */}
          <div className="min-h-[calc(90dvh-56px)] flex-1">{children}</div>
          <footer className="flex flex-col gap-5 bg-ink px-4 pt-6 pb-[max(24px,env(safe-area-inset-bottom))] text-on-ink-secondary">
            <Link
              href="/"
              className="font-display text-lg font-extrabold uppercase tracking-wider text-on-ink"
            >
              Intothepool
            </Link>
            <nav
              aria-label="Pied de page"
              className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm font-semibold"
            >
              <Link href="/#recherche" className="text-on-ink">
                Rechercher
              </Link>
              <Link href="/mes-nageurs" className="text-on-ink">
                Mes nageurs
              </Link>
              <Link href="/compte" className="text-on-ink">
                Compte
              </Link>
              <Link href="/qualifications" className="text-on-ink">
                Qualifications
              </Link>
              <Link href="/nouveautes" className="text-on-ink">
                Nouveautés
              </Link>
              <Link href="/decouvrir" className="text-on-ink">
                Découvrir l'app
              </Link>
              <Link href="/confidentialite" className="text-on-ink">
                Mentions légales
              </Link>
            </nav>
            <p className="text-xs leading-relaxed">
              Engagements, séries et résultats issus de{" "}
              <a
                className="underline"
                href="https://www.liveffn.com/cgi-bin/liste_live.php"
                target="_blank"
                rel="noreferrer"
              >
                LiveFFN
              </a>{" "}
              ; historiques issus d'Extranat. Intothepool n'est pas affilié à la Fédération
              Française de Natation.
            </p>
          </footer>
        </div>
        <InstallGuide />
        <Audience />
      </body>
    </html>
  );
}
