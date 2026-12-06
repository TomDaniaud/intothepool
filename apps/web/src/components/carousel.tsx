"use client";

import { Children, type ReactNode, useCallback, useEffect, useRef, useState } from "react";

/**
 * Carrousel de cartes, une à la fois : défilement au doigt (aimanté), points de pagination,
 * passage automatique toutes les `interval` ms en boucle. L'avance s'arrête dès que la personne
 * touche, survole ou parcourt le carrousel au clavier, quand l'onglet est caché, et n'a jamais
 * lieu si l'animation est réduite.
 */
export function Carousel({
  label,
  interval = 5000,
  onInk = false,
  children,
}: {
  /** Nom du carrousel pour les lecteurs d'écran (« Actualité de mes nageurs ») */
  label: string;
  interval?: number;
  /** Sur fond encre (en-tête) : points clairs, cartes alignées sur la marge de l'en-tête */
  onInk?: boolean;
  children: ReactNode;
}) {
  const slides = Children.toArray(children);
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const go = useCallback((i: number) => {
    const el = track.current;
    if (!el) return;
    el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  }, []);

  // Carte visible, suivie au défilement (doigt, points ou avance automatique)
  const onScroll = () => {
    const el = track.current;
    if (el && el.clientWidth > 0) setIndex(Math.round(el.scrollLeft / el.clientWidth));
  };

  useEffect(() => {
    if (paused || slides.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      go((index + 1) % slides.length);
    }, interval);
    return () => window.clearInterval(timer);
  }, [paused, index, slides.length, interval, go]);

  return (
    <section
      aria-roledescription="carrousel"
      aria-label={label}
      className="flex flex-col gap-2"
      onPointerDown={() => setPaused(true)}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
    >
      <div
        ref={track}
        onScroll={onScroll}
        className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {slides.map((slide, i) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: cartes dans un ordre fixe
            key={i}
            className={`flex w-full shrink-0 snap-center ${onInk ? "px-4" : "px-3"}`}
          >
            {slide}
          </div>
        ))}
      </div>
      {slides.length > 1 ? (
        <div className="flex justify-center">
          {slides.map((_, i) => (
            <button
              // biome-ignore lint/suspicious/noArrayIndexKey: un point par carte
              key={i}
              type="button"
              aria-label={`Carte ${i + 1}`}
              aria-current={i === index ? "true" : undefined}
              onClick={() => {
                setPaused(true);
                go(i);
              }}
              // Zone de toucher de 24 px autour d'un point de 6 px
              className="flex size-6 items-center justify-center"
            >
              <span
                className={`block h-1.5 rounded-full transition-all ${
                  i === index
                    ? `w-4 ${onInk ? "bg-on-ink" : "bg-ink"}`
                    : `w-1.5 ${onInk ? "bg-on-ink/30" : "bg-line-strong"}`
                }`}
              />
            </button>
          ))}
        </div>
      ) : null}
    </section>
  );
}
