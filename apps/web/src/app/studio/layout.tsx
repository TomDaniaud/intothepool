import type { Metadata } from "next";
import type { ReactNode } from "react";

// Pages personnelles, avec des noms de nageurs souvent mineurs : jamais indexées
export const metadata: Metadata = {
  title: "Studio",
  description: "Analyse des courses, des classements et des passages d'un nageur.",
  robots: { index: false, follow: false },
};

export default function StudioLayout({ children }: { children: ReactNode }) {
  return children;
}
