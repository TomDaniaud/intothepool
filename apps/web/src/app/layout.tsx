import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Intothepool",
  description: "Engagements, séries et résultats de natation FFN.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body className="min-h-dvh bg-neutral-50 text-neutral-950 antialiased">{children}</body>
    </html>
  );
}
