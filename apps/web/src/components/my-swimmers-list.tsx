"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import Link from "@/components/link";
import { saveMuted } from "@/components/mute-list";
import { Chevron } from "@/components/ui";
import { displayName, formatShortRange, titleCase } from "@/lib/format";

export interface MySwimmer {
  iuf: string;
  lastName: string;
  firstName: string;
  birthYear: number | null;
  clubName: string | null;
  muted: boolean;
  nextCompetition: {
    id: string;
    name: string;
    location: string | null;
    startDate: string;
    endDate: string | null;
  } | null;
}

/** Combien de nageurs l'accueil montre, en tête de liste */
export const HOME_SWIMMERS = 3;

/**
 * Liste de Mes nageurs, dans l'ordre choisi. Le bouton ⋯ de chaque ligne ouvre les actions
 * rapides : couper ou réactiver ses notifications, le déplacer dans la liste.
 */
export function MySwimmersList({ initial, today }: { initial: MySwimmer[]; today: string }) {
  const router = useRouter();
  const [swimmers, setSwimmers] = useState(initial);
  const [menu, setMenu] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const current = swimmers.find((s) => s.iuf === menu) ?? null;
  const index = current ? swimmers.indexOf(current) : -1;

  const move = async (to: number) => {
    if (!current || to === index) return;
    const previous = swimmers;
    const next = swimmers.filter((s) => s.iuf !== current.iuf);
    next.splice(to, 0, current);
    setSwimmers(next);
    setError(null);
    const res = await fetch("/api/follows", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order: next.map((s) => s.iuf) }),
    }).catch(() => null);
    if (!res?.ok) {
      setSwimmers(previous);
      setError("L'ordre n'a pas pu être enregistré. Réessayez.");
      return;
    }
    // Les pages déjà en cache (retour arrière, accueil) reprennent le nouvel ordre
    router.refresh();
  };

  const toggleMute = async () => {
    if (!current) return;
    const muted = !current.muted;
    const set = (m: boolean) =>
      setSwimmers((list) => list.map((s) => (s.iuf === current.iuf ? { ...s, muted: m } : s)));
    set(muted);
    setError(null);
    if (!(await saveMuted(current.iuf, muted))) {
      set(!muted);
      setError("Le réglage n'a pas pu être enregistré. Réessayez.");
      return;
    }
    router.refresh();
  };

  return (
    <>
      {error ? (
        <p
          role="alert"
          className="mx-3 mt-3 rounded-md bg-level-int-tint px-3.5 py-3 text-[0.9375rem] text-ink"
        >
          {error}
        </p>
      ) : null}
      <ul className="flex flex-col gap-1.5 px-3 pt-3">
        {swimmers.map((s) => {
          const next = s.nextCompetition;
          const live = next ? next.startDate <= today : false;
          const name = displayName(s.lastName, s.firstName);
          return (
            <li key={s.iuf} className="overflow-hidden rounded-md bg-surface-sunken">
              <div className="flex items-stretch">
                <Link
                  href={`/nageur/${s.iuf}`}
                  className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-3.5"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex items-center gap-1.5">
                      <span className="display-xs truncate font-semibold">{name}</span>
                      {s.muted ? <BellOff /> : null}
                    </span>
                    <span className="truncate text-[0.8125rem] text-text-muted">
                      {[s.birthYear, s.clubName ? titleCase(s.clubName) : null]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                    {!live && (
                      <span className="truncate text-[0.8125rem] text-text-secondary">
                        {next
                          ? `Prochaine : ${next.location ? titleCase(next.location) : next.name}`
                          : "Aucune compétition à venir référencée"}
                      </span>
                    )}
                  </span>
                  {next && !live && (
                    <span className="shrink-0 text-right text-[0.8125rem] font-semibold">
                      {formatShortRange(next.startDate, next.endDate)}
                    </span>
                  )}
                </Link>
                <button
                  type="button"
                  aria-label={`Actions pour ${name}`}
                  aria-haspopup="dialog"
                  onClick={() => setMenu(s.iuf)}
                  className="grid w-12 shrink-0 place-items-center text-text-secondary"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="5" cy="12" r="1.9" fill="currentColor" />
                    <circle cx="12" cy="12" r="1.9" fill="currentColor" />
                    <circle cx="19" cy="12" r="1.9" fill="currentColor" />
                  </svg>
                </button>
              </div>
              {live && next && (
                <Link
                  href={`/nageur/${s.iuf}/${next.id}`}
                  // En compétition : pied violet, comme sur l'accueil
                  className="flex items-center gap-2 bg-[#6a4ce2] py-1 pr-3 pl-3.5 text-on-ink"
                >
                  <span
                    className="live-dot size-1.5 [--live-dot-color:var(--color-on-ink)]"
                    role="img"
                    aria-label="En compétition"
                  />
                  <span className="min-w-0 flex-1 truncate text-[0.8125rem] font-bold">
                    {next.location ? titleCase(next.location) : next.name}
                  </span>
                  <span className="shrink-0 text-xs font-semibold">
                    {formatShortRange(next.startDate, next.endDate)}
                  </span>
                  <Chevron className="text-on-ink" />
                </Link>
              )}
            </li>
          );
        })}
      </ul>

      <ActionMenu
        open={current !== null}
        onClose={() => setMenu(null)}
        title={current ? displayName(current.lastName, current.firstName) : ""}
        subtitle={
          index >= 0
            ? index < HOME_SWIMMERS
              ? `${index + 1}e sur ${swimmers.length} · affiché sur l'accueil`
              : `${index + 1}e sur ${swimmers.length}`
            : ""
        }
        actions={
          current
            ? [
                {
                  label: current.muted ? "Réactiver ses notifications" : "Couper ses notifications",
                  hint: current.muted
                    ? "Vous recevrez de nouveau ses notifications."
                    : "Il reste dans Mes nageurs, sans notifications.",
                  onSelect: toggleMute,
                },
                { label: "Mettre en tête", disabled: index === 0, onSelect: () => move(0) },
                { label: "Monter", disabled: index <= 0, onSelect: () => move(index - 1) },
                {
                  label: "Descendre",
                  disabled: index >= swimmers.length - 1,
                  onSelect: () => move(index + 1),
                },
                {
                  label: "Mettre en bas",
                  disabled: index >= swimmers.length - 1,
                  onSelect: () => move(swimmers.length - 1),
                },
              ]
            : []
        }
      />
    </>
  );
}

interface Action {
  label: string;
  hint?: string;
  disabled?: boolean;
  /** Laisse le menu ouvert : on peut monter un nageur de plusieurs rangs d'affilée */
  onSelect: () => void;
}

/** Menu d'actions qui monte du bas de l'écran ; Échap, la croix ou le fond le ferment */
function ActionMenu({
  open,
  onClose,
  title,
  subtitle,
  actions,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle: string;
  actions: Action[];
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
      className="m-0 mx-auto mt-auto w-full max-w-xl overflow-hidden rounded-t-xl bg-surface p-0 text-ink backdrop:bg-ink/60 open:animate-[itp-sheet_220ms_ease-out]"
    >
      <div className="flex items-center justify-between gap-3 bg-ink px-4 py-3 text-on-ink">
        <span className="flex min-w-0 flex-col gap-0.5">
          <span id={titleId} className="display-s truncate">
            {title}
          </span>
          <span className="text-[0.8125rem] text-on-ink-secondary">{subtitle}</span>
        </span>
        <button
          type="button"
          aria-label="Fermer"
          className="grid size-10 shrink-0 place-items-center rounded-md bg-ink-raised"
          onClick={onClose}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      <div className="flex flex-col gap-0.5 bg-line pb-[env(safe-area-inset-bottom)]">
        {actions.map((a) => (
          <button
            key={a.label}
            type="button"
            disabled={a.disabled}
            onClick={a.onSelect}
            className="flex min-h-12 flex-col justify-center gap-0.5 bg-surface px-4 py-3 text-left disabled:text-text-muted"
          >
            <span className="text-[0.9375rem] font-semibold">{a.label}</span>
            {a.hint ? <span className="text-[0.8125rem] text-text-muted">{a.hint}</span> : null}
          </button>
        ))}
      </div>
    </dialog>
  );
}

/** Cloche barrée : notifications coupées pour ce nageur */
function BellOff() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-label="Notifications coupées"
      className="shrink-0 text-text-muted"
    >
      <path d="M6 16V11a6 6 0 0 1 9.5-4.9M18 11v5l1.5 2H6.5" />
      <path d="M10 20a2 2 0 0 0 4 0" />
      <path d="M3 3l18 18" />
    </svg>
  );
}
