import type { Metadata } from "next";
import { PageHeader, StatusBadge } from "@/components/ui";
import { CHANGELOG } from "@/lib/changelog";
import { keywords } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Nouveautés",
  description:
    "Toutes les mises à jour d'Intothepool, le compagnon de compétition de natation : ce qui change, de la plus récente à la plus ancienne.",
  alternates: { canonical: "/nouveautes" },
  keywords: keywords("nouveautés Intothepool", "mises à jour"),
};

const longDate = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export default function ChangelogPage() {
  return (
    <main>
      <PageHeader>
        <h1 className="display-l uppercase">Nouveautés</h1>
        <p className="text-[0.9375rem] text-on-ink-secondary">
          Tout ce qui change dans Intothepool, de la plus récente mise à jour à la plus ancienne.
        </p>
      </PageHeader>
      <ol className="flex flex-col">
        {CHANGELOG.map((entry, i) => (
          <li key={`${entry.date}-${entry.title}`} className="border-b border-line">
            <article className="flex flex-col gap-2.5 px-4 py-5">
              <div className="flex items-center gap-2">
                <time
                  dateTime={entry.date}
                  className="text-xs font-bold uppercase tracking-wider text-text-muted"
                >
                  {longDate.format(new Date(`${entry.date}T00:00:00Z`))}
                </time>
                {i === 0 && <StatusBadge tone="soon">Dernière</StatusBadge>}
              </div>
              <h2 className="display-s uppercase">{entry.title}</h2>
              <ul className="flex flex-col gap-2 text-[0.9375rem] leading-relaxed text-text-secondary">
                {entry.changes.map((change) => (
                  <li key={change} className="flex gap-2.5">
                    <span className="mt-[9px] size-1.5 shrink-0 bg-ink" aria-hidden="true" />
                    <span>{change}</span>
                  </li>
                ))}
              </ul>
            </article>
          </li>
        ))}
      </ol>
    </main>
  );
}
