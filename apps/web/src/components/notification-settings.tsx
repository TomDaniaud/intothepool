"use client";

import {
  NOTIFICATION_INFO,
  NOTIFICATION_TYPES,
  type NotificationType,
} from "@intothepool/core/notifications";
import { useState } from "react";

const MOMENTS = [
  { key: "avant", label: "Avant la compétition" },
  { key: "pendant", label: "Pendant" },
  { key: "après", label: "Après" },
] as const;

/** Interrupteur carré du Design System : encre quand il est actif */
export function Switch({
  on,
  label,
  disabled,
  onChange,
}: {
  on: boolean;
  label: string;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative h-8 w-14 shrink-0 transition-colors disabled:opacity-60 ${
        on ? "bg-ink" : "bg-tile-strong"
      }`}
    >
      <span
        aria-hidden="true"
        className={`absolute top-1 size-6 bg-surface transition-[left] ${on ? "left-7" : "left-1"}`}
      />
    </button>
  );
}

/**
 * Réglages des notifications, type par type. Pour les nageurs suivis, les valeurs de départ
 * suivent le profil du compte (nageur : tout ; visiteur : programme, veille, résultats) tant
 * qu'on ne les a pas changées ; pour sa propre fiche, tout est activé au départ.
 */
export function NotificationSettings({
  initial,
  scope = "followed",
}: {
  initial: Record<NotificationType, boolean>;
  /** Nageurs suivis, ou sa propre fiche (compte nageur) */
  scope?: "followed" | "self";
}) {
  const [values, setValues] = useState(initial);
  const [busy, setBusy] = useState<NotificationType | null>(null);

  async function change(type: NotificationType, enabled: boolean) {
    setValues((v) => ({ ...v, [type]: enabled }));
    setBusy(type);
    const res = await fetch("/api/account", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notification: { type, enabled, scope } }),
    }).catch(() => null);
    if (!res?.ok) setValues((v) => ({ ...v, [type]: !enabled }));
    setBusy(null);
  }

  return (
    <section className="flex flex-col border-b border-line">
      {MOMENTS.map((m) => (
        <div key={m.key} className="flex flex-col">
          <div className="bg-tile-soft px-4 pt-2.5 pb-2">
            <span className="label-band">{m.label}</span>
          </div>
          {NOTIFICATION_TYPES.filter((t) => NOTIFICATION_INFO[t].moment === m.key).map((t) => (
            <div
              key={t}
              className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 last:border-b-0"
            >
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="text-[0.9375rem] font-bold">{NOTIFICATION_INFO[t].label}</span>
                <span className="text-[0.8125rem] text-text-muted">
                  {NOTIFICATION_INFO[t].description}
                </span>
              </span>
              <Switch
                on={values[t]}
                label={NOTIFICATION_INFO[t].label}
                disabled={busy === t}
                onChange={(next) => change(t, next)}
              />
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}
