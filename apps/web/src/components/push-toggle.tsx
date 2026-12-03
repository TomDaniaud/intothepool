"use client";

import { useEffect, useState } from "react";
import { openInstallGuide } from "@/components/install-guide";
import { Skeleton, SkeletonLine } from "@/components/ui";

type State = "loading" | "unsupported" | "ios-install" | "denied" | "off" | "on" | "busy";

const VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function keyBytes(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/**
 * Active ou coupe les notifications sur cet appareil, pour les nageurs suivis ; le choix des
 * types se fait juste en dessous, dans le compte. Sur iPhone, il faut d'abord installer l'app.
 */
export function PushToggle() {
  const [state, setState] = useState<State>("loading");

  useEffect(() => {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    const standalone = window.matchMedia("(display-mode: standalone)").matches;
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !VAPID) {
      setState(ios && !standalone ? "ios-install" : "unsupported");
      return;
    }
    if (Notification.permission === "denied") {
      setState("denied");
      return;
    }
    // Pas encore de service worker (première visite, développement) : le bouton l'installera
    navigator.serviceWorker
      .getRegistration()
      .then((reg) => reg?.pushManager.getSubscription() ?? null)
      .then((sub) => setState(sub ? "on" : "off"))
      .catch(() => setState("off"));
  }, []);

  const enable = async () => {
    setState("busy");
    try {
      if ((await Notification.requestPermission()) !== "granted") {
        setState("denied");
        return;
      }
      const reg =
        (await navigator.serviceWorker.getRegistration()) ??
        (await navigator.serviceWorker.register("/sw.js", { scope: "/" }));
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes(VAPID),
      });
      const res = await fetch("/api/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });
      setState(res.ok ? "on" : "off");
    } catch {
      setState("off");
    }
  };

  const disable = async () => {
    setState("busy");
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = (await reg?.pushManager.getSubscription()) ?? null;
    if (sub) {
      await fetch("/api/push", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: sub.endpoint }),
      }).catch(() => {});
      await sub.unsubscribe().catch(() => {});
    }
    setState("off");
  };

  if (state === "unsupported") return null;
  // Lecture de l'abonnement de l'appareil : la ligne garde sa place
  if (state === "loading")
    return (
      <section aria-hidden="true" className="flex flex-col gap-2 border-b border-line px-4 py-4">
        <div className="flex items-center justify-between gap-3">
          <span className="flex flex-col gap-0.5">
            <SkeletonLine className="display-xs w-40" />
            <SkeletonLine className="w-52 text-[0.8125rem]" />
          </span>
          <Skeleton className="h-11 w-20 shrink-0" />
        </div>
      </section>
    );

  return (
    <section className="flex flex-col gap-2 border-b border-line px-4 py-4">
      <div className="flex items-center justify-between gap-3">
        <span className="flex flex-col gap-0.5">
          <span className="display-xs uppercase">Sur cet appareil</span>
          <span className="text-[0.8125rem] text-text-muted">
            {state === "ios-install"
              ? "Sur iPhone, elles n'arrivent qu'une fois l'app installée sur l'écran d'accueil."
              : state === "denied"
                ? "Bloquées dans les réglages du navigateur pour ce site."
                : state === "on"
                  ? "Vous les recevez ici."
                  : "Activez-les pour les recevoir ici."}
          </span>
        </span>
        {state === "on" || state === "off" || state === "busy" ? (
          <button
            type="button"
            aria-pressed={state === "on"}
            disabled={state === "busy"}
            onClick={state === "on" ? disable : enable}
            className={`min-h-11 shrink-0 px-4 text-sm font-extrabold disabled:opacity-50 ${
              state === "on" ? "bg-ink text-on-ink" : "bg-tile-soft text-ink"
            }`}
          >
            {state === "on" ? "Activées" : "Activer"}
          </button>
        ) : state === "ios-install" ? (
          <button
            type="button"
            onClick={openInstallGuide}
            className="min-h-11 shrink-0 bg-ink px-4 text-sm font-extrabold text-on-ink"
          >
            Installer
          </button>
        ) : null}
      </div>
    </section>
  );
}
