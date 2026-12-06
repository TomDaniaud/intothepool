import type { Metadata } from "next";
import { Notice, PageHeader, PageTitle } from "@/components/ui";

export const metadata: Metadata = { title: "Hors ligne", robots: { index: false } };

/** Montrée par le service worker quand une page jamais visitée est demandée sans réseau */
export default function OfflinePage() {
  return (
    <main>
      <PageHeader>
        <PageTitle sub="Pas de réseau pour l'instant.">Hors ligne</PageTitle>
      </PageHeader>
      <Notice>
        Les pages déjà ouvertes aujourd'hui restent consultables. Celle-ci le sera dès le retour du
        réseau.
      </Notice>
    </main>
  );
}
