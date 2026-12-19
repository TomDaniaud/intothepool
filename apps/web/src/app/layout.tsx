import type { Metadata, Viewport } from "next";
import { Inter, Montserrat } from "next/font/google";
import type { ReactNode } from "react";
import { Audience } from "@/components/audience";
import { InstallGuide } from "@/components/install-guide";
import Link from "@/components/link";
import { ServiceWorkerRegister } from "@/components/sw-register";
import { TopNav } from "@/components/top-nav";
import { BASE_KEYWORDS, SITE_DESCRIPTION, SITE_NAME, siteGraph } from "@/lib/seo";
import { JsonLd, SITE_URL } from "@/lib/site";
import "./globals.css";

// Inter pour le texte et les chiffres, Montserrat pour les titres seulement
const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-inter",
  display: "swap",
});
const montserrat = Montserrat({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-montserrat",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Intothepool · Résultats de natation FFN en direct",
    template: "%s · Intothepool",
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: BASE_KEYWORDS,
  category: "sports",
  creator: SITE_NAME,
  publisher: SITE_NAME,
  formatDetection: { telephone: false, address: false, email: false },
  // Aperçu par défaut des liens ; chaque page publique précise le sien (voir lib/seo.ts)
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: "fr_FR",
    title: "Intothepool · Résultats de natation FFN en direct",
    description: SITE_DESCRIPTION,
  },
  twitter: { card: "summary_large_image" },
  // Installée sur l'écran d'accueil iOS : plein écran, barre d'état sur le fond encre
  appleWebApp: { capable: true, title: "Intothepool", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { themeColor: "#0e1f33", viewportFit: "cover" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" className={`${inter.variable} ${montserrat.variable}`}>
      <body className="min-h-dvh bg-tile-soft antialiased">
        {/* Colonne mobile : sur grand écran, l'app reste centrée à la largeur d'un téléphone large */}
        <JsonLd data={siteGraph()} />
        <ServiceWorkerRegister />
        <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col bg-surface has-[[data-wide]]:max-w-none">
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
