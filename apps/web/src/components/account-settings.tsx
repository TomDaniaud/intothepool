"use client";

import type { AccountRole, SyncAlerts } from "@intothepool/core";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Segmented } from "@/components/toggle";

/** Alertes de synchro (administrateurs) : aucune, en cas d'erreur, à chaque passage */
export function SyncAlertsSetting({ initial }: { initial: SyncAlerts }) {
  const [value, setValue] = useState(initial);
  const [busy, setBusy] = useState(false);
  const change = async (next: SyncAlerts) => {
    const previous = value;
    setValue(next);
    setBusy(true);
    const res = await fetch("/api/account", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ syncAlerts: next }),
    }).catch(() => null);
    if (!res?.ok) setValue(previous);
    setBusy(false);
  };
  return (
    <section className="flex flex-col gap-2 border-b border-line px-4 py-4">
      <span className="flex flex-col gap-0.5">
        <span className="text-base font-medium">Alertes de synchro</span>
        <span className="text-xs text-text-muted">
          Une notification après chaque indexation, ou seulement quand elle échoue.
        </span>
      </span>
      <Segmented
        label="Alertes de synchro"
        value={value}
        onChange={change}
        disabled={busy}
        options={[
          { value: "off", label: "Aucune" },
          { value: "errors", label: "Erreurs" },
          { value: "all", label: "Chaque passage" },
        ]}
      />
    </section>
  );
}

const ROLE_LABEL: Record<AccountRole, string> = {
  classic: "Classic",
  premium: "Premium",
  admin: "Admin",
  superadmin: "Super",
};

/** Niveau d'un compte, modifiable par un superadministrateur */
export function RoleSetting({ userId, initial }: { userId: string; initial: AccountRole }) {
  const router = useRouter();
  const [value, setValue] = useState(initial);
  const [busy, setBusy] = useState(false);
  const change = async (next: AccountRole) => {
    const previous = value;
    setValue(next);
    setBusy(true);
    const res = await fetch("/api/admin/role", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, role: next }),
    }).catch(() => null);
    if (!res?.ok) setValue(previous);
    setBusy(false);
    router.refresh();
  };
  return (
    <Segmented
      label="Niveau du compte"
      value={value}
      onChange={change}
      disabled={busy}
      options={(Object.keys(ROLE_LABEL) as AccountRole[]).map((r) => ({
        value: r,
        label: ROLE_LABEL[r],
      }))}
    />
  );
}
