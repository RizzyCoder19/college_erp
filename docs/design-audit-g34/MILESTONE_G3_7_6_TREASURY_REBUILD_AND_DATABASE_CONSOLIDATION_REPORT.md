# Milestone G.3.7.6 — Treasury Intelligence Rebuild & Database Runtime Consolidation Report

**Date:** 2026-12-22  
**Repository:** `G:\rpihm-campusos`  
**Branch / HEAD:** `main` @ `52719a471e58fb7945824fbb3d9688e2d727708d`  
**Intended Local Runtime Database:** `prisma/dev.db` (currently served by PID `30480` on `http://localhost:3000`)  
**Status:** Treasury Rebuild COMPLETE | `dev.db` Backup & Migration Check PASS | TypeScript & ESLint PASS | `isolated_dev.db` **Intentionally Retained** (not deleted) | Screenshot QA BLOCKED (Chrome remote debugging unavailable)

---

## 1. New Treasury Visual Architecture

**File Changed:** `src/components/viz/TreasuryIntelligenceChart.tsx`

Rebuilt from first principles to integrate seamlessly into the light CampusOS institutional workspace instead of sitting inside a heavy dark rectangle:

- **Outer Frame:** `.rpihm-glass-panel` with a restrained navy → royal blue → emerald top accent hairline.
- **Primary Visual (`xl:col-span-8`):** Crisp solid white plotting surface showing **Daily Collection History** as substantial **vertical rounded bars** (`#1657D9` → `#0B2E73`, active teal → emerald `#0D9488` → `#059669`) grouped by IST collection date.
- **Right Summary Column (`xl:col-span-4`):**
  1. **Cumulative Progress** card: verified collected total, realisation percentage pill, animated progress bar, Active Demand & Outstanding tiles, and pending invoice count (noting cancelled invoices excluded).
  2. **Payment Channels** card: compact segmented horizontal bar, individual channel rows (`UPI`, `NEFT/RTGS`) with amounts and percentages, and explicit `Reconciled ✓` / `Variance` badge.
- **Controls & Interactions:**
  - Hover, click/tap toggle, and keyboard focus (`Tab` + `Enter`/`Space`) on every bar column.
  - `aria-live="polite"` readout strip showing **Date**, **Daily amount**, **Receipt count**, **Cumulative total**, and **Remaining demand**.
  - Optional `Cumulative Line` overlay toggle (right axis, **hidden on sparse 1–2 date datasets**).
  - Date-range selector (`All` / `30d` / `Last 7`) rendered **only when > 7 collection dates exist**.
  - `Reset` button appears only when a filter or date selection is active.
  - Honest empty state when zero verified receipts exist.

No changes were made to `src/app/page.tsx`, `ExecutiveOverview.tsx`, RBAC guards, Prisma schema, or dependencies.

---

## 2. Sparse vs Dense Dataset Rendering Rules

| Visible Dates | Behaviour |
| --- | --- |
| `0` dates | Honest empty state displaying active demand and explaining bars populate once receipts are verified. |
| `1–2` dates (Sparse) | Substantial daily vertical bars (`barWidthCap = 96`, generous band padding `0.56`/`0.44`), exact INR labels directly above each bar, receipt counts underneath. **No artificial smooth trend line** (`Cumulative Line` toggle disabled/hidden). Cumulative progress shown separately on the right. |
| `3–4` dates | Daily vertical bars remain primary (`barWidthCap = 80`, padding `0.30`). Optional `Cumulative Line` overlay toggle becomes available on a clearly labelled secondary right axis. |
| `5–7` dates | Responsive daily bars (`barWidthCap = 54`, padding `0.22`), optional cumulative overlay. Direct bar value labels shown up to 8 dates. |
| `8+` dates (Dense) | Enables `All` / `30d` / `Last 7` date-range controls. Above 8 dates, direct bar labels suppress to avoid collisions; above 10 dates, X-axis ticks thin to every 2nd date while always keeping the last and active date visible. |

---

## 3. Financial Calculations & Live `prisma/dev.db` Reconciliation

Read-only verification against `prisma/dev.db` (AY `2026-27`, current academic year):

- **Active Non-Cancelled Invoices:** `2`
- **Active Fee Demand:** `₹1,00,000`
- **Verified Receipts:** `3`
- **Total Collected:** `₹80,000`
- **Outstanding:** `₹20,000`
- **Realisation:** `80%`
- **Payment Channels:**
  - `UPI`: `₹50,002`
  - `NEFT_RTGS`: `₹29,998`
  - **Channel Sum:** `₹80,000` (**`reconciled: true`**)

All amounts derive from existing server-side aggregations. No values or dates were hardcoded or copied from `isolated_dev.db`.

---

## 4. Database Runtime Configuration & Consolidation Findings

- **`.env`:** `DATABASE_URL="file:./dev.db"` (already points to `prisma/dev.db`).
- **`.env.local`:** Not present.
- **`src/` source scan:** **0** references to `isolated_dev.db`.
- **`package.json` scripts:**
  - Ordinary runtime scripts (`dev`, `build`, `start`, `lint`) call `next dev`, `next build`, `next start`, `eslint` directly — **none** redirect to `isolated_dev.db`.
  - Only explicit test/safety scripts (`test:*`, `db:verify`, `db:*:isolated`) use `scripts/run_isolated_regression_suite.mjs` / `scripts/db_safety_guard.mjs` for test isolation.
- **Running Process:** PID `30480` runs `next dev` on `http://localhost:3000` using `.env` (`file:./dev.db`). Not terminated.

---

## 5. Backup Integrity & `dev.db` Baseline Counts

Created before any inspection/verification writes:

- **Backup File:** `prisma/dev.db.g376_backup_20261222_164839.bak`
- **Size:** `1,486,848` bytes
- **SHA-256:** `BA4FB896D4A624DF683A8AFB6127968E398130685590BF80496EAEEE638FF443`
- **Previous immutable backup preserved:** `prisma/dev.db.pre_notices_migration.bak` (`749,568` bytes, unchanged).

Read-only table counts in `prisma/dev.db`:

| Table | Row Count |
| --- | ---: |
| `student` | `13` |
| `staff` | `14` |
| `programme` | `7` |
| `studentFeeInvoice` | `2` |
| `feeReceipt` | `3` |
| `academicEvent` | `2` |
| `institutionalNotice` | `5` |

---

## 6. Prisma Migration Compatibility (Read-Only)

Command: `$env:DATABASE_URL="file:./dev.db"; npx prisma migrate status`  
Exit code: **`0`**

Output:
- `Datasource "db": SQLite database "dev.db" at "file:./dev.db"`
- `13 migrations found in prisma/migrations`
- **`Database schema is up to date!`**

No pending migrations, no destructive operations required, and no `db push`, reset, seed, or schema repair executed.

---

## 7. Retirement Status of `prisma/isolated_dev.db`

**INTENTIONALLY RETAINED (not deleted).**

Reasons:
1. Automated test scripts (`test:*`, `db:*:isolated`) still intentionally use isolated databases for test safety.
2. Full authenticated browser workflow checks and settled desktop/mobile screenshot verification against `http://localhost:3000` (`prisma/dev.db`) could not be completed in this environment because Chrome remote debugging is unavailable.
3. No synthetic data was copied from `isolated_dev.db` into `dev.db`.

---

## 8. Verification Results

- **TypeScript:** `npx tsc --noEmit` → **`TSC_EXIT=0`** (0 errors)
- **ESLint:** `npx eslint src/components/viz/TreasuryIntelligenceChart.tsx src/components/dashboard/ExecutiveOverview.tsx` → **`ESLINT_EXIT=0`** (0 errors, 0 warnings)
- **Live HTTP Health (`http://localhost:3000`, `prisma/dev.db`):**
  - `/login` → `200`
  - `/` → `307` (redirects unauthenticated requests to `/login`)
- **Browser & Screenshot QA (`1440px` desktop, Treasury close-up, `390px` mobile):** **NOT RUN** (Chrome remote debugging `DevToolsActivePort` unavailable; normal Chrome profile not modified).

---

## 9. Remaining Blockers

- Automated visual screenshot verification requires either Chrome remote debugging (`chrome://inspect/#remote-debugging`) or manual visual inspection at **`http://localhost:3000`**.
- `prisma/isolated_dev.db` remains on disk for regression-suite isolation and until authenticated browser checks on `prisma/dev.db` are signed off.
