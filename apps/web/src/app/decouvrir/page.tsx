import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = {
  title: "Découvrir l'app",
  description:
    "Intothepool, le compagnon de compétition de natation : engagements, séries et résultats en direct, notifications pour vos nageurs et progression de la saison. Gratuit, sans publicité.",
  alternates: { canonical: "/decouvrir" },
};

/** Ce que l'app apporte, dans l'ordre d'une journée de compétition */
const FEATURES: { title: string; text: string }[] = [
  {
    title: "Le programme de la journée",
    text: "Toutes les épreuves où nage votre enfant, avec l'heure prévue, la série et le couloir dès qu'ils sont publiés.",
  },
  {
    title: "Les résultats en direct",
    text: "Le temps, la place et l'écart au temps d'engagement, quelques minutes après l'arrivée.",
  },
  {
    title: "Une notification au bon moment",
    text: "Le programme la veille, puis chaque résultat : plus besoin de rafraîchir la page au bord du bassin.",
  },
  {
    title: "La progression de la saison",
    text: "Les records personnels, les podiums et la courbe des temps, épreuve par épreuve.",
  },
  {
    title: "Tout le club d'un coup d'œil",
    text: "Les engagés d'une compétition, le tableau des médailles par club, les séries terminées.",
  },
];

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-b border-line px-4 py-6">
      <h2 className="display-s uppercase">{title}</h2>
      {children}
    </section>
  );
}

export default function DiscoverPage() {
  return (
    <main>
      <PageHeader>
        <p className="eyebrow text-on-ink-muted">Natation · compétitions FFN</p>
        <h1 className="display-l uppercase">Toute la compétition dans votre poche</h1>
        <p className="text-[0.9375rem] text-on-ink-secondary">
          Intothepool suit vos nageurs pendant les compétitions : programme, séries, résultats et
          progression, à partir des données publiques de la Fédération Française de Natation.
        </p>
        <div className="grid gap-2 pt-2">
          <Link
            href="/#recherche"
            className="flex min-h-12 items-center justify-center bg-on-ink px-4 font-bold text-ink"
          >
            Chercher un nageur
          </Link>
          <Link
            href="/connexion?suite=/mes-nageurs"
            className="flex min-h-12 items-center justify-center bg-ink-raised px-4 font-bold text-on-ink"
          >
            Créer un compte pour suivre mes nageurs
          </Link>
        </div>
      </PageHeader>

      <Block title="Pour qui ?">
        <p className="text-[0.9375rem] leading-relaxed text-text-secondary">
          Pour les parents qui veulent savoir quand leur enfant nage et comment s'est passée sa
          course, pour les nageurs qui suivent leur saison, et pour les entraîneurs et bénévoles qui
          ont tout un club à suivre.
        </p>
      </Block>

      <Block title="Ce que fait l'app">
        <ul className="flex flex-col gap-4">
          {FEATURES.map((f) => (
            <li key={f.title} className="flex gap-3">
              <span className="mt-2 size-2 shrink-0 bg-level-reg" aria-hidden="true" />
              <span className="flex flex-col gap-1">
                <span className="display-xs uppercase">{f.title}</span>
                <span className="text-[0.9375rem] leading-relaxed text-text-secondary">
                  {f.text}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </Block>

      <Block title="Gratuit et sans compte">
        <p className="text-[0.9375rem] leading-relaxed text-text-secondary">
          Compétitions, séries et résultats se consultent librement, sans inscription. Un compte
          gratuit sert seulement à suivre des nageurs, recevoir leurs notifications et voir leur
          progression. Pas de publicité.
        </p>
      </Block>

      <Block title="Une app, sans store">
        <p className="text-[0.9375rem] leading-relaxed text-text-secondary">
          Intothepool s'ajoute à l'écran d'accueil de votre téléphone en deux gestes, depuis le
          navigateur : rien à télécharger sur l'App Store ou Google Play. Sur iPhone, c'est aussi ce
          qui permet de recevoir les notifications.
        </p>
      </Block>

      <Block title="Respect des nageurs">
        <p className="text-[0.9375rem] leading-relaxed text-text-secondary">
          Beaucoup de nageurs sont mineurs. L'app ne publie rien qui ne soit déjà public sur les
          sites de la FFN, les fiches de nageurs ne sont pas indexées par les moteurs de recherche,
          et un parent peut demander le retrait de la fiche de son enfant.
        </p>
        <Link href="/confidentialite" className="text-sm font-semibold underline">
          Mentions légales et confidentialité
        </Link>
      </Block>

      <div className="flex flex-col gap-2 px-4 py-6">
        <Link
          href="/"
          className="flex min-h-12 items-center justify-center bg-ink px-4 font-bold text-on-ink"
        >
          Ouvrir l'app
        </Link>
        <p className="text-xs text-text-muted">
          Intothepool n'est pas affilié à la Fédération Française de Natation.
        </p>
      </div>
    </main>
  );
}
