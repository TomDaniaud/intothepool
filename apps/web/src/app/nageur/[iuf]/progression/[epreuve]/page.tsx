import { eventKey, parseEventKey } from "@intothepool/studio";
import { notFound, redirect } from "next/navigation";

/** Ancienne adresse de l'analyse d'une épreuve (« 25-DOS-200 ») : le studio l'a remplacée */
export default async function EventAnalysisRedirect({
  params,
}: {
  params: Promise<{ iuf: string; epreuve: string }>;
}) {
  const { iuf, epreuve } = await params;
  const event = parseEventKey(epreuve);
  if (!/^\d+$/.test(iuf) || !event) notFound();
  redirect(`/studio/${iuf}/epreuve?e=${eventKey(event)}`);
}
