import { cardImage, loadCard } from "@/lib/result-card";

/** Image de la carte de résultat (PNG 1080 × 1920, format story) */
export async function GET(_: Request, { params }: { params: Promise<{ resultId: string }> }) {
  const card = await loadCard((await params).resultId);
  if (!card) return new Response("Not found", { status: 404 });
  return cardImage(card);
}
