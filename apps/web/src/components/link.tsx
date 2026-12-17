import NextLink from "next/link";
import type { ComponentProps } from "react";

/**
 * Lien de l'app : à utiliser à la place de `next/link`.
 *
 * Les fiches nageur (`/nageur/…`) ne sont pas préchargées. Une liste d'engagés ou de nageurs
 * d'un club en affiche des centaines, et Next.js précharge chaque lien visible. Or le pare-feu
 * Vercel limite chaque adresse IP à 60 requêtes par minute sur `/nageur/` (contre les robots
 * qui parcourent les fiches) : un visiteur qui fait défiler une liste dépasserait la limite sans
 * rien cliquer. Un `prefetch` explicite reste prioritaire.
 */
export default function Link({ prefetch, ...props }: ComponentProps<typeof NextLink>) {
  const path = typeof props.href === "string" ? props.href : (props.href.pathname ?? "");
  return (
    <NextLink prefetch={prefetch ?? (path.startsWith("/nageur/") ? false : undefined)} {...props} />
  );
}
