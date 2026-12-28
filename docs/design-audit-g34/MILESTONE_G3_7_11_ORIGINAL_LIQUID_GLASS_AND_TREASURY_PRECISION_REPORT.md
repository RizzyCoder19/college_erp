# Milestone G.3.7.11 — Original Liquid Glass Restoration, Greeting Image Reveal & Treasury Precision Chart Report

**Date:** 2026-12-22  
**Repository:** `G:\rpihm-campusos`  
**Branch / HEAD:** `main` @ `52719a471e58fb7945824fbb3d9688e2d727708d`  
**Route:** `/` (light institutional workspace)  
**Runtime Database:** `prisma/dev.db` (`http://localhost:3000`)  
**Status:** Implementation COMPLETE | TypeScript & ESLint PASS (0 errors, 0 warnings) | Screenshot QA NOT RUN (Chrome remote debugging unavailable)

---

## 1. Original Reference Files Inspected

Inspected directly inside `docs/design-audit-g34/reference-extracted/liquid-dashboard/`:

- `README.md` — documents the Snell's-law squircle displacement pipeline, blue-channel frost mask (`frostC`), 3-pass chromatic aberration (`disp`), and Chromium-only `backdrop-filter: url(#id)` fallback.
- `src/liquidGlass.js` — exact optical presets (`panel: { bezel: 44, thick: 80, ior: 1.5, frost: 0.4, gain: 2.2, disp: 0.04, sat: 1.15, frostC: 10 }`, `card: { bezel: 36, thick: 66, gain: 2.2, disp: 0.04, frostC: 9 }`).
- `src/GlassCard.jsx` — 3-layer separation (`.it` wrapper never fades, `.gl` glass layer, `.ct` content) and specular rim/glow structure.
- `src/dashboard.css` — `.lg-rim` mask-composite edge and `.lg-glow` inner refraction highlights + CSS blur fallback when `backdrop-filter: url()` is unsupported.

### Key Root Cause Found
`src/lib/glass/filters.ts` already implemented the exact Snell's-law squircle displacement + 3-pass RGB chromatic aberration + blue-channel frost mask + bounded `MAX_FILTERS = 24` ref-counted LRU cache. However:
1. G.3.7.10 passed `refraction={false}` to `<GlassSurface>` on the executive greeting box.
2. `TreasuryIntelligenceChart.tsx` used plain CSS `.rpihm-glass-panel` instead of `<GlassSurface refraction={true}>`.
3. `GLASS_PRESETS` values were toned down compared to the authentic `liquidGlass.js` presets.

---

## 2. Files Changed

- `src/lib/glass/filters.ts` — calibrated `GLASS_PRESETS` (`subtle`, `medium`, `strong`) closer to the authentic `liquidGlass.js` optical presets (`bezel: 42, thick: 76, gain: 2.2, disp: 0.045, frostC: 10` for `strong`; `bezel: 34, thick: 62, gain: 2.2, disp: 0.04, frostC: 9` for `medium`). Preserved bounded `MAX_FILTERS = 24` LRU cache, reference counting, `ResizeObserver`, coarse-pointer/mobile skip, and `prefers-reduced-motion` safeguards.
- `src/components/dashboard/ExecutiveOverview.tsx`:
  - Enabled `<GlassSurface intensity="strong" refraction={true} interactiveLight={true}>` on the executive greeting surface.
  - **Restored RPIHM Greeting Image Reveal:** moving the cursor into the greeting surface smoothly reveals authentic `public/images/campus-illuminated-sign.png` **from inside the glass panel** (`opacity: 0.06 → 0.34`, `scale: 1.06 → 1.0` over `700–1000ms`), with tap toggle support on touch devices, link click propagation protection (`stopPropagation()`), zero layout shift, and crisp text legibility.
- `src/components/viz/TreasuryIntelligenceChart.tsx`:
  - Wrapped in `<GlassSurface intensity="medium" refraction={true}>` while keeping the plotting surface **solid crisp white** (`bg-white border border-slate-200 rounded-lg`).
  - Replaced decorative gradients/halos/rounded bars with a **precision institutional financial chart**:
    - Flat-edge crisp daily receipt bars (`rx={2}`, solid `#1657D9`, active `#0F766E`).
    - Sharp miter-joined stepped cumulative line (`curveStepAfter`, `strokeLinejoin="miter"`, `strokeWidth="2.2"`, solid `#0F766E`, zero decorative area wave or glow halos).
    - Thin deliberate horizontal gridlines (`#E5EAF0`).
    - Dual vertical + horizontal crosshair guides on hover/focus/click.
    - Monospace tabular precision readout bar (`DAILY | CUM | REM | Unpin ×`).
    - Restrained dashed crimson `Demand` reference line (`#B91C2A`).
    - Exact preserved G.3.7.8 single shared INR Y-axis, IST zero-collection calendar intervals, and reconciled Payment Channels footer.

---

## 3. Verification Results

- **TypeScript:** `npx tsc --noEmit` → **`TSC_EXIT=0`** (0 errors).
- **ESLint:** `npx eslint src/lib/glass/filters.ts src/components/dashboard/ExecutiveOverview.tsx src/components/viz/TreasuryIntelligenceChart.tsx` → **`ESLINT_EXIT=0`** (0 errors, 0 warnings).
- **Financial & Glass Safety:** Zero changes to `src/app/page.tsx`, RBAC, Prisma schema, financial calculations, or database records. Zero new dependencies and zero Git commits/pushes.
- **Visual Screenshot QA (Honestly Reported):** **NOT RUN** — Chrome remote debugging (`DevToolsActivePort`) is unavailable in this environment, so visual screenshots (desktop `1440px`, mobile `390px`, greeting before/after hover, Treasury default/selected) were **not** captured and visual QA is **not** claimed as passed. Please inspect and test the hover reveal and precision chart live at **`http://localhost:3000`**.
