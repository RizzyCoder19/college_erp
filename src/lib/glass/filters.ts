/**
 * RPIHM CampusOS — Liquid Glass SVG Refraction Engine (G.3.5.8)
 *
 * Adapted from the MIT-licensed Snell's-law squircle displacement method
 * (archisvaze/liquid-glass, kube.io, AndrewPrifer/liquid-dom, rdev/liquid-glass-react)
 * preserved in docs/design-audit-g34/reference-extracted/liquid-dashboard/.
 *
 * Production hardening over the reference:
 * - Bounded LRU cache (MAX_FILTERS = 24) with reference counting & DOM cleanup
 * - Skips SVG baking on mobile/coarse pointers, hidden elements, or reduced-motion
 * - Graceful 3-tier resolution: "liquid" (Chromium SVG) -> "frosted" (CSS blur) -> "solid"
 */

export type GlassIntensity = "subtle" | "medium" | "strong";
export type GlassFallbackMode = "auto" | "frosted" | "solid";
export type GlassResolvedTier = "liquid" | "frosted" | "solid";

export interface GlassPreset {
  bezel: number;
  thick: number;
  ior: number;
  frost: number;
  gain: number;
  disp: number;
  sat: number;
  frostC: number;
}

export const GLASS_PRESETS: Record<GlassIntensity, GlassPreset> = {
  // Calibrated to docs/design-audit-g34/reference-extracted/liquid-dashboard/src/liquidGlass.js
  subtle: { bezel: 22, thick: 38, ior: 1.5, frost: 0.5, gain: 1.8, disp: 0.04, sat: 1.15, frostC: 8 },
  medium: { bezel: 34, thick: 62, ior: 1.5, frost: 0.4, gain: 2.2, disp: 0.04, sat: 1.18, frostC: 9 },
  strong: { bezel: 42, thick: 76, ior: 1.5, frost: 0.4, gain: 2.2, disp: 0.045, sat: 1.2, frostC: 10 },
};

const SVG_NS = "http://www.w3.org/2000/svg";
const MAX_FILTERS = 24;

interface CachedFilter {
  id: string;
  el: SVGFilterElement;
  refs: number;
  lastUsed: number;
}

let defsEl: SVGDefsElement | null = null;
let filterSeq = 0;
let accessSeq = 0;
const filterCache = new Map<string, CachedFilter>();

export function supportsLiquidSvgRefraction(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  try {
    // Do not run multi-pass SVG displacement on touch/small screens or reduced motion
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false;
    if (window.matchMedia?.("(hover: none) and (pointer: coarse)").matches) return false;
    if (window.matchMedia?.("(max-width: 767px)").matches) return false;

    const nav = navigator as Navigator & {
      userAgentData?: { brands?: Array<{ brand: string }> };
    };
    const brands = nav.userAgentData?.brands ?? [];
    const isChromium =
      brands.some((b) => /Chromium|Google Chrome|Microsoft Edge/.test(b.brand)) ||
      /Chrome\//.test(navigator.userAgent);

    return isChromium && typeof CSS !== "undefined" && CSS.supports("backdrop-filter", "url(#a)");
  } catch {
    return false;
  }
}

export function resolveGlassTier(
  refraction: boolean,
  fallbackMode: GlassFallbackMode
): GlassResolvedTier {
  if (fallbackMode === "solid") return "solid";
  if (fallbackMode === "frosted" || !refraction) return "frosted";
  return supportsLiquidSvgRefraction() ? "liquid" : "frosted";
}

function ensureSvgDefs(): SVGDefsElement | null {
  if (typeof document === "undefined") return null;
  if (defsEl && document.body.contains(defsEl)) return defsEl;

  const existing = document.getElementById("rpihm-glass-svg-defs");
  if (existing) existing.remove();

  const svg = document.createElementNS(SVG_NS, "svg");
  svg.id = "rpihm-glass-svg-defs";
  svg.setAttribute("width", "0");
  svg.setAttribute("height", "0");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("style", "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none");
  svg.setAttribute("color-interpolation-filters", "sRGB");

  const defs = document.createElementNS(SVG_NS, "defs");
  svg.appendChild(defs);
  document.body.appendChild(svg);
  defsEl = defs;
  return defsEl;
}

const squircle = (x: number) => Math.pow(1 - Math.pow(1 - x, 4), 0.25);

function refractionProfile(thick: number, bezel: number, ior: number, samples = 140): Float64Array {
  const eta = 1 / ior;
  const out = new Float64Array(samples);
  const maxSlope = Math.tan((85 * Math.PI) / 180);

  for (let i = 0; i < samples; i++) {
    const x = i / samples;
    const y = squircle(x);
    const dx = x < 1 ? 1e-4 : -1e-4;
    let deriv = (squircle(x + dx) - y) / dx;
    deriv = Math.min(deriv, maxSlope);
    const mag = Math.hypot(deriv, 1);
    const nx = -deriv / mag;
    const ny = -1 / mag;
    const k = 1 - eta * eta * (1 - ny * ny);
    if (k < 0) {
      out[i] = 0;
      continue;
    }
    const sq = Math.sqrt(k);
    const rx = -(eta * ny + sq) * nx;
    const ry = eta - (eta * ny + sq) * ny;
    out[i] = rx * ((y * bezel + thick) / ry);
  }
  return out;
}

function noFold(profile: Float64Array, bezel: number, k = 0.65): Float64Array {
  const du = bezel / profile.length;
  for (let i = profile.length - 2; i >= 0; i--) {
    profile[i] = Math.min(profile[i], profile[i + 1] + k * du);
  }
  return profile;
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function bakeDisplacementMap(
  w: number,
  h: number,
  r: number,
  bezel: number,
  profile: Float64Array,
  maxD: number,
  ss: number,
  clear: [number, number] | null
): string {
  const W = Math.max(2, Math.round(w * ss));
  const H = Math.max(2, Math.round(h * ss));
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const img = ctx.createImageData(W, H);
  const d = img.data;
  const S = profile.length;
  const hx = w / 2;
  const hy = h / 2;
  const R = Math.min(Math.max(r, bezel), hx, hy);

  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const o = (j * W + i) * 4;
      const px = (i + 0.5) / ss - hx;
      const py = (j + 0.5) / ss - hy;
      const qx = Math.abs(px) - (hx - R);
      const qy = Math.abs(py) - (hy - R);

      let sd: number;
      let gx: number;
      let gy: number;
      if (qx > 0 && qy > 0) {
        const l = Math.hypot(qx, qy);
        sd = l - R;
        gx = qx / l;
        gy = qy / l;
      } else if (qx > qy) {
        sd = qx - R;
        gx = 1;
        gy = 0;
      } else {
        sd = qy - R;
        gx = 0;
        gy = 1;
      }

      gx *= Math.sign(px) || 1;
      gy *= Math.sign(py) || 1;
      const inward = -sd;
      let vx = 0;
      let vy = 0;

      if (inward > -1 && inward < bezel) {
        const k = Math.min(S - 1, Math.max(0, ((inward / bezel) * S) | 0));
        const a = inward < 0 ? 1 + inward : 1;
        const disp = (profile[k] / maxD) * a;
        vx = -gx * disp;
        vy = -gy * disp;
      }

      d[o] = Math.max(0, Math.min(255, Math.floor(128 + vx * 127 + 0.5)));
      d[o + 1] = Math.max(0, Math.min(255, Math.floor(128 + vy * 127 + 0.5)));
      d[o + 2] = clear ? Math.round(255 * smoothstep(clear[0], clear[1], inward)) : 128;
      d[o + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL("image/png");
}

function evictOldestUnusedIfNeeded(): void {
  if (filterCache.size < MAX_FILTERS) return;
  let oldestKey: string | null = null;
  let oldestTs = Infinity;
  for (const [key, entry] of filterCache.entries()) {
    if (entry.refs <= 0 && entry.lastUsed < oldestTs) {
      oldestTs = entry.lastUsed;
      oldestKey = key;
    }
  }
  if (oldestKey) {
    const entry = filterCache.get(oldestKey);
    entry?.el.remove();
    filterCache.delete(oldestKey);
  }
}

export function acquireLiquidFilter(
  width: number,
  height: number,
  radius: number,
  preset: GlassPreset
): { key: string; id: string } | null {
  const defs = ensureSvgDefs();
  if (!defs) return null;

  const w = Math.max(16, Math.round(width));
  const h = Math.max(16, Math.round(height));
  const r = Math.round(Math.min(radius, w / 2, h / 2));
  const bezel = Math.max(4, Math.min(preset.bezel, Math.min(w, h) / 2 - 1));
  const clear: [number, number] | null =
    preset.frostC > 0 ? [bezel * 0.55, bezel * 1.15] : null;

  const key = [
    w,
    h,
    r,
    bezel,
    preset.thick,
    preset.ior,
    preset.frost,
    preset.gain,
    preset.disp,
    preset.sat,
    preset.frostC,
  ].join("|");

  const existing = filterCache.get(key);
  if (existing) {
    existing.refs += 1;
    existing.lastUsed = ++accessSeq;
    return { key, id: existing.id };
  }

  evictOldestUnusedIfNeeded();

  const raw = refractionProfile(preset.thick, bezel, preset.ior);
  const gained = new Float64Array(raw.length);
  for (let i = 0; i < raw.length; i++) gained[i] = raw[i] * preset.gain;
  const profile = noFold(gained, bezel, 0.65);

  let maxD = 1;
  for (let i = 0; i < profile.length; i++) {
    const a = Math.abs(profile[i]);
    if (a > maxD) maxD = a;
  }

  const ss = w * h > 120000 ? 1 : 2;
  const dataUrl = bakeDisplacementMap(w, h, r, bezel, profile, maxD, ss, clear);
  if (!dataUrl) return null;

  const id = `rpihm-lg-${filterSeq++}`;
  const scale = 2 * maxD;
  const sp = preset.disp;

  const filterEl = document.createElementNS(SVG_NS, "filter");
  filterEl.setAttribute("id", id);
  filterEl.setAttribute("x", "0");
  filterEl.setAttribute("y", "0");
  filterEl.setAttribute("width", "100%");
  filterEl.setAttribute("height", "100%");
  filterEl.setAttribute("filterUnits", "objectBoundingBox");
  filterEl.setAttribute("primitiveUnits", "userSpaceOnUse");
  filterEl.setAttribute("color-interpolation-filters", "sRGB");

  const centreMarkup =
    preset.frostC > 0
      ? `
    <feGaussianBlur in="SourceGraphic" stdDeviation="${preset.frostC}" result="fz"/>
    <feColorMatrix in="fz" type="saturate" values="${preset.sat}" result="fzs"/>
    <feColorMatrix in="map" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1 0 0" result="mask"/>
    <feComposite in="fzs" in2="mask" operator="in" result="fc"/>
    <feMerge><feMergeNode in="rim"/><feMergeNode in="fc"/></feMerge>`
      : "";

  filterEl.innerHTML = `
    <feGaussianBlur in="SourceGraphic" stdDeviation="${preset.frost}" result="src"/>
    <feImage href="${dataUrl}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/>
    <feDisplacementMap in="src" in2="map" scale="${scale * (1 - sp)}" xChannelSelector="R" yChannelSelector="G" result="dr"/>
    <feDisplacementMap in="src" in2="map" scale="${scale}" xChannelSelector="R" yChannelSelector="G" result="dg"/>
    <feDisplacementMap in="src" in2="map" scale="${scale * (1 + sp)}" xChannelSelector="R" yChannelSelector="G" result="db"/>
    <feColorMatrix in="dr" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="drc"/>
    <feColorMatrix in="dg" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="dgc"/>
    <feColorMatrix in="db" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="dbc"/>
    <feBlend in="dgc" in2="dbc" mode="screen" result="gb"/>
    <feBlend in="drc" in2="gb" mode="screen" result="rgb"/>
    <feColorMatrix in="rgb" type="saturate" values="${preset.sat}" result="rim"/>${centreMarkup}`;

  defs.appendChild(filterEl);
  filterCache.set(key, { id, el: filterEl, refs: 1, lastUsed: ++accessSeq });
  return { key, id };
}

export function releaseLiquidFilter(key: string | null): void {
  if (!key) return;
  const entry = filterCache.get(key);
  if (!entry) return;
  entry.refs = Math.max(0, entry.refs - 1);
  entry.lastUsed = ++accessSeq;
}

export function getLiquidFilterStats(): { cachedCount: number; activeRefs: number } {
  let activeRefs = 0;
  for (const entry of filterCache.values()) {
    activeRefs += entry.refs;
  }
  return { cachedCount: filterCache.size, activeRefs };
}
