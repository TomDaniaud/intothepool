import { cardPreview, loadCard } from "@/lib/result-card";

/** Aperçu de la carte quand son lien est partagé (PNG 1200 × 630, paysage) */
export async function GET(_: Request, { params }: { params: Promise<{ resultId: string }> }) {
  const card = await loadCard((await params).resultId);
  if (!card) return new Response("Not found", { status: 404 });
  return cardPreview(card);
}
