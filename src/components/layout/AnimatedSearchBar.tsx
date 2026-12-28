"use client";

import React, { useRef, useEffect, useCallback } from "react";

interface AnimatedSearchBarProps {
  onOpenSearch: () => void;
  isSearchOpen?: boolean;
  triggerRef?: React.RefObject<HTMLButtonElement | null>;
}

const REST_X = 24;
const REST_Y = 50;

export const AnimatedSearchBar: React.FC<AnimatedSearchBarProps> = ({
  onOpenSearch,
  isSearchOpen = false,
  triggerRef,
}) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const stateRef = useRef({
    // Current smoothed primary light (% of element width/height)
    mx: REST_X,
    my: REST_Y,
    // Secondary trailing refraction highlight (% of element width/height)
    tx: 76,
    ty: 50,
    // Active blend factor (0 = resting, 1 = pointer inside)
    active: 0,
    // Target values
    targetX: REST_X,
    targetY: REST_Y,
    targetActive: 0,
  });

  const reducedMotion = useCallback(() => {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }, []);

  const applyVars = useCallback((el: HTMLDivElement) => {
    const s = stateRef.current;
    el.style.setProperty("--mx", `${s.mx.toFixed(2)}%`);
    el.style.setProperty("--my", `${s.my.toFixed(2)}%`);
    el.style.setProperty("--tx", `${s.tx.toFixed(2)}%`);
    el.style.setProperty("--ty", `${s.ty.toFixed(2)}%`);
    el.style.setProperty("--active", s.active.toFixed(3));
  }, []);

  const startLoop = useCallback(() => {
    if (rafRef.current !== null) return;

    const tick = () => {
      const el = wrapRef.current;
      if (!el) {
        rafRef.current = null;
        return;
      }

      const s = stateRef.current;
      // Primary light responds quickly; trailing crimson/refraction follows gently
      s.mx += (s.targetX - s.mx) * 0.22;
      s.my += (s.targetY - s.my) * 0.22;
      s.tx += (s.targetX - s.tx) * 0.095;
      s.ty += (s.targetY - s.ty) * 0.095;
      s.active += (s.targetActive - s.active) * 0.14;

      applyVars(el);

      const settled =
        Math.abs(s.targetX - s.mx) < 0.08 &&
        Math.abs(s.targetY - s.my) < 0.08 &&
        Math.abs(s.targetX - s.tx) < 0.12 &&
        Math.abs(s.targetY - s.ty) < 0.12 &&
        Math.abs(s.targetActive - s.active) < 0.005;

      if (settled) {
        s.mx = s.targetX;
        s.my = s.targetY;
        s.tx = s.targetX;
        s.ty = s.targetY;
        s.active = s.targetActive;
        applyVars(el);
        rafRef.current = null;
      } else {
        rafRef.current = window.requestAnimationFrame(tick);
      }
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }, [applyVars]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    // Do not simulate mouse light tracking on touch screens or when reduced motion is preferred
    if (e.pointerType === "touch" || reducedMotion()) return;
    const el = wrapRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const x = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(100, Math.max(0, ((e.clientY - rect.top) / rect.height) * 100));

    stateRef.current.targetX = x;
    stateRef.current.targetY = y;
    stateRef.current.targetActive = 1;
    el.setAttribute("data-pointer-active", "true");
    startLoop();
  };

  const handlePointerEnter = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch" || reducedMotion()) return;
    handlePointerMove(e);
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch") return;
    const el = wrapRef.current;
    if (el) el.setAttribute("data-pointer-active", "false");
    if (reducedMotion()) return;

    stateRef.current.targetX = REST_X;
    stateRef.current.targetY = REST_Y;
    stateRef.current.targetActive = 0;
    startLoop();
  };

  return (
    <div
      ref={wrapRef}
      className="rpihm-search-animated"
      role="search"
      data-pointer-active="false"
      data-dialog-open={isSearchOpen ? "true" : "false"}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      {/* Layer A1: Dual-pole Navy & Institutional Red ambient aura (resting desktop + mobile) */}
      <span className="rpihm-ambient-aura" aria-hidden="true" />
      {/* Layer A2: Authentic original multicolour animated layers (codes/Glowing Animated Search bar) */}
      <span className="rpihm-orig-glow" aria-hidden="true" />
      <span className="rpihm-orig-dark" aria-hidden="true" />
      <span className="rpihm-orig-white" aria-hidden="true" />
      <span className="rpihm-orig-border" aria-hidden="true" />
      {/* Layer A3: Crisp resting navy/red/indigo perimeter rim */}
      <span className="rpihm-resting-rim" aria-hidden="true" />

      {/* Layer B: Pointer-reactive specular rim (G.3.5.5 + liquid-dashboard mask) */}
      <span className="rpihm-search-pointer-rim" aria-hidden="true" />

      <button
        ref={triggerRef}
        type="button"
        onClick={onOpenSearch}
        className="rpihm-search-inner h-11 px-3.5 sm:px-4 text-left flex items-center justify-between gap-2.5 cursor-pointer border border-slate-300/90 bg-slate-50/95 hover:bg-white hover:border-[#0B1528]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1528]/25 focus-visible:border-[#0B1528] transition-all shadow-2xs"
        aria-label="Search institutional records (Ctrl+K)"
        aria-expanded={isSearchOpen}
        aria-haspopup="dialog"
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {/* Pointer-reactive radial liquid-glass lighting overlay inside button surface */}
          <span className="rpihm-search-pointer-light" aria-hidden="true" />
          {/* Inner refraction glow inspired by liquid-dashboard .lg-glow */}
          <span className="rpihm-search-glass-glow" aria-hidden="true" />

          {/* Signature Search Icon: magnifying glass silhouette with light-catching lens & glint */}
          <span className="rpihm-search-icon-wrap shrink-0" aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              className="rpihm-search-icon h-[18px] w-[18px]"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <circle
                cx="10.5"
                cy="10.5"
                r="6.25"
                className="rpihm-search-lens-ring"
                strokeWidth="1.9"
              />
              <path
                d="M15.2 15.2L20 20"
                className="rpihm-search-handle"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
              {/* Delicate lens highlight arc */}
              <path
                d="M7.6 8.6C8.1 7.5 9.1 6.8 10.3 6.7"
                className="rpihm-search-glint-arc"
                strokeWidth="1.45"
                strokeLinecap="round"
              />
              {/* Subtle crimson glint accent */}
              <circle
                cx="13.2"
                cy="7.8"
                r="1.05"
                className="rpihm-search-glint-dot"
              />
            </svg>
          </span>

          <span className="relative z-10 text-[13.5px] font-medium text-slate-600 truncate sm:hidden">
            Search CampusOS…
          </span>
          <span className="relative z-10 hidden sm:inline text-[13.5px] font-medium text-slate-600 truncate">
            Search students, faculty, programmes, notices…
          </span>
        </div>

        <kbd className="relative z-10 hidden md:inline-flex items-center gap-0.5 shrink-0 px-2 py-0.5 rounded-md text-[11.5px] font-semibold font-mono text-slate-600 bg-white border border-slate-200 shadow-2xs">
          Ctrl K
        </kbd>
      </button>
    </div>
  );
};
