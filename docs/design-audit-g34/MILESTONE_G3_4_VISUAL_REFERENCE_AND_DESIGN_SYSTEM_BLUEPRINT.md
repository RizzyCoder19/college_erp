# RPIHM CampusOS — Milestone G.3.4: Visual Reference Analysis, UX Audit & Premium Design-System Blueprint

**Date:** 2026-12-21  
**Mode:** **AUDIT & DESIGN SPECIFICATION ONLY** (zero application source, schema, migration, database, env, or package changes)  
**Main Repository:** `G:\rpihm-campusos`  
**Branch:** `main`  
**HEAD:** `a86912c6282979f1c57750b3b085c2b94220ac05`  
**Working-tree entries at preflight:** `232` (all preserved)

---

## 1. Repository Safety Snapshot

| Item | Verified Evidence |
| --- | --- |
| Protected DB (`prisma/dev.db`) | SHA-256 `1025E5BE5875C28FF4D61938C8118E136AF7C6E5209148F283DDBF2AD690B7DE` (**untouched**) |
| Protected Backup (`prisma/dev.db.pre_notices_migration.bak`) | SHA-256 `66EE497945F228E918FBA9573A4AE79CAAE24A4C05AA123860AAA4C3776A8F26` (**untouched**) |
| Source files / schema / migrations / `package.json` | **Zero edits** |
| Packages installed / external services provisioned | **None** |
| Git commits / pushes / resets / stashes | **None** |

---

## 2. ZIP Discovery & Inspection Report

**Primary design-reference archive located:** `G:\rpihm-campusos\liquid-dashboard-code.zip`
- **Size:** `585,957` bytes | **Modified:** `21-12-2026 13:41:07`
- **Total entries:** `18` | **Suspicious / path-traversal entries:** **`0`**
- **Extracted safely (audit-only):** `docs/design-audit-g34/reference-extracted/liquid-dashboard/` (original ZIP preserved untouched).

**Other pre-existing archives noted in `codes/` (not extracted in G.3.4):**
- `Animated Lamp Login.zip` (20,760 B), `Glowing-Animated-Search-bar.zip` (3,540 B), `Magic-Navigation-Menu-2.zip` (2,134 B), `Social-Media-Button-Hover-Clock.zip` (5,188 B), `Yeti-404-Animated-Page.zip` (14,645 B).

### Contents of `liquid-dashboard-code.zip`
- `README.md` (3.8 KB), `package.json` (React `19.3.1`, Framer Motion `14.14.0`, Vite `8.4.0`), `public/room.jpg` (561 KB), `src/liquidGlass.js` (11.3 KB — SVG `feDisplacementMap` Snell's-law refraction), `src/GlassCard.jsx` (3.1 KB — frame-based motion wrapper), `src/Dashboard.jsx` (6.8 KB — `1440×920` fixed scaled board), `src/dashboard.css` (7.2 KB — specular rim & frost fallback), `src/pages.jsx` (22.9 KB), `src/icons.jsx`, `src/data.js`.

---

## 3. Reference Comparison Matrix

| Reference | Effective Design Qualities | Typography & Hierarchy | Nav & Layout | Colour & Surface | Motion & Interaction | Suitable for CampusOS | Do NOT Copy |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **`liquid-dashboard-code.zip`** | Specular `1px` rim highlight, frosted center with graceful CSS fallback, disciplined ease-out-cubic motion (`[0.33, 1, 0.68, 1]`), never fading glass parent wrapper | Poppins, tight contrast — **but** body sizes drop to `8.5px–10px` | Floating pill rail + top circular icons, fixed `1440×920` board | Dark tinted translucent glass over full-bleed room photo | Frame-based stagger (`30 fps`), ~300–400ms enter / ~200ms exit, delayed `200ms` tooltips | **Motion curves, specular rim on floating chrome (TopBar/modals/drawers), frosted fallback CSS, wrapper opacity rule, crisp active pill transition** | Fixed `1440×920` board (`overflow: hidden`), dark full-bleed room background, `8–10px` text, mandatory `0.9s` blur intro, heavy SVG `feDisplacementMap` on dense tables |
| **Uploaded Bright Future University screenshot** | Clean light workspace, instant scannability, clear 4-KPI row, balanced 3-col middle analytics row, Quick Actions 6-tile grid | Clear sans-serif hierarchy, generous whitespace | Persistent dark/accent left sidebar + clean white topbar with search, calendar, bell, user photo | Light `#F8FAFC` workspace, white cards, subtle borders/shadows | Subtle, low-distraction ERP feedback | **Overall ERP layout rhythm, sidebar grouping, TopBar composition, KPI + analytics + Quick Actions hierarchy** | Foreign branding, fake metrics (`8,542`, `$2.45M`, `78%`), excluded modules (Hostel/Library/Transport) |

---

## 4. Existing CampusOS UI Inventory (Inspected Source)

- **Fonts (verified in `src/app/layout.tsx`):** Locally bundled **Geist Sans** (`--font-geist-sans`) and **Geist Mono** (`--font-geist-mono`) via `next/font/local` — zero CDN latency or offline failures. **Recommendation:** Keep Geist Sans & Geist Mono; do **not** add Poppins or external Google Fonts.
- **Styling (verified in `src/app/globals.css`):** Tailwind CSS v4 with `--navy-sidebar: #0B1528`, `--navy-sidebar-darker: #070E1C`, `--royal-blue: #1657D9`, `--accent-red: #D92534`, `--workspace-bg: #EDF2F7`, `--card-bg: #FBFDFE`, `--text-primary: #1E293B`.
- **Motion deps (verified in `package.json`):** No `framer-motion` installed today. CSS transitions + `AnimatedReveal` + custom glowing search bar CSS.
- **Shell (`src/components/layout/AppShell.tsx`, `Sidebar.tsx`, `TopBar.tsx`):**
  - Responsive desktop fixed `w-64` `#0B1528` sidebar + mobile slide-over drawer.
  - Sticky `h-16` TopBar with glowing search (`Ctrl+K`), Academic Year selector (with historical amber banner), Notifications bell badge, and shared `<IdentityPhoto />` account avatar.
  - **Minor dead-state finding:** `AppShell.tsx` still maintains `isHelpOpen` modal state even though both Sidebar links now route directly to `/modules/help`.

---

## 5. Module-by-Module UX Audit Summary

| Module | Visual Hierarchy | Readability | Consistency | Key Finding & Priority |
| --- | --- | --- | --- | --- |
| Login (`/login`) | Strong (Animated Lamp) | Good | High | Preserve clean empty email/password fields (no autofill/demo leaks). *Medium* |
| App Shell (`Sidebar` / `TopBar`) | Strong | Good | High | Glowing search bar border is heavier than calm executive style; simplify halo in G.3.5. Remove unused `isHelpOpen` state. *High* |
| Dashboard (`/`) | Strong | Good | High | Hero + 4 KPIs + Integrity Monitor + Operational Pulse + Quick Actions work well. Refine spacing & add consistent subtle section headers. *Medium* |
| Students & 360° Dossier | Strong (F.2.2/F.2.6) | High | High | Reference standard for other modules (`h-20` `IdentityPhoto`, click-to-copy PRN, clear tab counts). *Low* |
| Faculty & Dossier | Strong (F.2.3/F.2.6) | High | High | Matches Student Dossier closely. *Low* |
| Academics | Good | Good | Medium | Standardize page header card & status badges to shared tokens. *Medium* |
| Attendance & Timetable | Good | Good | Medium | Ensure consistent tab rail, empty states, and mobile horizontal scroll cues. *Medium* |
| Examinations | Good | Good | Medium | Keep policy-gated publication banner unmistakable. *Medium* |
| Finance & Receipts | Strong (D.3/D.3.2) | High | High | Preserve formal A4 receipt watermark & print CSS untouched. *Low* |
| Placements | Good (G.3.2) | Good | High | Add edit/close drive controls and student application picker in G.3.6. *High* |
| Facilities | Good (G.3.2) | Good | High | Add edit resource/status controls and calendar-style slot view in G.3.6. *High* |
| Notices & Calendar | Good | Good | Medium | Unify card borders & header anatomy with shared tokens. *Medium* |
| Reports | Good | Good | Medium | Preserve server RBAC & formula-safe CSV; unify filter bar styling. *Medium* |
| Settings | Good | Good | Medium | Preserve G.2-A provider-aware System Health; align header with shared tokens. *Medium* |
| Help & Support | Good (G.3/G.3.1) | High | High | Add Reception Escalation UI **only** once G.6 provider/config approved. *Medium* |
| Student / Faculty Portals | Good | Good | Medium | Harmonize card padding, `IdentityPhoto` header treatment, and tab indicators. *Medium* |

---

## 6. Major Design Inconsistencies & Prioritised Issues

- **Critical usability issue:** None blocking current core workflows (earlier `/modules/help` 404 and `schema.prisma` duplicate blocks were fixed in G.3.1 and G.3.3).
- **High-priority improvements:**
  1. TopBar glowing search bar uses an intense multi-layer glow that clashes with calm institutional aesthetics — tone down into a refined navy/blue focus ring with subtle frosted chrome.
  2. Placements & Facilities need edit/archive UI controls and a student-picker for creating placement applications directly in the UI (G.3.6).
  3. Unify repetitive ad-hoc page headers into one reusable `PageHeader` / `FilterBar` / `StatusPill` primitive set (G.3.5).
- **Medium-priority improvements:** Remove unused `isHelpOpen` modal state in `AppShell.tsx`; add consistent table scroll-shadow cues on mobile; add explicit `prefers-reduced-motion` guards in `globals.css`.
- **Optional visual enhancements:** Subtle `1px` specular rim highlight on floating chrome (TopBar, modals, popovers) adapted from `liquid-dashboard-code.zip` using pure CSS (no heavy SVG refraction).

---

## 7. Complete Design-System Blueprint (For G.3.5)

### A. Colour Tokens (RPIHM Navy + Restrained Red on Light Workspace)
- `--brand-navy`: `#0B1528` (sidebar, primary headings/accents) | `--brand-navy-deep`: `#070E1C` | `--brand-navy-soft`: `#0F2447` (primary CTA buttons)
- `--brand-red`: `#D92534` (institutional accent, unread badges, destructive/urgent) | `--brand-red-hover`: `#B91C2A`
- `--brand-blue`: `#1657D9` (links, focus ring, active nav state — existing token retained)
- `--workspace-bg`: `#F4F6F9` / `#EDF2F7` | `--surface-card`: `#FFFFFF` | `--surface-subtle`: `#F8FAFC`
- `--border-subtle`: `#E2E8F0` | `--border-strong`: `#CBD5E1`
- `--text-primary`: `#0F172A` | `--text-secondary`: `#475569` | `--text-muted`: `#64748B` (never lighter than `#64748B` on white for WCAG AA contrast)
- Status semantic pairs: `emerald-50/700/200` (Verified/Active/Paid/Approved), `amber-50/800/200` (Pending/Historical/Policy Unset), `rose-50/700/200` (Rejected/Cancelled/Open Issue), `slate-100/600/200` (Draft/Inactive/Archived).

### B. Typography Scale (Geist Sans + Geist Mono)
- Page Title (`H1`): `24px–30px` (`text-2xl sm:text-3xl`), `font-extrabold`, tracking `-0.02em`, line-height `1.2`
- Section Heading (`H2`): `18px–20px` (`text-lg`), `font-bold`, line-height `1.3`
- Card Heading (`H3`): `14px–15px`, `font-bold`
- Body & Form Controls: **`14px–15px`** (never tiny!)
- Table Cells: `12px–13px` (`font-variant-numeric: tabular-nums` for amounts/counts/PRNs)
- Labels / Badges: `11px` uppercase semibold (minimum readable floor `10px–11px` — **never** `8px–9px`)

### C. Spacing, Grid, Radius, Elevation & Selective Glass
- Spacing scale: `4px` base (`gap-3` / `12px` compact, `gap-4` / `16px` standard, `gap-6` / `24px` sections).
- Container: fluid `max-w-7xl mx-auto px-4 sm:px-6 lg:px-8` (never fixed `1440×920`!).
- Radius: `rounded-2xl` (outer cards/modals), `rounded-xl` (buttons/inputs/sub-cards), `rounded-full` (status pills, avatars, icon badges).
- Elevation: flat `border border-slate-200 shadow-xs` for cards; `shadow-lg` for popovers/modals/drawers.
- **Selective Frosted Glass Rule (from `liquid-dashboard-code.zip`):** Apply `backdrop-blur-md bg-white/85` + subtle `1px` top/left specular highlight **only** on floating chrome (`TopBar`, dropdown popovers, drawers, sticky modals). Keep dense data tables, forms, and receipts crisp solid `#FFFFFF`. Never fade a parent wrapper containing `backdrop-filter`.

### D. Motion Tokens (Adapted from `liquid-dashboard-code.zip`, Accessibility-Safe)
- `--ease-enter`: `cubic-bezier(0.33, 1, 0.68, 1)` (ease-out cubic, zero bounce)
- `--ease-exit`: `cubic-bezier(0.5, 1, 0.89, 1)` (ease-out quad)
- `--dur-micro`: `150ms` (hovers, active pill, button press)
- `--dur-card`: `260ms–320ms` (card reveal, stagger cap `40ms` per item, max 4 items)
- `--dur-exit`: `180ms` (modal/drawer close)
- **Mandatory:** Wrap all transitions in `@media (prefers-reduced-motion: reduce)` resetting durations to `0ms` and disabling translate reveals. Zero mandatory intro animations.
- **Dependency decision:** Pure CSS tokens + transitions cover 95% of ERP motion at zero bundle cost. Do **not** install `framer-motion` unless G.3.5 explicitly approves it and verifies React 19.3 compatibility.

---

## 8. Advanced ERP Workflow Specifications (Summary)

Every core workflow preserves existing RBAC, validation, audit, and server actions:
1. **Student lookup → Dossier:** `Ctrl+K` Global Search or `/modules/students` → live PRN/name filter → click row → `/modules/students/[id]` with 6 AY-aware tabs, verified `<IdentityPhoto />`, click-to-copy PRN, inline confirmation banners.
2. **Attendance marking:** `/modules/attendance` → active AY required (historical blocked) → select division/subject/date → mark rows → atomic save → toast + updated register summary.
3. **Timetable review:** `/modules/timetable` → weekly grid with collision errors highlighted inline on conflict.
4. **Notices publish:** `/modules/notices` → draft → target audience → publish → TopBar unread bell + Dashboard live count update immediately.
5. **Exam moderation:** `/modules/examinations` → faculty submit → HOD/Principal moderate → policy gate banner explicitly blocks official publication until ratified.
6. **Finance & receipts:** `/modules/finance` → structure → invoice → payment (duplicate ref & overpayment blocked inline) → sequential receipt → formal A4 `Print A4` view.
7. **Placements:** `/modules/placements` → Employer → Drive (optional eligibility; blank = `Policy unset`) → Application → stage transition.
8. **Facilities:** `/modules/facilities` → Resource → Booking request (overlap blocked with `BOOKING_CONFLICT`) → Approve/Reject → Maintenance log.
9. **Faculty workload:** `/modules/faculty/[id]` → AY-scoped assignments & scheduled hours; unmapped legacy flagged cleanly.
10. **Help & escalation:** `/modules/help` → search / role filter / FAQ / error lookup → future Reception Escalation (Section 9).

---

## 9. Reception Escalation — Future Design Specification (G.6, NOT Implemented Now)

For future implementation **only after explicit owner approval**:
- **Two explicit user-initiated options:**
  1. **SMS notification** to a configured **server-side** destination environment variable (e.g., `RECEPTION_ESCALATION_PHONE` — **never** in frontend source, reports, logs, or screenshots; easily swapped to the official reception number later with zero code change). Payload: requester name, validated callback phone number, concise query (max 300 chars).
  2. **Explicit callback request** via a compatible telephony provider (e.g., Twilio/Exotel — paid service, requires owner approval). **Never** auto-dial silently.
- **Mandatory privacy, consent & reliability controls:**
  - Pre-submission consent disclosure listing exactly what will be shared.
  - Strict phone validation (E.164 / Indian `+91` 10-digit normalization).
  - Server-side rate limiting & audit record (`requesterUserId`, `channel`, `deliveryStatus`, `providerMessageId`, `timestamp` — masking destination number in UI/logs).
  - Retry policy with idempotency key and honest delivery-status feedback (`QUEUED` / `SENT` / `FAILED`).

---

## 10. Accessibility, Performance & Risk Register

- **Accessibility:** WCAG 2.1 AA contrast (`>= 4.5:1`), visible `:focus-visible` rings, keyboard-navigable modals/tabs (`Escape` closes overlays), `prefers-reduced-motion` support, minimum `11px` label text (`14px–15px` body), `aria-label` on icon-only buttons.
- **Performance:** Solid white tables (avoid per-row `backdrop-filter` or SVG filters), locally bundled Geist fonts, lazy-loaded verified images (`loading="lazy"`).
- **Key Risks:**
  - *Visual bloat / GPU lag:* Mitigated by refusing heavy SVG displacement maps on dense ERP tables.
  - *Unintentional RBAC or logic regression during G.3.5:* Mitigated by keeping G.3.5 strictly visual/shell tokens and running existing regression suites.
  - *External cost / privacy exposure in G.6:* Mitigated by keeping SMS/telephony strictly deferred, server-side, consented, and unconfigured until owner approves a provider.

---

## 11. Prioritised Implementation Roadmap & G.3.5 Acceptance Criteria

1. **G.3.5 — Global Design System & App Shell:** Formalize CSS tokens in `globals.css` (colours, type scale, radii, motion tokens + `prefers-reduced-motion`), create shared `PageHeader` / `StatusPill` / `FilterBar` primitives, refine `TopBar` search halo & selective frosted chrome, remove unused `isHelpOpen` state in `AppShell.tsx`.
2. **G.3.6 — Module-by-Module UX Refinement:** Apply shared primitives across modules + add Placements edit/student-application-picker & Facilities edit/slot controls.
3. **G.4 — Synthetic Institutional Demonstration Data:** 300–500 students, 20–30 faculty, distinct Indian identities, coherent cross-module data, `INSTITUTIONAL_DEMONSTRATION` provenance.
4. **G.5 — Student & Faculty Portrait Verification:** Unique professional synthetic portraits mapped 1:1 to every student/faculty record and account.
5. **G.6 — CampusOS AI & Support Integration:** Role-aware help, verified FAQs, ticketing, consented SMS/callback reception escalation.

**G.3.5 Acceptance Criteria:** Shared tokens & primitives active; `prefers-reduced-motion` verified; TopBar refined with crisp frosted chrome; zero `framer-motion`/heavy SVG blur performance regression; mobile/tablet/desktop checked; zero RBAC/data/protected-DB regressions.

---

## 12. Final Milestone Verdict

**READY FOR G.3.5 IMPLEMENTATION**

All preflight safety rules were honoured, `liquid-dashboard-code.zip` was safely inspected and extracted strictly into `docs/design-audit-g34/reference-extracted/`, the existing CampusOS shell/tokens/modules were audited against actual source, and a complete, realistic, accessible design-system blueprint is ready. **Stopping here per instructions — G.3.5 has NOT started.**
