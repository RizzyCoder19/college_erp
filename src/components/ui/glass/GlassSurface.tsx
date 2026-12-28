"use client";

import React, { useEffect, useRef, useSyncExternalStore } from "react";
import {
  acquireLiquidFilter,
  GLASS_PRESETS,
  GlassFallbackMode,
  GlassIntensity,
  GlassResolvedTier,
  releaseLiquidFilter,
  resolveGlassTier,
} from "@/lib/glass/filters";

const emptySubscribe = () => () => {};

export interface GlassSurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  intensity?: GlassIntensity;
  refraction?: boolean;
  interactiveLight?: boolean;
  fallbackMode?: GlassFallbackMode;
  radius?: number;
  className?: string;
  children: React.ReactNode;
}

export const GlassSurface: React.FC<GlassSurfaceProps> = ({
  intensity = "medium",
  refraction = true,
  interactiveLight = false,
  fallbackMode = "auto",
  radius = 16,
  className = "",
  children,
  onPointerMove,
  onPointerLeave,
  ...rest
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLSpanElement>(null);
  const activeKeyRef = useRef<string | null>(null);
  const tier: GlassResolvedTier = useSyncExternalStore(
    emptySubscribe,
    () => resolveGlassTier(refraction, fallbackMode),
    () => (fallbackMode === "solid" ? "solid" : "frosted")
  );

  useEffect(() => {
    const root = rootRef.current;
    const backdrop = backdropRef.current;
    if (!root || !backdrop) return;

    const clearFilter = () => {
      if (activeKeyRef.current) {
        releaseLiquidFilter(activeKeyRef.current);
        activeKeyRef.current = null;
      }
      backdrop.style.backdropFilter = "";
      backdrop.style.setProperty("-webkit-backdrop-filter", "");
    };

    if (tier !== "liquid") {
      clearFilter();
      return;
    }

    const preset = GLASS_PRESETS[intensity];
    let lastDims = "";
    let debounceTimer: number | null = null;

    const bake = () => {
      const w = root.offsetWidth;
      const h = root.offsetHeight;
      if (!w || !h) return;
      const dims = `${w}x${h}`;
      if (dims === lastDims) return;
      lastDims = dims;

      const prevKey = activeKeyRef.current;
      const acquired = acquireLiquidFilter(w, h, radius, preset);
      if (prevKey && prevKey !== acquired?.key) {
        releaseLiquidFilter(prevKey);
      }
      if (acquired) {
        activeKeyRef.current = acquired.key;
        const urlVal = `url(#${acquired.id})`;
        backdrop.style.backdropFilter = urlVal;
        backdrop.style.setProperty("-webkit-backdrop-filter", urlVal);
      }
    };

    bake();

    const ro = new ResizeObserver(() => {
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(bake, 90);
    });
    ro.observe(root);

    return () => {
      ro.disconnect();
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      clearFilter();
    };
  }, [tier, intensity, radius]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (interactiveLight && e.pointerType !== "touch" && rootRef.current) {
      const rect = rootRef.current.getBoundingClientRect();
      if (rect.width && rect.height) {
        const x = ((e.clientX - rect.left) / rect.width) * 100;
        const y = ((e.clientY - rect.top) / rect.height) * 100;
        rootRef.current.style.setProperty("--gx", `${x.toFixed(1)}%`);
        rootRef.current.style.setProperty("--gy", `${y.toFixed(1)}%`);
        rootRef.current.style.setProperty("--gactive", "1");
      }
    }
    onPointerMove?.(e);
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    if (interactiveLight && e.pointerType !== "touch" && rootRef.current) {
      rootRef.current.style.setProperty("--gactive", "0");
    }
    onPointerLeave?.(e);
  };

  return (
    <div
      ref={rootRef}
      className={`rpihm-glass-surface ${className}`}
      style={{ borderRadius: `${radius}px` }}
      data-glass-tier={tier}
      data-intensity={intensity}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      {...rest}
    >
      <span ref={backdropRef} className="rpihm-glass-backdrop" aria-hidden="true" />
      <span className="rpihm-glass-rim" aria-hidden="true" />
      <span className="rpihm-glass-inner-glow" aria-hidden="true" />
      {interactiveLight && (
        <span className="rpihm-glass-interactive-light" aria-hidden="true" />
      )}
      <div className="relative z-10">{children}</div>
    </div>
  );
};
