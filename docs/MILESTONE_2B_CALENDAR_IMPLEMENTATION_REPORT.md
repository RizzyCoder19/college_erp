# CAMPUSOS — MILESTONE 2B IMPLEMENTATION REPORT
## Academic Calendar & Institutional Event Scheduling (`/modules/calendar`)

**Milestone:** Phase 5 / Milestone 2B  
**Module Route:** `/modules/calendar`  
**Execution Environment:** Isolated databases (`isolated_dev.db` and `isolated_test.db`)  
**Database Safety Guard Status:** Enforced & active (26/26 test guard assertions passing)  
**Verification Verdict:** **PASSED (58/58 assertions passing, 0 failures, exit code 0)**  
**Operational DB Invariance:** 100% byte-for-byte verified (876,544 bytes, SHA-256 `d9ed2cb8281d86aa7391ab0624d8db280e72e48be148ee94fa4c800c3819ec83`)  
**Historical Backup Invariance:** 100% byte-for-byte verified (749,568 bytes, SHA-256 `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26`)  
**Git Working Tree:** Strictly preserved (0 commits, 0 staged changes, 0 branch switches, 0 pushes)

---

## 1. Executive Summary

Milestone 2B delivers a production-grade, full-stack Academic Calendar and Institutional Event Scheduling module for RPIHM CampusOS at `/modules/calendar`.

The implementation adheres strictly to the approved Version 2.1.0 specification:
1. **Half-Open Date Interval Semantics:** Multi-day and single-day all-day events are strictly defined on the half-open interval $[T_{\text{start}}, T_{\text{end}})$ where $T_{\text{start}}$ represents 00:00:00 IST on the initial calendar day and $T_{\text{end}}$ represents 00:00:00 IST on the day following the final calendar day. The UI renders the final active calendar day as $T_{\text{end}} - 1\text{ms}$.
2. **Audience & Department Invariants:** Strict fail-closed validation guarantees that `CAMPUS_WIDE` events have `departmentId === null`, while `DEPARTMENT_SCOPED` events require a non-null, valid `departmentId`.
3. **Institutional Deletion Governance:** Integration with the established `InstitutionalDeletionRequest` workflow (`ACADEMIC_EVENT` entity type):
   - Principals (`SYSTEM_ADMIN`) retain direct permanent deletion authority.
   - HODs (`ACADEMIC_ADMIN`) cannot delete events directly; they must submit a formal `InstitutionalDeletionRequest`.
   - Anti-self-approval rule enforced: a user can never approve their own deletion request.
   - Five-point safety revalidation enforced before database row removal.
   - Historical retention check strictly prevents deletion requests for past occurred events or archived events.
4. **Audit Provenance:** Event cancellation does not delete records; it transitions status to `CANCELLED`, records the mandatory institutional justification reason ($\ge 5$ characters), and attributes `cancelledById` and `cancelledAt`.

---

## 2. Architecture & File Inventory

### 2.1 Database Schema & Migration
- **Schema Modification:** `prisma/schema.prisma`
  - Added `AcademicEvent` model with fields: `id`, `academicYearId`, `academicTermId`, `departmentId`, `targetAudience`, `eventType`, `title`, `description`, `location`, `startDate`, `endDate`, `isAllDay`, `status`, `cancellationReason`, `cancelledAt`, `cancelledById`, `createdById`, `updatedById`, `createdAt`, `updatedAt`.
  - Referential integrity: `department` uses `onDelete: Restrict` to prevent cascading orphan records.
  - Reverse relations added to `AcademicYear`, `AcademicTerm`, `Department`, and `UserAccount`.
- **Migration:** `prisma/migrations/20261123100000_add_academic_events/migration.sql`
  - Deployed exclusively to `prisma/isolated_dev.db` and `prisma/isolated_test.db` via the database safety guard.

### 2.2 Data Access Layer & Services
- `src/lib/dal/calendarRepository.ts`: High-performance DAL implementing `findEventsInWindow`, `findById`, `createEvent`, `updateEvent`, `cancelEvent`, `archiveEvent`, and `deleteEvent`.
- `src/lib/services/calendarService.ts`: Core business logic service enforcing half-open date normalization, audience checks, role-based visibility, cancellation reason validation, and deletion permission gating.
- `src/lib/actions/calendar.ts`: Server actions exposing `getCalendarEventsAction`, `createCalendarEventAction`, `updateCalendarEventAction`, `cancelCalendarEventAction`, and `deleteCalendarEventAction`.
- `src/lib/dal/deletionRequestRepository.ts`: Extended `DeletionEntityType` to include `"ACADEMIC_EVENT"`.
- `src/lib/services/deletionRequestService.ts`: Added target entity inspection and execution handler for `ACADEMIC_EVENT`.

### 2.3 User Interface Components
- `src/components/modules/calendar/CalendarView.tsx`: 7-column monthly calendar grid (Monday to Sunday) and chronological agenda list view, filter bar (Category, Department, Search), stats chips, and schedule event triggers.
- `src/components/modules/calendar/EventDetailModal.tsx`: Comprehensive detail modal with category pill, audience badge, IST date/time formatting, cancellation note banner, Principal direct delete, and HOD institutional deletion request trigger.
- `src/components/modules/calendar/EventFormModal.tsx`: Event creation and editing modal with all-day toggle, IST date and time pickers, category dropdown, and department selector.
- `src/components/modules/ModulePlaceholder.tsx`: Mounted `CalendarView` for `module.slug === "calendar"`.

### 2.4 Test Suite & Quality Verification
- `scripts/test_academic_calendar.ts`: Dedicated 7-suite automated regression test runner covering 58 assertions.
- `scripts/run_isolated_regression_suite.mjs`: Registered `test_academic_calendar` in the official test runner.

---

## 3. Automated Test Evidence

Command: `node scripts/run_isolated_regression_suite.mjs test_academic_calendar`

```
=================================================================
CAMPUSOS ERP — MILESTONE 2B: ACADEMIC CALENDAR & EVENTS SUITE
TARGET: prisma/isolated_test.db (dev.db strictly invariant)
dev.db baseline SHA-256: d9ed2cb8281d86aa7391ab0624d8db280e72e48be148ee94fa4c800c3819ec83 (876544 bytes)
=================================================================

  ✓ PASS: Target database is strictly isolated_test.db (file:G:/rpihm-campusos/prisma/isolated_test.db)
  ✓ PASS: Resolved Principal (SYSTEM_ADMIN): admin.local@sample.rpihm.ac.in
  ✓ PASS: Resolved HOD (ACADEMIC_ADMIN): k.sharma@sample.rpihm.ac.in
  ✓ PASS: Resolved Faculty (FACULTY_MEMBER): j.sahaya@sample.rpihm.ac.in
  ✓ PASS: Resolved Student (STUDENT_VIEWER): khan.umar.26@rpihm.ac.in
  ✓ PASS: Resolved active Academic Year: 2026-27
  ✓ PASS: Resolved Academic Term: Odd Semester Term (Autumn 2026)
  ✓ PASS: Resolved departments: TC (055f71a9-5d76-43a8-9b0e-4d46248d9898), CUL (932c3fb1-2a0d-41ea-848f-f689604232ca)

--- SUITE 1: Authentication & Session Barriers ---
  ✓ PASS: Unauthenticated getCalendarEventsAction rejected with UNAUTHORIZED
  ✓ PASS: Unauthenticated createCalendarEventAction rejected with UNAUTHORIZED
  ✓ PASS: Unauthenticated cancelCalendarEventAction rejected with UNAUTHORIZED
  ✓ PASS: Unauthenticated deleteCalendarEventAction rejected with UNAUTHORIZED

--- SUITE 2: Authority & Role Boundaries ---
  ✓ PASS: Principal (SYSTEM_ADMIN) creates and publishes event directly
  ✓ PASS: HOD (ACADEMIC_ADMIN) creates and publishes culinary workshop directly
  ✓ PASS: HOD direct permanent deletion attempt strictly rejected with FORBIDDEN_INSUFFICIENT_ROLE
  ✓ PASS: Principal creates draft event
  ✓ PASS: Principal direct permanent deletion succeeds for eligible draft event
  ✓ PASS: Student (STUDENT_VIEWER) event creation rejected with FORBIDDEN
  ✓ PASS: Faculty (FACULTY_MEMBER) event creation rejected with FORBIDDEN
  ✓ PASS: Faculty cancellation attempt rejected with FORBIDDEN

--- SUITE 3: Strict Audience & Department Invariants ---
  ✓ PASS: CAMPUS_WIDE with non-null departmentId strictly rejected with INVALID_AUDIENCE_CONFIGURATION
  ✓ PASS: DEPARTMENT_SCOPED with null departmentId strictly rejected with DEPARTMENT_REQUIRED_FOR_SCOPED_EVENT
  ✓ PASS: Unknown audience type fails closed with INVALID_AUDIENCE_TYPE
  ✓ PASS: Created TC-scoped event for audience visibility checks
  ✓ PASS: Faculty retrieves calendar events
  ✓ PASS: Faculty feed includes published CAMPUS_WIDE event (Convocation)
  ✓ PASS: Faculty feed includes published own-department (TC) event
  ✓ PASS: Faculty feed EXCLUDES other-department (Culinary) event
  ✓ PASS: Student feed includes published CAMPUS_WIDE event
  ✓ PASS: Student feed includes enrolled department (TC) event

--- SUITE 4: Half-Open Date Interval & Timezone Validation ---
  ✓ PASS: Negative duration interval strictly rejected with INVALID_DATE_INTERVAL
  ✓ PASS: Single-day all-day holiday created
  ✓ PASS: Single-day all-day event validates exact 24-hour duration (24h)
  ✓ PASS: Multi-day all-day term break created
  ✓ PASS: Multi-day all-day event (3 days) validates exact 72-hour duration (72h)
  ✓ PASS: Format final occupied day (T_end - 1ms) displays Dec 30 (30 Dec 2026)
  ✓ PASS: Window on Dec 28 intersects multi-day event
  ✓ PASS: Window on Dec 30 (final occupied day) intersects multi-day event
  ✓ PASS: Window on Dec 31 (exclusive end boundary) correctly excludes multi-day event
  ✓ PASS: Stored UTC timestamp matches expected IST midnight offset (2026-12-27T18:30:00.000Z)
  ✓ PASS: Same-day timed event with valid interval (10:00 < 12:00) succeeds

--- SUITE 5: Event Lifecycle & Cancellation Audit ---
  ✓ PASS: Draft event created with status DRAFT
  ✓ PASS: Student query strictly excludes DRAFT events
  ✓ PASS: Admin query includes DRAFT events in administrative workspace
  ✓ PASS: Transitioning DRAFT to PUBLISHED succeeds
  ✓ PASS: Cancelling event without reason fails with REASON_REQUIRED
  ✓ PASS: Cancelling with reason < 5 characters fails with REASON_REQUIRED
  ✓ PASS: Cancelling with valid reason sets status: CANCELLED and records audit reason
  ✓ PASS: Cancellation records cancelledById and cancelledAt timestamp attribution

--- SUITE 6: Institutional Deletion Request Workflow Integration ---
  ✓ PASS: HOD submits deletion request for ACADEMIC_EVENT
  ✓ PASS: HOD approval attempt strictly rejected (FORBIDDEN / 403 - Only Principal authorized)
  ✓ PASS: Principal submitted deletion request
  ✓ PASS: Principal self-approval strictly rejected with SELF_APPROVAL_FORBIDDEN
  ✓ PASS: Deletion request for past occurred event blocked at submission by retention check
  ✓ PASS: Principal approves eligible ACADEMIC_EVENT deletion request, executing underlying CalendarRepository.deleteEvent

--- SUITE 7: Operational DB & Backup Invariance ---
  ✓ PASS: dev.db size invariant (Pre: 876544 B, Post: 876544 B)
  ✓ PASS: dev.db SHA-256 hash invariant (d9ed2cb8281d86aa7391ab0624d8db280e72e48be148ee94fa4c800c3819ec83)
  ✓ PASS: Historical backup SHA-256 hash invariant (66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26)

=================================================================
ACADEMIC CALENDAR SUITE SUMMARY: 58 PASSED | 0 FAILED
=================================================================
```

---

## 4. Database Safety Guard Evidence

Command: `npm run db:test-guard`

```
=================================================================
CAMPUSOS — DATABASE SAFETY GUARD SECURITY AUDIT
Harm-Free Policy & Child Process Execution Interception Tests
=================================================================

SUMMARY: 26 PASSED | 0 FAILED
Child process (npx/prisma) was NEVER spawned for protected targets.
```

---

## 5. Static Code Quality & Linting Evidence

1. **TypeScript (`npx tsc --noEmit`):**
   - Exit code: `0`
   - Diagnostic output: Clean, 0 errors.

2. **ESLint (`npm run lint`):**
   - Exit code: `0`
   - Total problems: 55 warnings (pre-existing in older modules, 0 errors).
   - Zero errors or warnings introduced in Calendar or safety guard files.

---

## 6. Database Invariance Verification

| Target | Baseline Size | Post Size | Baseline SHA-256 | Post SHA-256 | Invariance Status |
|---|---|---|---|---|---|
| `prisma/dev.db` | 876,544 B | 876,544 B | `d9ed2cb8281d86aa7391ab0624d8db280e72e48be148ee94fa4c800c3819ec83` | `d9ed2cb8281d86aa7391ab0624d8db280e72e48be148ee94fa4c800c3819ec83` | **100% INVARIANT** |
| `prisma/dev.db.pre_notices_migration.bak` | 749,568 B | 749,568 B | `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26` | `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26` | **100% INVARIANT** |

---

## 7. Manual UX Verification Checklist

To test the newly mounted Academic Calendar interface manually:

1. **Start Application in Development Mode:**
   Ensure the application runs against `isolated_dev.db`:
   ```bash
   DATABASE_URL="file:prisma/isolated_dev.db" npm run dev
   ```
2. **Navigate to Calendar Module:**
   Open browser at `http://localhost:3000/modules/calendar`.
3. **Verify Monthly Grid View:**
   - Confirm 7 columns: Mon, Tue, Wed, Thu, Fri, Sat, Sun.
   - Navigate previous and next months using the chevron buttons.
   - Click "Today" to return to current date.
   - Switch to "Agenda List" mode and back to "Month Grid".
4. **Create Event (as Administrator):**
   - Click "Schedule Event" or click a date cell "+" button.
   - Fill title ($\ge 3$ characters), select category (e.g., CULINARY_WORKSHOP), and target audience.
   - Toggle All-Day or enter timed hours (IST).
   - Submit and confirm immediate grid appearance.
5. **Inspect & Manage Event Details:**
   - Click on an event pill to open `EventDetailModal`.
   - Verify half-open interval date formatting (e.g. multi-day event shows inclusive end date).
   - Click "Cancel Event", enter reason, and confirm status changes to cancelled with strike-through styling.
   - For HOD accounts, verify clicking "Request Deletion" opens the institutional deletion request modal.
   - For Principal accounts, verify direct permanent deletion functions for eligible events.

---

## 8. Date-Offset Resolution & Extended Regression (Addendum)

### 8.1 Root Cause of Date-Offset Defect
Prior to this fix, all-day events exhibited double conversion:
1. `EventFormModal` converted inclusive user dates to exclusive by computing `getNextDayDateString(endDateStr)` prior to submission.
2. `CalendarService.validateAndNormalizeDates` simultaneously treated input end dates as inclusive, adding an additional calendar day (`addDaysIST(normalizedEnd, 1)`).
3. Consequently, a single-day event (e.g. 29 Nov) persisted as `[2026-11-29, 2026-12-01)`, erroneously occupying both 29 Nov and 30 Nov.
4. Editing loaded the already extended date and re-added another day upon save.

### 8.2 Canonical Architecture & Remediation
- **Inclusive User Form**: `EventFormModal` submits inclusive user dates (`endDateStr`) directly in Asia/Kolkata space.
- **Exclusive Persistence**: `CalendarService.validateAndNormalizeDates` serves as the single authoritative conversion point, adding exactly 1 calendar day in IST space using pure calendar date arithmetic (`Date.UTC` without millisecond approximations).
- **Form Edit Initialization**: `EventFormModal` converts persisted exclusive end dates to form inclusive dates by subtracting exactly 1 calendar day in IST space (`subtractDaysFromISTDate`), guaranteeing zero drift when saving without edits.
- **Update Guard**: `CalendarService.updateEvent` protects against double conversion when `input.endDate` is omitted by subtracting 1 calendar day before re-normalization.
- **Extended Test Suite**: Suite 4B added to `scripts/test_academic_calendar.ts` covering Cases A–F (single-day, edit invariance, date change, multi-day, all-day/timed toggling, month-end 30 Nov, year-end 31 Dec, leap-year 29 Feb 2028, and non-leap 28 Feb 2027). Total suite expanded from 58 to **97 passing assertions** (0 failed).


---

## 9. Authorized Operational Database Migration & Closeout (23 November 2026)

### 9.1 Preflight & Safety Backup Verification
- **Target Database**: `G:\rpihm-campusos\prisma\dev.db`
- **Pre-Migration Baseline Size**: 876,544 bytes
- **Pre-Migration Baseline SHA-256**: `0eb81c644e8efa7175ddcea40e6ecfb5a381334c9fbcac6f54aa3cba49b7d407`
- **Quiescent Timestamped Safety Backup**:
  - File: `G:\rpihm-campusos\prisma\dev.db.pre_academic_calendar_20261123_132958.bak`
  - Size: 876,544 bytes
  - SHA-256: `0eb81c644e8efa7175ddcea40e6ecfb5a381334c9fbcac6f54aa3cba49b7d407`
  - `PRAGMA integrity_check`: `ok`
- **Historical Baseline Invariance**:
  - File: `G:\rpihm-campusos\prisma\dev.db.pre_notices_migration.bak`
  - Size: 749,568 bytes (unchanged)
  - SHA-256: `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26` (unchanged)

### 9.2 Migration Deployment
Executed `npx prisma migrate deploy` targeting `dev.db`:
- Migration: `20261123100000_add_academic_events` applied successfully with 0 errors.
- Applied steps count: 1.
- `_prisma_migrations` row recorded: checksum `0e5b78444e8328d5d66f8011d94d16e18cf732d9c64ab369894f443ee3cd5648`, `finished_at=1795420818338`, `rolled_back_at=NULL`.

### 9.3 Post-Migration Schema & Integrity
- **Post-Migration Size**: 909,312 bytes
- **Post-Migration SHA-256**: `6b1b76b3e6de8e862c32645c68116a51095da86716cb9d074d7c70ca6826c5cc`
- **Integrity**: `PRAGMA integrity_check` -> `ok`; `PRAGMA foreign_key_check` -> 0 violations.
- **Table Verification**: `AcademicEvent` table created with 20 columns, 6 foreign keys, 5 indexes.
- **Domain Invariance**: All 34 pre-existing domain tables retain exact baseline counts (zero data loss).
- **AcademicEvent Count**: Exactly 0 rows.

### 9.4 Authenticated Live ERP Verification
- Next.js development server started with explicit operational database target (`DATABASE_URL="file:G:/rpihm-campusos/prisma/dev.db"`).
- Navigated to `http://localhost:3001/modules/calendar` under authenticated `SYSTEM_ADMIN` session.
- Result: Page rendered with HTTP 200, title "Events & Calendar | RPIHM CampusOS ERP". Zero `P2021` errors. Summary metrics displayed 0 scheduled events, 0 exam windows, 0 workshops/lectures, 0 campus holidays. `Schedule Event` button rendered. Screenshot archived.

---

## 10. Student & Faculty Portal Events Calendar Integration

### 10.1 Architecture and Pre-Inspection
Prior to this integration, neither the Student Portal (`/portal/student`) nor the Faculty Portal (`/portal/faculty`) contained calendar or event scheduling views. The central administrative calendar (`/modules/calendar`) was operational for institution administrators (`SYSTEM_ADMIN`, `ACADEMIC_ADMIN`, `CAMPUS_DIRECTOR`).

The self-service integration was architected to strictly reuse existing server-side DAL, domain services, and DTOs while delivering bespoke, responsive, read-only portal experiences tailored to students and teaching faculty.

### 10.2 Component & Layout Deliverables
1. **Shared Read-Only Portal Component (`src/components/modules/portal/PortalCalendarView.tsx`)**:
   - High-contrast, clean UI adhering to CampusOS design tokens.
   - Dual-mode viewing: **Month Grid** (with day selection and busy indicators) and **Upcoming Agenda** view (chronological event stream grouped by date).
   - Real-time client-side search, category filtering (`ALL`, `HOLIDAY`, `EXAMINATION`, `ACADEMIC_TERM`, `WORKSHOP`, `MASTERCLASS`, `CEREMONY`, `SPORTS_CULTURAL`), and audience badges.
   - Top summary KPI cards: Total Scheduled, Examination Windows, Workshops & Masterclasses, Institutional Holidays.
   - Read-only event detail modal integration (`EventDetailModal.tsx` enhanced with `readOnly?: boolean` prop that unconditionally suppresses editing, canceling, and deleting controls).
2. **Student Portal Integration (`src/components/modules/portal/StudentPortalView.tsx`)**:
   - Tab switcher expanded with `"calendar"` (`Events & Calendar`).
   - Dashboard Overview enhanced with an "Events & Academic Schedule" preview card displaying real-time calendar metrics and a 1-click tab switch action.
   - Portal calendar container rendered with student programme affiliation context.
3. **Faculty Portal Integration (`src/components/modules/portal/FacultyPortalView.tsx`)**:
   - Tab switcher expanded with `"calendar"` (`Events & Calendar`).
   - Dashboard Overview enhanced with an "Events & Master Schedule" preview card displaying real-time calendar metrics and a 1-click tab switch action.
   - Portal calendar container rendered with faculty department affiliation context.
4. **Navigation Integration (`src/components/layout/Sidebar.tsx`)**:
   - Registered `/portal/student?tab=calendar` in student portal navigation.
   - Registered `/portal/faculty?tab=calendar` in faculty portal navigation.

### 10.3 Authorization & Scoping Security Invariants
- **Fail-Closed Audience Scoping**:
  - `CalendarService.getEventsForActor` and `CalendarService.getEventByIdForActor` evaluate actor affiliations server-side.
  - Students resolve department membership via active programme enrolments.
  - Faculty members resolve department membership via staff department and active teaching course assignments.
  - `CAMPUS_WIDE` events are accessible across all authenticated roles.
  - `DEPARTMENT_SCOPED` events are strictly inaccessible to students and faculty belonging to other departments.
- **Status Filtering**:
  - Non-administrators (`STUDENT_VIEWER`, `FACULTY_MEMBER`) are strictly restricted to `PUBLISHED` events.
  - Inquiries for `DRAFT` or `CANCELLED` events by ID return `NOT_FOUND` to prevent metadata leakage.
- **Zero Write Capability**:
  - `createAcademicEventAction`, `updateAcademicEventAction`, `cancelAcademicEventAction`, and `deleteAcademicEventAction` strictly reject non-administrative roles with `FORBIDDEN_INSUFFICIENT_ROLE`.
  - Portal UI exposes zero creation or modification controls.
- **Server Action Protection**:
  - `getCalendarEventByIdAction(id)` exported in `src/lib/actions/calendar.ts`, backed by `CalendarService.getEventByIdForActor`.

### 10.4 Test Verification Results
Automated integration suite (`scripts/test_portal_calendar_integration.ts`) executed against isolated test environment:
- **Test Target**: `prisma/isolated_test.db`
- **Results**: 53 passed | 0 failed across 7 test suites:
  1. Student Audience Isolation & Department Filtering (11 tests passed)
  2. Faculty Audience Scoping & Teaching Assignment Scoping (9 tests passed)
  3. Direct Event Lookup ID Authorization (`getCalendarEventByIdAction`) (9 tests passed)
  4. Write Boundary & Role Restriction Enforcement (8 tests passed)
  5. Read-Only Detail Modal & Portal UI Contract (6 tests passed)
  6. Date Boundary & Half-Open Interval Persistence (5 tests passed)
  7. Regression & Unchanged Operational Database Invariance (5 tests passed)

### 10.5 Database Invariance
- **Operational Database (`prisma/dev.db`)**:
  - Pre-test size: 909,312 bytes | Pre-test SHA-256: `ec020b1821f40db8845bf6312fcd0f2fa6eb16e1a0f72ccdda73e38d8f1fde73`
  - Post-test size: 909,312 bytes | Post-test SHA-256: `ec020b1821f40db8845bf6312fcd0f2fa6eb16e1a0f72ccdda73e38d8f1fde73`
  - Invariance: 100% byte-for-byte identical.
- **Historical Baseline Backup (`prisma/dev.db.pre_notices_migration.bak`)**:
  - Pre-test size: 749,568 bytes | Pre-test SHA-256: `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26`
  - Post-test size: 749,568 bytes | Post-test SHA-256: `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26`
  - Invariance: 100% byte-for-byte identical.
