# Milestone G.3.7.8 — Treasury Intelligence Final Chart Architecture Redesign Report

**Date:** 2026-12-22  
**Repository:** `G:\rpihm-campusos`  
**Branch / HEAD:** `main` @ `52719a471e58fb7945824fbb3d9688e2d727708d`  
**Runtime Database:** `prisma/dev.db` (served on `http://localhost:3000`)  
**Status:** Single-Axis `curveStepAfter` Implementation COMPLETE | Math & Reconciliation VERIFIED | TypeScript & ESLint PASS | Screenshot QA NOT RUN (Chrome remote debugging unavailable)

---

## 1. File Changed

- `src/components/viz/TreasuryIntelligenceChart.tsx`

No changes were made to `src/app/page.tsx`, RBAC guards, financial calculations, Prisma schema, database records, or dependencies.

---

## 2. Final Single-Axis Chart Architecture

Replaced the dual-Y-axis smooth curve with a clean, executive **single shared INR Y-axis combination chart** (`viewBox="0 0 900 276"`):

1. **One Shared INR Y-Axis (right Y-axis removed):**
   - `computeSharedDomainMax()` picks tight, readable step sizes (`₹20k` up to `₹1.2L`, `₹50k` up to `₹2.5L`, `₹1L` up to `₹6L`, etc.) with ~8% headroom.
   - For `prisma/dev.db` (`₹1,00,000` demand, `₹80,000` collected): domain is **`₹0` to `₹1,20,000`** with exact ticks `₹0, ₹20k, ₹40k, ₹60k, ₹80k, ₹1L, ₹1.2L`. The crimson **`Demand Target: ₹1,00,000`** dashed line lands squarely at **83%** height on the `₹1L` tick.
   - The `₹1L` Y-axis tick highlights in crimson (`#B91C2A`) when it equals `totalInvoiced`.
2. **Primary Series — Daily Collection (Royal-Blue Vertical Bars):**
   - Substantial rounded bars (`#1D63ED` → `#0E3E93`, active teal `#0D9488` → `#0F766E`) aligned on the shared X-axis.
   - Clean white compact INR labels centered inside tall bars when `visiblePoints.length <= 6`.
   - Zero-collection calendar days render zero bar height (`bh = 0`) and never imply fake transactions.
3. **Secondary Series — Cumulative Collection (`curveStepAfter` Step Line):**
   - Uses D3 `curveStepAfter` instead of `curveMonotoneX` so discrete receipts step sharply on the exact date recorded and stay flat on zero-collection days.
   - Subtle non-obscuring teal area tint (`0.14 → 0.0`) drawn **behind** the bars.
   - Highlighted emerald ring and value label on the latest cumulative point.
4. **Compact Integrated Payment Channels Footer:**
   - Displays `UPI`, `NEFT/RTGS`, percentages, and `Reconciled ✓` status beneath the plot without competing visually.

---

## 3. Dataset Scaling Rules

| Dataset Span / Size | Behaviour |
| --- | --- |
| `0` dates | Honest empty state displaying active demand. |
| `1–4` dates | Generous bar widths (`barWidthCap = 74`), direct labels inside bars, cumulative labels above receipt nodes, receipt counts under dates. |
| `5–30` dates | Adaptive bar widths (`48` / `24`), thinned X-axis labels above 10 dates. |
| `31–90` dates | `All Days` / `30d` / `Active Dates` interval toggle controls + dynamic X-tick intervals. |
| `> 90` dates | Automatic chronological weekly bucket aggregation (`Wk <date>`) preserving exact daily sums, receipt counts, and final cumulative total. |

---

## 4. Verified Mathematical Checks

- **`prisma/dev.db` domain (demand `₹1,00,000`):** `max = ₹1,20,000`, ticks `[0, 20000, 40000, 60000, 80000, 100000, 120000]`, target at **`83%`** height.
- **`prisma/isolated_dev.db` domain (demand `₹3,75,000`):** `max = ₹5,00,000`, ticks `[0, 100000, 200000, 300000, 400000, 500000]`, target at **`75%`** height.
- **Over-demand case (`₹1,25,000`):** `max = ₹1,50,000`, ticks `[0, 50000, 100000, 150000]`.
- **Monotonicity:** `DEV_MONOTONIC = true` (`30 Oct: ₹50,000`, `31 Oct: ₹50,000`, `1 Nov: ₹50,000`, `2 Nov: ₹80,000`).
- **Reconciliation (`prisma/dev.db`):** `SUM_DAILY = ₹80,000`, `FINAL_CUM = ₹80,000`, `UPI ₹50,002 + NEFT/RTGS ₹29,998 = ₹80,000` (`reconciled: true`).

---

## 5. TypeScript, ESLint & Visual QA Status

- **TypeScript:** `npx tsc --noEmit` → **`TSC_EXIT=0`** (0 errors).
- **ESLint:** `npx eslint src/components/viz/TreasuryIntelligenceChart.tsx` → **`ESLINT_EXIT=0`** (0 errors, 0 warnings).
- **Desktop (`1440px`) & Mobile (`390px`) Screenshot QA:** **NOT RUN** — Chrome remote debugging (`DevToolsActivePort`) is unavailable in this environment, so visual QA is **not** claimed as passed. Please inspect the live rendered chart at **`http://localhost:3000`**.

---

## 6. Safety Confirmation

- Zero new dependencies, zero synthetic transactions, zero writes/migrations to `prisma/dev.db`, `prisma/isolated_dev.db` preserved intact, and zero Git commits/pushes/deployments.
