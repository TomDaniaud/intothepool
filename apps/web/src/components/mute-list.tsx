"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Switch } from "@/components/notification-settings";

export interface MuteItem {
  iuf: string;
  name: string;
  detail: string;
  muted: boolean;
}

/** Coupe ou réactive les notifications d'un nageur suivi ; il reste dans Mes nageurs */
export async function saveMuted(iuf: string, muted: boolean): Promise<boolean> {
  const res = await fetch(`/api/follows/${iuf}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ muted }),
  }).catch(() => null);
  return Boolean(res?.ok);
}

/** Nageurs suivis, un interrupteur chacun : actif = ses notifications arrivent */
export function MuteList({ items }: { items: MuteItem[] }) {
  const [muted, setMuted] = useState(() => new Set(items.filter((i) => i.muted).map((i) => i.iuf)));
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState(false);

  const change = async (iuf: string, mute: boolean) => {
    const apply = (m: boolean) =>
      setMuted((s) => {
        const next = new Set(s);
        if (m) next.add(iuf);
        else next.delete(iuf);
        return next;
      });
    apply(mute);
    setBusy(iuf);
    setError(false);
    if (!(await saveMuted(iuf, mute))) {
      apply(!mute);
      setError(true);
    } else router.refresh();
    setBusy(null);
  };

  return (
    <>
      {error ? (
        <p role="alert" className="bg-level-int-tint px-4 py-3 text-[0.9375rem] text-ink">
          Le réglage n'a pas pu être enregistré. Réessayez.
        </p>
      ) : null}
      <ul className="flex flex-col">
        {items.map((i) => (
          <li
            key={i.iuf}
            className="flex items-center justify-between gap-3 border-b border-line px-4 py-3"
          >
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="display-xs truncate uppercase">{i.name}</span>
              <span className="truncate text-[0.8125rem] text-text-muted">
                {muted.has(i.iuf) ? "Notifications coupées" : i.detail}
              </span>
            </span>
            <Switch
              on={!muted.has(i.iuf)}
              label={`Notifications de ${i.name}`}
              disabled={busy === i.iuf}
              onChange={(on) => change(i.iuf, !on)}
            />
          </li>
        ))}
      </ul>
    </>
  );
}
