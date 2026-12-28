"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Triggers a smooth, reliable grow/draw animation when a chart or visual enters
 * the viewport on initial load or scroll. Respects prefers-reduced-motion.
 */
export function useInViewGrow<T extends HTMLElement = HTMLDivElement>(
  threshold = 0.04
): { ref: React.RefObject<T | null>; active: boolean } {
  const ref = useRef<T | null>(null);
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      const id = window.requestAnimationFrame(() => setActive(true));
      return () => window.cancelAnimationFrame(id);
    }

    const node = ref.current;
    if (!node) return;

    let fired = false;
    let raf1 = 0;
    let raf2 = 0;
    let fallbackTimer = 0;

    const triggerGrow = () => {
      if (fired) return;
      fired = true;
      // Double rAF guarantees initial 0-state paints before smoothly transitioning
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => setActive(true));
      });
    };

    // Immediately trigger if already intersecting the viewport on initial load
    const rect = node.getBoundingClientRect();
    const vh = window.innerHeight || document.documentElement.clientHeight || 900;
    if (rect.top < vh + 40 && rect.bottom > -40) {
      triggerGrow();
      return () => {
        window.cancelAnimationFrame(raf1);
        window.cancelAnimationFrame(raf2);
      };
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          triggerGrow();
          observer.unobserve(node);
        }
      },
      {
        threshold,
        rootMargin: "0px 0px 40px 0px",
      }
    );

    observer.observe(node);

    // Safety fallback so a visual can never get stuck invisible
    fallbackTimer = window.setTimeout(() => {
      if (!fired) triggerGrow();
    }, 1800);

    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      window.clearTimeout(fallbackTimer);
    };
  }, [threshold]);

  return { ref, active };
}
