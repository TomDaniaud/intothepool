import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PageHeader, PageTitle, SectionTitle } from "@/components/ui";

export const metadata: Metadata = { title: "Mentions légales et confidentialité" };

/** Adresse de contact (retrait, droits RGPD) : configurée hors du code */
const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

function Contact() {
  return CONTACT_EMAIL ? (
    <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>
      {CONTACT_EMAIL}
    </a>
  ) : (
    <span>l'adresse de contact (bientôt publiée ici)</span>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <SectionTitle>{title}</SectionTitle>
      <div className="flex flex-col gap-2 px-4">{children}</div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <main>
      <PageHeader>
        <PageTitle>Mentions légales et confidentialité</PageTitle>
      </PageHeader>
      <div className="flex flex-col gap-4 pb-8 text-[0.9375rem] leading-relaxed text-ink">
        <Section title="Éditeur et hébergement">
          <p>
            Intothepool est un site non commercial édité par un particulier. Conformément à la loi
            pour la confiance dans l'économie numérique, son identité est connue de l'hébergeur.
            Contact : <Contact />.
          </p>
          <p>
            Hébergement du site : Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723,
            États-Unis. Base de données : Neon (Databricks), hébergée aux États-Unis (AWS, région
            us-east-1).
          </p>
          <p>Intothepool n'est pas affilié à la Fédération Française de Natation (FFN).</p>
        </Section>

        <Section title="D'où viennent les données">
          <p>
            Les engagements, séries et résultats proviennent de LiveFFN, où la FFN les publie
            librement. L'historique des performances provient d'Extranat, la base publique de la
            FFN. Intothepool les reprend tels qu'ils sont publiés, sans les modifier : nom, prénom,
            année de naissance, club, temps et classements.
          </p>
          <p>
            Beaucoup de nageurs sont mineurs. Les fiches de nageurs ne sont donc jamais indexées par
            les moteurs de recherche, et le site ne publie rien qui ne soit déjà public sur les
            sites de la FFN.
          </p>
        </Section>

        <Section title="Données des comptes">
          <p>
            Un compte n'est utile que pour les analyses et le suivi de nageurs. Il contient votre
            adresse e-mail, votre nom si vous le donnez, et la liste des nageurs que vous suivez.
            L'authentification est assurée par Neon Auth ; les mots de passe ne sont jamais stockés
            en clair.
          </p>
          <p>
            Ces données servent uniquement à faire fonctionner votre compte. Elles ne sont ni
            vendues, ni partagées, ni utilisées à des fins publicitaires. Elles sont conservées tant
            que le compte existe. Vous pouvez le supprimer à tout moment depuis la page Compte («
            Supprimer mon compte ») : tout est alors effacé immédiatement et définitivement.
          </p>
        </Section>

        <Section title="Cookies et mesure d'audience">
          <p>
            Le seul cookie déposé est celui de votre session, quand vous êtes connecté. Il n'y a ni
            publicité ni traceur publicitaire.
          </p>
          <p>
            Pour savoir quelles pages servent et si le site s'affiche vite, Intothepool utilise la
            mesure d'audience de son hébergeur (Vercel Web Analytics et Speed Insights). Elle ne
            dépose aucun cookie et n'enregistre rien sur votre appareil : les visiteurs sont comptés
            à partir d'une empreinte anonyme renouvelée chaque jour, sans conserver l'adresse IP, et
            personne n'est suivi d'un jour à l'autre ni d'un site à l'autre. Les adresses des fiches
            de nageurs sont anonymisées avant l'envoi (le numéro de licence est retiré). Ces
            statistiques ne servent qu'à améliorer le site : aucun bandeau de consentement n'est
            donc nécessaire.
          </p>
          <p>
            Pour limiter les abus, le nombre de requêtes est compté par visiteur à partir d'une
            empreinte de l'adresse IP, salée et renouvelée chaque jour. L'adresse IP elle-même n'est
            jamais enregistrée, et ces compteurs sont effacés au bout de 24 heures.
          </p>
        </Section>

        <Section title="Retrait d'un nageur">
          <p>
            Un nageur, ou son représentant légal s'il est mineur, peut demander à ne plus apparaître
            sur Intothepool. Écrivez à <Contact /> en indiquant le lien de la fiche concernée (ou le
            nom, l'année de naissance et le club). Sous 7 jours, la fiche est supprimée, le nageur
            n'est plus proposé dans la recherche, et les suivis ainsi que l'historique de
            performances qui le concernent sont effacés.
          </p>
          <p>
            Son nom peut encore apparaître dans la liste complète d'une série ou d'un classement,
            qui reproduit la liste officielle publiée pour la compétition.
          </p>
          <p>
            Ce retrait ne concerne qu'Intothepool : les données restent publiées sur les sites de la
            FFN, auprès de qui il faut s'adresser pour les faire modifier à la source.
          </p>
        </Section>

        <Section title="Vos droits">
          <p>
            Vous disposez d'un droit d'accès, de rectification, d'effacement et d'opposition sur les
            données qui vous concernent. Pour l'exercer, écrivez à <Contact />. Si la réponse ne
            vous satisfait pas, vous pouvez saisir la{" "}
            <a
              className="underline"
              href="https://www.cnil.fr/fr/plaintes"
              target="_blank"
              rel="noreferrer"
            >
              CNIL
            </a>
            .
          </p>
        </Section>
      </div>
    </main>
  );
}
