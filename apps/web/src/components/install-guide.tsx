"use client";

import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { INSTALL_PLATFORMS, type InstallPlatform, installPlatform } from "@/lib/install-platform";

const OPEN_EVENT = "itp:install-guide";
const STORAGE_KEY = "itp-install-guide";
const SNOOZE_DAYS = 7;
const DEV = process.env.NODE_ENV !== "production";

/** Ouvre le tutoriel déplié, même s'il a été masqué (lignes Installer du compte) */
export function openInstallGuide() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

// Le stockage peut être bloqué (navigation privée) : la page marche sans, le bandeau revient
function dismissed(): boolean {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === "never" || (value !== null && Date.now() < Number(value));
  } catch {
    return false;
  }
}

function remember(value: string) {
  try {
    localStorage.setItem(STORAGE_KEY, value);
  } catch {}
}

/** L'app tourne-t-elle installée (écran d'accueil) plutôt que dans le navigateur ? */
export function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/**
 * Tutoriel d'installation sur l'écran d'accueil : un bandeau en bas de l'écran, sur téléphone et
 * dans le navigateur seulement, qui ne bloque pas la page. Il apparaît après une première
 * interaction ou à la deuxième page vue. Deux gestes seulement : toucher le bandeau (étapes, ou
 * installation native sur Android) ou la croix, qui le masque quelques jours. En développement,
 * `?tuto=ios`, `ios-other`, `android` ou
 * `android-natif` l'affiche tout de suite pour l'appareil voulu.
 */
export function InstallGuide() {
  const pathname = usePathname();
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const eligible = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const views = useRef(0);

  const [platform, setPlatform] = useState<InstallPlatform>("other");
  const [visible, setVisible] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [focusPanel, setFocusPanel] = useState(false);
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [copied, setCopied] = useState(false);

  const show = (delay: number) => {
    if (!eligible.current || timer.current) return;
    timer.current = setTimeout(() => setVisible(true), delay);
  };

  // Appareil, état d'installation, invite native d'Android, ouverture depuis le compte
  // biome-ignore lint/correctness/useExhaustiveDependencies: une seule fois, au montage
  useEffect(() => {
    const forced = DEV ? new URLSearchParams(location.search).get("tuto") : null;
    const fake = forced === "android-natif";
    const override = fake
      ? "android"
      : INSTALL_PLATFORMS.find((p) => p === (forced === "ios" ? "ios-safari" : forced));
    const detected = override ?? installPlatform(navigator.userAgent, navigator.maxTouchPoints);
    setPlatform(detected);
    if (fake) {
      setInstallEvent({
        prompt: async () => {},
        userChoice: Promise.resolve({ outcome: "dismissed" }),
      } as unknown as InstallPromptEvent);
    }
    eligible.current = override ? true : detected !== "other" && !isStandalone() && !dismissed();
    if (override) show(300);

    const onPrompt = (e: Event) => {
      e.preventDefault(); // Le bandeau prend la place de la mini-barre de Chrome
      setInstallEvent(e as InstallPromptEvent);
    };
    const onInstalled = () => {
      remember("never");
      setVisible(false);
    };
    const onOpen = () => {
      returnFocus.current = document.activeElement as HTMLElement | null;
      setExpanded(true);
      setVisible(true);
      setFocusPanel(true);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener(OPEN_EVENT, onOpen);
      clearTimeout(timer.current);
      timer.current = undefined;
    };
  }, []);

  // Pas à la toute première seconde : après une première interaction…
  // biome-ignore lint/correctness/useExhaustiveDependencies: une seule fois, au montage
  useEffect(() => {
    const onInteract = () => show(2500);
    const opts = { once: true, passive: true } as const;
    window.addEventListener("pointerdown", onInteract, opts);
    window.addEventListener("keydown", onInteract, opts);
    window.addEventListener("scroll", onInteract, opts);
    return () => {
      window.removeEventListener("pointerdown", onInteract);
      window.removeEventListener("keydown", onInteract);
      window.removeEventListener("scroll", onInteract);
    };
  }, []);

  // … ou à la deuxième page vue
  // biome-ignore lint/correctness/useExhaustiveDependencies: compte les pages, pas show
  useEffect(() => {
    if (!pathname) return;
    views.current += 1;
    if (views.current >= 2) show(1200);
  }, [pathname]);

  useEffect(() => {
    if (visible && focusPanel) {
      panel.current?.focus();
      setFocusPanel(false);
    }
  }, [visible, focusPanel]);

  const close = (memo: string | null) => {
    if (memo) remember(memo);
    eligible.current = false;
    setVisible(false);
    setExpanded(false);
    if (panel.current?.contains(document.activeElement)) returnFocus.current?.focus();
    returnFocus.current = null;
  };
  const later = () => close(String(Date.now() + SNOOZE_DAYS * 86_400_000));
  const never = () => close("never");

  // Échap ferme le bandeau quand le focus y est, ou nulle part ailleurs
  // biome-ignore lint/correctness/useExhaustiveDependencies: close ne dépend que de refs
  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector("dialog[open]")) return;
      const active = document.activeElement;
      if (panel.current?.contains(active) || !active || active === document.body) {
        close(String(Date.now() + SNOOZE_DAYS * 86_400_000));
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [visible]);

  if (!visible) return null;

  const install = async () => {
    if (!installEvent) return;
    await installEvent.prompt().catch(() => {});
    const { outcome } = await installEvent.userChoice.catch(() => ({ outcome: "dismissed" }));
    setInstallEvent(null);
    if (outcome === "accepted") never();
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      setCopied(true);
    } catch {}
  };

  const ios = platform === "ios-safari" || platform === "ios-other";
  const native = platform === "android" && installEvent !== null;

  return (
    <div
      ref={panel}
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      tabIndex={-1}
      className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-xl bg-ink pb-[env(safe-area-inset-bottom)] text-on-ink shadow-[0_-12px_32px_rgba(14,31,51,0.35)] outline-none motion-safe:animate-[itp-sheet_220ms_ease-out]"
    >
      <div className="flex items-start gap-3 px-4 pt-3 pb-3">
        {/* Deux gestes seulement : toucher le bandeau (étapes ou installation), ou la croix */}
        <button
          type="button"
          onClick={() => {
            if (native) {
              install();
              return;
            }
            setExpanded((e) => !e);
            setFocusPanel(true);
          }}
          aria-expanded={native ? undefined : expanded}
          className="flex min-w-0 flex-1 items-start gap-3 text-left"
        >
          <HomeIcon className="mt-0.5 size-9 shrink-0 bg-ink-raised p-1.5" />
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span id={titleId} className="display-xs uppercase">
              Installer l'app
            </span>
            <span className="text-[0.8125rem] leading-snug text-on-ink-secondary">
              {ios
                ? "Sur iPhone et iPad, les notifications des nageurs suivis n'arrivent qu'une fois Intothepool sur l'écran d'accueil."
                : "Sur l'écran d'accueil : ouverture en un geste, plein écran et notifications des nageurs suivis."}
            </span>
            <span className="flex items-center gap-1 text-[0.8125rem] font-bold text-on-ink">
              {native
                ? "Touchez pour installer"
                : expanded
                  ? "Masquer les étapes"
                  : "Touchez pour voir comment"}
              {!native && (
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className={expanded ? "rotate-180" : ""}
                >
                  <path d="M6 9l6 6 6-6" />
                </svg>
              )}
            </span>
          </span>
        </button>
        <button
          type="button"
          aria-label="Fermer"
          className="grid size-11 shrink-0 place-items-center bg-ink-raised"
          onClick={later}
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

      {expanded && !native ? (
        <ol className="flex flex-col gap-px border-t border-ink">
          {platform === "ios-other" ? (
            <>
              <Step n={1}>
                Ouvrez cette page dans <strong>Safari</strong> : l'installation ne se fait que
                depuis Safari.{" "}
                <button
                  type="button"
                  onClick={copyLink}
                  className="font-bold text-on-ink underline underline-offset-2"
                >
                  {copied ? "Lien copié" : "Copier le lien"}
                </button>
              </Step>
              <Step n={2}>
                Touchez Partager <ShareIcon />, puis « Sur l'écran d'accueil » <AddIcon />.
              </Step>
            </>
          ) : ios ? (
            <>
              <Step n={1}>
                Touchez <strong>Partager</strong> <ShareIcon /> dans la barre de Safari (ou dans le
                menu ⋯).
              </Step>
              <Step n={2}>
                Faites défiler et choisissez <strong>« Sur l'écran d'accueil »</strong> <AddIcon />.
              </Step>
              <Step n={3}>
                Touchez <strong>Ajouter</strong>, puis ouvrez Intothepool depuis l'écran d'accueil.
              </Step>
            </>
          ) : (
            <>
              <Step n={1}>
                Ouvrez le menu <MenuIcon /> du navigateur, en haut à droite.
              </Step>
              <Step n={2}>
                Choisissez <strong>« Ajouter à l'écran d'accueil »</strong> ou « Installer
                l'application ».
              </Step>
              <Step n={3}>
                Confirmez avec <strong>Installer</strong>.
              </Step>
            </>
          )}
        </ol>
      ) : null}
    </div>
  );
}

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="grid grid-cols-[44px_1fr] gap-px">
      <span className="display-xs grid place-items-center bg-ink-raised-2">{n}</span>
      <span className="bg-ink-raised px-3 py-2.5 text-sm leading-snug">{children}</span>
    </li>
  );
}

const glyph = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  className: "inline-block -translate-y-px align-middle",
} as const;

/** Bouton Partager de Safari : un carré ouvert d'où sort une flèche vers le haut */
function ShareIcon() {
  return (
    <svg {...glyph} role="img" aria-label="(icône carré avec une flèche vers le haut)">
      <path d="M12 3v12M8 7l4-4 4 4" />
      <path d="M8.5 10H6.5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-2" />
    </svg>
  );
}

/** « Sur l'écran d'accueil » : un carré arrondi marqué d'un plus */
function AddIcon() {
  return (
    <svg {...glyph} aria-hidden="true">
      <rect x="4" y="4" width="16" height="16" rx="3.5" />
      <path d="M12 8.5v7M8.5 12h7" />
    </svg>
  );
}

/** Menu de Chrome Android : trois points verticaux */
function MenuIcon() {
  return (
    <svg {...glyph} role="img" aria-label="⋮">
      <circle cx="12" cy="5" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="12" cy="19" r="1.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Téléphone dont l'écran porte un plus : l'app sur l'écran d'accueil */
function HomeIcon({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="6" y="2.5" width="12" height="19" rx="2.5" />
      <path d="M12 9v6M9 12h6" />
    </svg>
  );
}
