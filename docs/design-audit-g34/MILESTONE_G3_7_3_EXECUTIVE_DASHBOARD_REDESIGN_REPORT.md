# Milestone G.3.7.3 — Executive Dashboard Composition & Treasury Intelligence Redesign Report

**Date:** 2026-12-22  
**Repository:** `G:\rpihm-campusos`  
**Branch / HEAD:** `main` @ `52719a471e58fb7945824fbb3d9688e2d727708d`  
**Development Database:** `prisma/isolated_dev.db`  
**Status:** Implementation PASS | Treasury Reconciliation PASS | TypeScript & ESLint PASS | Screenshot Capture BLOCKED (PID `30480` holds port `3000` / `.next/dev/lock`)

---

## 1. Files Changed

| File | Purpose |
| --- | --- |
| `src/components/viz/TreasuryIntelligenceChart.tsx` | Redesigned from a single overloaded plot into a **coordinated dual-track chart** (upper cumulative trajectory + clearly separated lower daily receipt bar track with its own labelled scale) + compact reconciled payment-channel bar + keyboard/focus accessibility. |
| `src/components/dashboard/ExecutiveOverview.tsx` | Recomposed the dashboard hierarchy: compact welcome banner (subtle authentic campus photo), separate 4-column light glass KPI row with distinct accent colors, dual-track Treasury section, Programme Intelligence + grouped Operational Insights, scannable timeline, compact empty Published Results, compact Quick Actions, and compact integrity strip. |
| `src/components/viz/WorkflowPipelineChart.tsx` | Made empty states collapse into a **compact, low-weight dashed strip** so empty modules (e.g., Attendance when `attTotal === 0`) never carry the same visual weight as populated charts. |
| `src/components/dashboard/ModuleSwitchboard.tsx` | Tightened Explore Modules header and card density with `.rpihm-glass-panel` so it reads as a disciplined navigation strip without competing with the intelligence above. |

---

## 2. Main Composition Improvements

1. **Compact Institutional Welcome Banner:** Uses existing project asset `public/images/campus-illuminated-sign.png` masked on the right behind a deep navy gradient. Compact padding (`px-5 py-4 sm:px-6 sm:py-5`) with AY badge, IST date, greeting, role/institution subtitle, and compact `Notices` / `Pending` pill links.
2. **Separate Executive KPI Row:** Moved the 4 KPIs (`Students`, `Faculty & Staff`, `Fee Collected`, `Exam Pipeline`) out of the dark hero box into a crisp light glass row with distinct left-border accents (`#1657D9` royal blue, `#0B1528` navy, `emerald-600`, `#D92534` crimson). Supporting descriptions wrap cleanly on mobile (no `truncate`).
3. **Coherent Operational Insights Group:** Ordered populated workflows first (`Examination Submission Workflow`, `Institutional Workforce by Wing`) with full glass cards, followed by empty workflows (`Attendance Distribution` in AY `2026-27`) collapsed to a compact single-line strip with an honest explanation and `Register →` action.
4. **Timeline, Published Results & Quick Actions:** Replaced the bulky vertical timeline dot rail with a clean scannable date-first list (`divide-y`), shrank the empty Published Results placeholder to a compact horizontal notice (`py-5`), and streamlined Quick Actions into crisp 2-column glass pills.
5. **Explore Modules:** Compacted typography, spacing, and card padding (`px-3.5 py-3`) so it serves as quiet secondary navigation.

---

## 3. Dual-Track Treasury Chart Changes & Data Reconciliation

### Visual & Accessibility Redesign
- **Track 1 (Upper — Cumulative Collection):** Smooth D3 `curveMonotoneX` line (`#38BDF8` → `#34D399`), light subtle area tint, restrained currency Y-axis (`₹0`–`₹400k`), dashed Demand Target reference line (`Target ₹3,75,000`), and highlighted emerald latest collection point with halo ring. No heavy red shaded gap block or overlapping labels.
- **Track 2 (Lower — Daily Receipts Bar Track):** Clearly separated beneath a hairline divider, sharing the exact same chronological `scalePoint` X-axis dates (`30 Oct`, `2 Nov`, `26 Nov`, `20 Dec`) with its **own explicitly labelled scale** (`Daily` / max `₹k`) and `+₹k` direct labels.
- **Keyboard & Focus Support:** Each collection date has a focusable hit target (`role="button"`, `tabIndex={0}`, `aria-label`, `onFocus`/`onBlur`) updating the `aria-live="polite"` readout strip with exact date, cumulative total, daily receipts, and receipt count.
- **Visibility Toggles:** Preserved working `Cumulative Line`, `Daily Track`, and `Demand Target` layer toggles.
- **Payment Channels:** Compact horizontal segmented bar beneath the plot showing exact amounts and percentages.

### Verified Data Reconciliation (`prisma/isolated_dev.db`, AY `2026-27`)
- **Non-cancelled Invoices:** `7`
- **Total Active Demand:** `₹3,75,000`
- **Total Receipts:** `9`
- **Total Collected:** `₹2,95,000`
- **Outstanding:** `₹80,000`
- **Realisation:** `79%`
- **Payment Channels:**
  - `UPI`: `₹2,41,002` (`82%`)
  - `NEFT_RTGS`: `₹53,998` (`18%`)
- **Channel Sum:** `₹2,95,000` (**`reconciled: true`**)

---

## 4. Role Scoping & Architecture Preservation

- No changes were made to `src/app/page.tsx` server aggregations, RBAC guards, academic-year context resolution, or HOD/Principal data scoping.
- Principal (`SYSTEM_ADMIN`) and HOD (`ACADEMIC_ADMIN`) distinctions, greetings, and destinations remain intact.
- Zero new dependencies, zero Prisma schema changes or migrations, and zero fabricated records.

---

## 5. TypeScript & ESLint Results

- `npx tsc --noEmit` → **`TSC_EXIT=0`** (0 errors)
- `npx eslint src/components/dashboard/ExecutiveOverview.tsx src/components/dashboard/ModuleSwitchboard.tsx src/components/viz/TreasuryIntelligenceChart.tsx src/components/viz/ProgrammeTreemapChart.tsx src/components/viz/WorkflowPipelineChart.tsx` → **`ESLINT_EXIT=0`** (0 errors, 0 warnings)

---

## 6. Screenshot Capture, Responsive Checks & Known Limitations

- **NOT RUN (honestly reported):** Live browser screenshots (`1440×900` Principal, Treasury close-up, Treemap + Operational Insights, HOD desktop, `390×844` mobile) and multi-width responsive DOM overflow checks (`1440/1024/768/430/390/360px`) could **not** be executed because:
  1. Chrome remote debugging (`DevToolsActivePort`) is not enabled on the user's normal Chrome profile.
  2. Next.js 16 refuses to run a second `next dev` server in `G:\rpihm-campusos` on port `3001` while **PID `30480`** is running `next dev` on port `3000`.
- Per strict safety rules, PID `30480` was **not** killed, and the user's normal Chrome profile was **not** modified.

---

## 7. Git & Database Safety Status

- Branch `main` @ `52719a471e58fb7945824fbb3d9688e2d727708d` — no commits, pushes, resets, stashes, cleans, reverts, or deployments.
- `prisma/dev.db`: **Untouched by this milestone** (still locked by external PID `30480`; previously noted as diverged from historical baseline and **not** treated as resolved).
- `prisma/dev.db.pre_notices_migration.bak`: **Unchanged** (`749,568` bytes | SHA-256 `66EE497945F228E918FBA9573A4AE79CAAE24A4C05AA123860AAA4C3776A8F26`).
- `prisma/isolated_dev.db`: Read-only reconciliation query only (`1,564,672` bytes | SHA-256 `4785891DEEE2D5481BF52E21A42689F9AB5439F81E25411081C3FC2EA23FA967`).
