import type { Metadata } from "next";
import { Notice, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Hors ligne", robots: { index: false } };

/** Montrée par le service worker quand une page jamais visitée est demandée sans réseau */
export default function OfflinePage() {
  return (
    <main>
      <PageHeader>
        <h1 className="display-l uppercase">Hors ligne</h1>
        <p className="text-[0.9375rem] text-on-ink-secondary">Pas de réseau pour l'instant.</p>
      </PageHeader>
      <Notice>
        Les pages déjà ouvertes aujourd'hui restent consultables. Celle-ci le sera dès le retour du
        réseau.
      </Notice>
    </main>
  );
}
