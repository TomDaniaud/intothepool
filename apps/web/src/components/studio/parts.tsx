"use client";

/** Petites briques communes aux pages du studio */
import type { Pool } from "@intothepool/studio";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useSyncExternalStore } from "react";
import { Sheet } from "@/components/sheet";
import { formatTime, strokeShort } from "@/lib/format";

/** « 100 NL » et son bassin en petit */
export function EventName({
  event,
  pool = true,
}: {
  event: { distance: number; stroke: string; pool: Pool };
  pool?: boolean;
}) {
  return (
    <>
      {event.distance} {strokeShort(event.stroke)}
      {pool ? <span className="ml-1.5 text-xs text-text-muted">{event.pool} m</span> : null}
    </>
  );
}

export const eventText = (e: { distance: number; stroke: string; pool: Pool }) =>
  `${e.distance} ${strokeShort(e.stroke)} · ${e.pool} m`;

/** Écart signé : « −0.35 », « +1:02.10 » */
export const signedTime = (cs: number) =>
  `${cs > 0 ? "+" : cs < 0 ? "−" : "±"}${formatTime(Math.abs(cs))}`;
export const signedPercent = (value: number) =>
  `${value > 0.04 ? "+" : value < -0.04 ? "−" : ""}${Math.abs(value).toLocaleString("fr-FR", { maximumFractionDigits: 1, minimumFractionDigits: 1 })} %`;

/** Écart de temps en couleur : plus rapide en vert, plus lent en rouge */
export function Delta({ cs, children }: { cs: number | null; children?: ReactNode }) {
  if (cs === null) return <span className="text-text-disabled">—</span>;
  return (
    <span
      className={cs < 0 ? "text-better-text" : cs > 0 ? "text-worse-text" : "text-text-secondary"}
    >
      {children ?? signedTime(cs)}
    </span>
  );
}

/** Choix court en boutons joints (barre d'outils) ; pour plus de cinq options, `Select` */
export function Choice<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset
      className="flex min-w-0 max-w-full overflow-x-auto rounded-md [scrollbar-width:none] bg-tile-soft p-0.5"
      aria-label={label}
    >
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`min-h-8 rounded-[5px] whitespace-nowrap px-2.5 text-[0.8125rem] font-semibold max-sm:min-h-9 ${
            o.value === value
              ? "bg-surface text-ink shadow-[0_1px_2px_rgb(14_31_51/0.18)]"
              : "text-text-secondary hover:text-ink"
          }`}
        >
          {o.label}
        </button>
      ))}
    </fieldset>
  );
}

export function Select({
  label,
  value,
  options,
  onChange,
  shrink = false,
}: {
  label: string;
  value: string;
  options: ReadonlyArray<{ value: string; label: string; group?: string }>;
  onChange: (value: string) => void;
  /** Longs libellés : sur téléphone, prend la place qui reste sur la ligne */
  shrink?: boolean;
}) {
  const groups = [...new Set(options.map((o) => o.group ?? ""))];
  const items = (group: string) =>
    options
      .filter((o) => (o.group ?? "") === group)
      .map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ));
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`h-9 max-w-full rounded-md border-r-8 border-transparent bg-tile-soft pl-2.5 text-[0.8125rem] font-semibold text-ink max-sm:text-base ${shrink ? "max-sm:w-0 max-sm:min-w-28 max-sm:flex-1" : ""}`}
    >
      {groups.map((g) =>
        g ? (
          <optgroup key={g} label={g}>
            {items(g)}
          </optgroup>
        ) : (
          items(g)
        ),
      )}
    </select>
  );
}

/** Titre d'une page du studio : la question à laquelle elle répond */
export function ViewTitle({
  title,
  children,
  aside,
}: {
  title: ReactNode;
  children?: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 px-4 pt-5 pb-3">
      <div className="min-w-0">
        <h1 className="display-s uppercase">{title}</h1>
        {children ? (
          <p className="mt-1 max-w-[70ch] text-sm text-text-secondary">{children}</p>
        ) : null}
      </div>
      {aside}
    </div>
  );
}

/** Titre d'un bloc dans une page ou un panneau */
export function BlockTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-4 pt-5 pb-1.5">
      <h2 className="text-[0.9375rem] font-bold">{children}</h2>
      {aside ? <span className="text-xs text-text-muted">{aside}</span> : null}
    </div>
  );
}

/** Suite de chiffres clés : libellé dessous, sans cases colorées */
export function Figures({
  items,
}: {
  items: Array<{ label: string; value: ReactNode; detail?: ReactNode }>;
}) {
  return (
    <dl className="flex flex-wrap gap-px border-y border-line bg-line">
      {items.map((i) => (
        <div
          key={i.label}
          className="flex grow basis-[9.5rem] flex-col-reverse justify-end bg-surface px-4 py-3"
        >
          <dt className="text-xs text-text-muted">{i.label}</dt>
          <dd className="flex flex-wrap items-baseline gap-x-1.5">
            <span className="figure-s whitespace-nowrap">{i.value}</span>
            {i.detail ? (
              <span className="text-xs font-semibold text-text-secondary">{i.detail}</span>
            ) : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export const Hint = ({ children }: { children: ReactNode }) => (
  <p className="px-4 py-3 text-xs leading-relaxed text-text-muted">{children}</p>
);

/** Saisie d'un temps (« 58.42 », « 2:05.31 ») */
export const TimeField = ({
  value,
  onChange,
  placeholder,
  label,
}: {
  value: string;
  onChange: (text: string) => void;
  placeholder: string;
  label: string;
}) => (
  <input
    value={value}
    onChange={(e) => onChange(e.target.value)}
    inputMode="decimal"
    placeholder={placeholder}
    aria-label={label}
    className="h-11 w-32 rounded-md bg-surface-sunken px-3 text-lg font-semibold tabular-nums placeholder:font-normal placeholder:text-text-muted"
  />
);

/** Réglages d'une page gardés dans l'adresse : partageables, et rendus au retour en arrière */
export function useUrlState() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const href = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v === null || v === "") next.delete(k);
      else next.set(k, v);
    }
    const query = next.toString();
    return query ? `${pathname}?${query}` : pathname;
  };
  return {
    get: (name: string) => params.get(name),
    set: (changes: Record<string, string | null>) =>
      router.replace(href(changes), { scroll: false }),
  };
}

export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (listener) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", listener);
      return () => media.removeEventListener("change", listener);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/**
 * Tableau et détail de la ligne choisie : panneau à droite sur grand écran, fenêtre plein écran
 * ailleurs. Échap ferme le panneau.
 */
export function WithPanel({
  open,
  title,
  subtitle,
  onClose,
  panel,
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  panel: ReactNode;
  children: ReactNode;
}) {
  const wide = useMedia("(min-width: 80rem)");
  useEffect(() => {
    if (!open || !wide) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, wide, onClose]);
  return (
    <div className="flex min-w-0 items-start">
      <div className="min-w-0 flex-1">{children}</div>
      {wide ? (
        open ? (
          <aside
            aria-label={title}
            className="sticky top-14 max-h-[calc(100dvh-56px)] w-[26rem] shrink-0 overflow-y-auto border-l border-line"
          >
            <div className="flex items-start justify-between gap-3 px-4 pt-5">
              <div>
                <h2 className="text-lg font-bold">{title}</h2>
                {subtitle ? <p className="text-sm text-text-secondary">{subtitle}</p> : null}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer le détail"
                className="-mt-1 grid size-9 place-items-center rounded-md text-xl hover:bg-tile-soft"
              >
                ×
              </button>
            </div>
            {panel}
          </aside>
        ) : null
      ) : (
        <Sheet open={open} onClose={onClose} title={title} {...(subtitle ? { subtitle } : {})}>
          {panel}
        </Sheet>
      )}
    </div>
  );
}
