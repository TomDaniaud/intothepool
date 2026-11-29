import { appIcon } from "@/lib/app-icon";

const SIZES: Record<string, { size: number; safe: boolean }> = {
  "192": { size: 192, safe: false },
  "512": { size: 512, safe: false },
  "maskable-512": { size: 512, safe: true },
};

export const dynamic = "force-static";
export function generateStaticParams() {
  return Object.keys(SIZES).map((size) => ({ size }));
}

/** Icônes du manifeste (écran d'accueil Android, écran de démarrage) */
export async function GET(_: Request, { params }: { params: Promise<{ size: string }> }) {
  const icon = SIZES[(await params).size];
  if (!icon) return new Response("Not found", { status: 404 });
  return appIcon(icon.size, icon.safe);
}
