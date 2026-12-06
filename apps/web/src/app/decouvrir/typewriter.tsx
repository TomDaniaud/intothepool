"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Texte tapé lettre à lettre quand il entre à l'écran, curseur clignotant pendant la frappe.
 * La place du texte complet est réservée (rien ne bouge) et les lecteurs d'écran le lisent
 * d'un bloc ; sans animation si l'utilisateur la refuse.
 */
export function Typewriter({ text, speed = 45 }: { text: string; speed?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [count, setCount] = useState(0);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setCount(text.length);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setStarted(true);
          observer.disconnect();
        }
      },
      { threshold: 1 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [text]);

  useEffect(() => {
    if (!started || count >= text.length) return;
    const id = window.setTimeout(() => setCount((c) => c + 1), speed);
    return () => window.clearTimeout(id);
  }, [started, count, text, speed]);

  const typing = started && count < text.length;
  return (
    <span ref={ref} className="relative inline-grid">
      <span className="sr-only">{text}</span>
      {/* Réserve la place du texte complet */}
      <span aria-hidden="true" className="invisible col-start-1 row-start-1">
        {text}
      </span>
      <span aria-hidden="true" className="col-start-1 row-start-1 whitespace-pre">
        {text.slice(0, count)}
        <span
          className={`ml-px inline-block h-[1.05em] w-[2px] translate-y-[0.15em] bg-current ${typing || !started ? "animate-pulse" : "opacity-0 transition-opacity duration-700"}`}
        />
      </span>
    </span>
  );
}
