"use client";

import {
  NOTIFICATION_INFO,
  NOTIFICATION_TYPES,
  type NotificationType,
} from "@intothepool/core/notifications";
import { useState } from "react";
import { RowContent, rowClass, SettingsSubtitle, Switch } from "@/components/settings-list";

const MOMENTS = [
  { key: "avant", label: "Avant la compétition" },
  { key: "pendant", label: "Pendant" },
  { key: "après", label: "Après" },
] as const;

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
    <>
      {MOMENTS.map((m) => (
        <div key={m.key} className="flex flex-col">
          <SettingsSubtitle>{m.label}</SettingsSubtitle>
          {NOTIFICATION_TYPES.filter((t) => NOTIFICATION_INFO[t].moment === m.key).map((t) => (
            <div key={t} className={rowClass}>
              <RowContent
                label={NOTIFICATION_INFO[t].label}
                detail={NOTIFICATION_INFO[t].description}
                chevron={false}
                value={
                  <Switch
                    on={values[t]}
                    label={NOTIFICATION_INFO[t].label}
                    disabled={busy === t}
                    onChange={(next) => change(t, next)}
                  />
                }
              />
            </div>
          ))}
        </div>
      ))}
    </>
  );
}
