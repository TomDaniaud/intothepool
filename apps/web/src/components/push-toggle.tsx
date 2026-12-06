"use client";

import { useEffect, useState } from "react";
import { openInstallGuide } from "@/components/install-guide";
import { actionClass, RowContent, rowClass } from "@/components/settings-list";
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
      <div aria-hidden="true" className={rowClass}>
        <span className="flex flex-col gap-0.5">
          <SkeletonLine className="w-36 text-base" />
          <SkeletonLine className="w-52 text-xs" />
        </span>
        <Skeleton className="h-11 w-20 shrink-0 rounded-md" />
      </div>
    );

  return (
    <div className={rowClass}>
      <RowContent
        label="Recevoir les notifications"
        detail={
          state === "ios-install"
            ? "Sur iPhone, elles n'arrivent qu'une fois l'app installée sur l'écran d'accueil."
            : state === "denied"
              ? "Bloquées dans les réglages du navigateur pour ce site."
              : state === "on"
                ? "Vous les recevez ici."
                : "Activez-les pour les recevoir ici."
        }
        chevron={false}
        value={
          state === "on" || state === "off" || state === "busy" ? (
            <button
              type="button"
              aria-pressed={state === "on"}
              disabled={state === "busy"}
              onClick={state === "on" ? disable : enable}
              className={actionClass(state === "on")}
            >
              {state === "on" ? "Activées" : "Activer"}
            </button>
          ) : state === "ios-install" ? (
            <button type="button" onClick={openInstallGuide} className={actionClass()}>
              Installer
            </button>
          ) : null
        }
      />
    </div>
  );
}
