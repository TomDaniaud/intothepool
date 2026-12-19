import Link from "@/components/link";
import { buttonClass, Notice, PageHeader, PageTitle } from "@/components/ui";

/** Page du studio sans accès, ou sans nageur à montrer */
export function StudioNotice({
  state,
  path = "/studio",
  message,
}: {
  state: "anonymous" | "locked" | "empty" | "error";
  path?: string;
  message?: string;
}) {
  return (
    <main>
      <PageHeader>
        <PageTitle sub="Vos épreuves, vos passages et votre place en France, en tableaux.">
          Studio
        </PageTitle>
      </PageHeader>
      {state === "anonymous" ? (
        <div className="flex flex-col gap-3 px-4 py-5 text-[0.9375rem] text-text-secondary">
          Le studio est réservé aux comptes.
          <Link className={buttonClass()} href={`/connexion?suite=${encodeURIComponent(path)}`}>
            Se connecter ou créer un compte
          </Link>
        </div>
      ) : state === "locked" ? (
        <Notice>Le studio fait partie de l'offre premium.</Notice>
      ) : state === "error" ? (
        <Notice tone="warning">{message}</Notice>
      ) : (
        <div className="flex flex-col gap-3 px-4 py-5 text-[0.9375rem] text-text-secondary">
          Choisissez d'abord un nageur à analyser : suivez-le depuis sa fiche.
          <Link className={buttonClass()} href="/#recherche">
            Chercher un nageur
          </Link>
        </div>
      )}
    </main>
  );
}
