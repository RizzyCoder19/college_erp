/**
 * ============================================================================
 * CAMPUSOS ERP — MILESTONE 2B: ACADEMIC CALENDAR & EVENT SCHEDULING TEST SUITE
 * ============================================================================
 *
 * Verifies the 45+ acceptance criteria across:
 * 1. Authentication & Session Barriers (4 assertions)
 * 2. Authority & Role Boundaries (8 assertions)
 * 3. Strict Audience & Department Invariants (8 assertions)
 * 4. Half-Open Date Interval & Timezone Validation (10 assertions)
 * 5. Event Lifecycle & Cancellation Audit (8 assertions)
 * 6. Institutional Deletion Request Workflow Integration (4 assertions)
 * 7. Operational dev.db & Historical Backup Invariance (3 assertions)
 *
 * Target: prisma/isolated_test.db ONLY.
 * OPERATIONAL DATABASE (dev.db) IS 100% READ-ONLY AND BYTE-FOR-BYTE INVARIANT.
 */

process.env.DATABASE_URL = "file:G:/rpihm-campusos/prisma/isolated_test.db";
(process.env as Record<string, string | undefined>).NODE_ENV = "test";

import { PrismaClient } from "@prisma/client";
import crypto from "crypto";
import fs from "fs";
import { setTestSessionToken } from "../src/lib/auth/guards";
import {
  getCalendarEventsAction,
  createCalendarEventAction,
  updateCalendarEventAction,
  cancelCalendarEventAction,
  deleteCalendarEventAction,
} from "../src/lib/actions/calendar";
import {
  submitDeletionRequestAction,
  approveDeletionRequestAction,
} from "../src/lib/actions/deletionRequests";
import { CalendarService } from "../src/lib/services/calendarService";

const ISOLATED_DB_URL = "file:G:/rpihm-campusos/prisma/isolated_test.db";
const DEV_DB_PATH = "G:/rpihm-campusos/prisma/dev.db";
const BAK_DB_PATH = "G:/rpihm-campusos/prisma/dev.db.pre_notices_migration.bak";

const prisma = new PrismaClient({
  datasources: { db: { url: ISOLATED_DB_URL } },
});

// Capture baseline dev.db and backup fingerprints before test
const baselineDevDbBytes = fs.readFileSync(DEV_DB_PATH);
const baselineDevDbHash = crypto.createHash("sha256").update(baselineDevDbBytes).digest("hex");
const baselineDevDbSize = baselineDevDbBytes.length;

const baselineBakDbBytes = fs.readFileSync(BAK_DB_PATH);
const baselineBakDbHash = crypto.createHash("sha256").update(baselineBakDbBytes).digest("hex");
const baselineBakDbSize = baselineBakDbBytes.length;

let passed = 0;
let failed = 0;

function assert(condition: unknown, message: string) {
  if (Boolean(condition)) {
    passed++;
    console.log(`  ✓ PASS: ${message}`);
  } else {
    failed++;
    console.error(`  ✗ FAIL: ${message}`);
  }
}

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

async function createAuthenticatedSession(userId: string): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 24 * 3600 * 1000);

  await prisma.session.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
    },
  });
  return rawToken;
}

async function run() {
  console.log("=================================================================");
  console.log("CAMPUSOS ERP — MILESTONE 2B: ACADEMIC CALENDAR & EVENTS SUITE");
  console.log("TARGET: prisma/isolated_test.db (dev.db strictly invariant)");
  console.log(`dev.db baseline SHA-256: ${baselineDevDbHash} (${baselineDevDbSize} bytes)`);
  console.log("=================================================================\n");

  assert(
    Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.includes("isolated_test.db")),
    `Target database is strictly isolated_test.db (${process.env.DATABASE_URL})`
  );

  // Resolve actors
  const adminUser = await prisma.userAccount.findUnique({
    where: { email: "admin.local@sample.rpihm.ac.in" },
  });
  assert(adminUser !== null, "Resolved Principal (SYSTEM_ADMIN): admin.local@sample.rpihm.ac.in");

  const hodUser = await prisma.userAccount.findUnique({
    where: { email: "k.sharma@sample.rpihm.ac.in" },
  });
  assert(hodUser !== null, "Resolved HOD (ACADEMIC_ADMIN): k.sharma@sample.rpihm.ac.in");

  const facultyUser = await prisma.userAccount.findUnique({
    where: { email: "j.sahaya@sample.rpihm.ac.in" },
  });
  assert(facultyUser !== null, "Resolved Faculty (FACULTY_MEMBER): j.sahaya@sample.rpihm.ac.in");

  const studentUser = await prisma.userAccount.findUnique({
    where: { email: "khan.umar.26@rpihm.ac.in" },
  });
  assert(studentUser !== null, "Resolved Student (STUDENT_VIEWER): khan.umar.26@rpihm.ac.in");

  // Resolve institutional master data
  const academicYear = await prisma.academicYear.findFirst({
    where: { isCurrent: true },
  });
  assert(academicYear !== null, `Resolved active Academic Year: ${academicYear?.code}`);

  const academicTerm = await prisma.academicTerm.findFirst({
    where: { academicYearId: academicYear!.id },
  });
  assert(academicTerm !== null, `Resolved Academic Term: ${academicTerm?.name}`);

  const tcDept = await prisma.department.findUnique({ where: { code: "TC" } });
  const culDept = await prisma.department.findUnique({ where: { code: "CUL" } });
  assert(tcDept !== null && culDept !== null, `Resolved departments: TC (${tcDept?.id}), CUL (${culDept?.id})`);

  // Generate session tokens
  const adminToken = await createAuthenticatedSession(adminUser!.id);
  const hodToken = await createAuthenticatedSession(hodUser!.id);
  const facultyToken = await createAuthenticatedSession(facultyUser!.id);
  const studentToken = await createAuthenticatedSession(studentUser!.id);

  // --------------------------------------------------------------------------
  // SUITE 1: Authentication & Session Barriers (4 assertions)
  // --------------------------------------------------------------------------
  console.log("\n--- SUITE 1: Authentication & Session Barriers ---");
  setTestSessionToken(null);

  const unauthGet = await getCalendarEventsAction({
    windowStart: "2026-11-01T00:00:00.000Z",
    windowEnd: "2026-12-01T00:00:00.000Z",
  });
  assert(!unauthGet.success && unauthGet.code === "UNAUTHORIZED", "Unauthenticated getCalendarEventsAction rejected with UNAUTHORIZED");

  const unauthCreate = await createCalendarEventAction({
    academicYearId: academicYear!.id,
    targetAudience: "CAMPUS_WIDE",
    eventType: "INSTITUTIONAL_EVENT",
    title: "Unauth Event",
    startDate: "2026-11-25T10:00:00.000Z",
    endDate: "2026-11-25T12:00:00.000Z",
  });
  assert(!unauthCreate.success && unauthCreate.code === "UNAUTHORIZED", "Unauthenticated createCalendarEventAction rejected with UNAUTHORIZED");

  const unauthCancel = await cancelCalendarEventAction("some-id", "Valid reason");
  assert(!unauthCancel.success && unauthCancel.code === "UNAUTHORIZED", "Unauthenticated cancelCalendarEventAction rejected with UNAUTHORIZED");

  const unauthDelete = await deleteCalendarEventAction("some-id");
  assert(!unauthDelete.success && unauthDelete.code === "UNAUTHORIZED", "Unauthenticated deleteCalendarEventAction rejected with UNAUTHORIZED");

  // --------------------------------------------------------------------------
  // SUITE 2: Authority & Role Boundaries (8 assertions)
  // --------------------------------------------------------------------------
  console.log("\n--- SUITE 2: Authority & Role Boundaries ---");

  // Principal can create and publish event
  setTestSessionToken(adminToken);
  const principalCreate = await createCalendarEventAction({
    academicYearId: academicYear!.id,
    targetAudience: "CAMPUS_WIDE",
    eventType: "INSTITUTIONAL_EVENT",
    title: "Annual Convocation 2026",
    startDate: "2026-12-15T10:00:00.000+05:30",
    endDate: "2026-12-15T14:00:00.000+05:30",
    isAllDay: false,
    status: "PUBLISHED",
  });
  assert(principalCreate.success && principalCreate.data?.title === "Annual Convocation 2026", "Principal (SYSTEM_ADMIN) creates and publishes event directly");

  // HOD can create culinary workshop directly
  setTestSessionToken(hodToken);
  const hodCreate = await createCalendarEventAction({
    academicYearId: academicYear!.id,
    targetAudience: "DEPARTMENT_SCOPED",
    departmentId: culDept!.id,
    eventType: "CULINARY_WORKSHOP",
    title: "Masterclass: Classical French Pastry",
    startDate: "2026-12-18T09:00:00.000+05:30",
    endDate: "2026-12-18T13:00:00.000+05:30",
    isAllDay: false,
    status: "PUBLISHED",
  });
  assert(hodCreate.success && hodCreate.data?.eventType === "CULINARY_WORKSHOP", "HOD (ACADEMIC_ADMIN) creates and publishes culinary workshop directly");

  // HOD attempting direct permanent deletion is strictly rejected
  const hodDeleteAttempt = await deleteCalendarEventAction(hodCreate.data!.id);
  assert(
    !hodDeleteAttempt.success && hodDeleteAttempt.code === "FORBIDDEN_INSUFFICIENT_ROLE",
    "HOD direct permanent deletion attempt strictly rejected with FORBIDDEN_INSUFFICIENT_ROLE"
  );

  // Principal direct permanent deletion succeeds for eligible draft event
  setTestSessionToken(adminToken);
  const draftEvent = await createCalendarEventAction({
    academicYearId: academicYear!.id,
    targetAudience: "CAMPUS_WIDE",
    eventType: "SPORTS_CULTURAL",
    title: "Draft Event For Deletion",
    startDate: "2027-01-10T10:00:00.000+05:30",
    endDate: "2027-01-10T12:00:00.000+05:30",
    status: "DRAFT",
  });
  assert(draftEvent.success, "Principal creates draft event");

  const principalDelete = await deleteCalendarEventAction(draftEvent.data!.id);
  assert(principalDelete.success && principalDelete.data === true, "Principal direct permanent deletion succeeds for eligible draft event");

  // Student creation rejected
  setTestSessionToken(studentToken);
  const studentCreate = await createCalendarEventAction({
    academicYearId: academicYear!.id,
    targetAudience: "CAMPUS_WIDE",
    eventType: "SPORTS_CULTURAL",
    title: "Student Unauthorized Event",
    startDate: "2026-12-20T10:00:00.000+05:30",
    endDate: "2026-12-20T12:00:00.000+05:30",
  });
  assert(!studentCreate.success && studentCreate.code === "FORBIDDEN", "Student (STUDENT_VIEWER) event creation rejected with FORBIDDEN");

  // Faculty creation rejected
  setTestSessionToken(facultyToken);
  const facultyCreate = await createCalendarEventAction({
    academicYearId: academicYear!.id,
    targetAudience: "CAMPUS_WIDE",
    eventType: "GUEST_LECTURE",
    title: "Faculty Unauthorized Event",
    startDate: "2026-12-20T10:00:00.000+05:30",
    endDate: "2026-12-20T12:00:00.000+05:30",
  });
  assert(!facultyCreate.success && facultyCreate.code === "FORBIDDEN", "Faculty (FACULTY_MEMBER) event creation rejected with FORBIDDEN");

  // Non-admin cancel rejected
  const facultyCancel = await cancelCalendarEventAction(principalCreate.data!.id, "Unauthorized cancellation attempt");
  assert(!facultyCancel.success && facultyCancel.code === "FORBIDDEN", "Faculty cancellation attempt rejected with FORBIDDEN");

  // --------------------------------------------------------------------------
  // SUITE 3: Strict Audience & Department Invariants (8 assertions)
  // --------------------------------------------------------------------------
  console.log("\n--- SUITE 3: Strict Audience & Department Invariants ---");
  setTestSessionToken(adminToken);

  // CAMPUS_WIDE with non-null departmentId is rejected (fail-closed, no silent normalization)
  const invalidCampusWide = await createCalendarEventAction({
    academicYearId: academicYear!.id,
    targetAudience: "CAMPUS_WIDE",
    departmentId: tcDept!.id,
    eventType: "INSTITUTIONAL_EVENT",
    title: "Mismatched Campus Wide",
    startDate: "2026-12-22T10:00:00.000+05:30",
    endDate: "2026-12-22T12:00:00.000+05:30",
  });
  assert(
    !invalidCampusWide.success && invalidCampusWide.code === "INVALID_AUDIENCE_CONFIGURATION",
    "CAMPUS_WIDE with non-null departmentId strictly rejected with INVALID_AUDIENCE_CONFIGURATION"
  );

  // DEPARTMENT_SCOPED with null departmentId is rejected
  const invalidDeptScoped = await createCalendarEventAction({
    academicYearId: academicYear!.id,
    targetAudience: "DEPARTMENT_SCOPED",
    departmentId: null,
    eventType: "GUEST_LECTURE",
    title: "Missing Department Event",
    startDate: "2026-12-22T10:00:00.000+05:30",
    endDate: "2026-12-22T12:00:00.000+05:30",
  });
  assert(
    !invalidDeptScoped.success && invalidDeptScoped.code === "DEPARTMENT_REQUIRED_FOR_SCOPED_EVENT",
    "DEPARTMENT_SCOPED with null departmentId strictly rejected with DEPARTMENT_REQUIRED_FOR_SCOPED_EVENT"
  );

  // Unknown audience type fails closed
  const unknownAudience = await createCalendarEventAction({
    academicYearId: academicYear!.id,
    targetAudience: "STUDENTS_ONLY" as any,
    eventType: "GUEST_LECTURE",
    title: "Unknown Audience Event",
    startDate: "2026-12-22T10:00:00.000+05:30",
    endDate: "2026-12-22T12:00:00.000+05:30",
  });
  assert(
    !unknownAudience.success && unknownAudience.code === "INVALID_AUDIENCE_TYPE",
    "Unknown audience type fails closed with INVALID_AUDIENCE_TYPE"
  );

  // Create TC-scoped event for visibility tests
  const tcEvent = await createCalendarEventAction({
    academicYearId: academicYear!.id,
    targetAudience: "DEPARTMENT_SCOPED",
    departmentId: tcDept!.id,
    eventType: "GUEST_LECTURE",
    title: "AI Ethics & Algorithmic Governance",
    startDate: "2026-12-23T10:00:00.000+05:30",
    endDate: "2026-12-23T12:00:00.000+05:30",
    status: "PUBLISHED",
  });
  assert(tcEvent.success, "Created TC-scoped event for audience visibility checks");

  // Faculty visibility: receives campus-wide and own-department (TC)
  setTestSessionToken(facultyToken);
  const facultyEvents = await getCalendarEventsAction({
    windowStart: "2026-12-01T00:00:00.000Z",
    windowEnd: "2026-12-31T23:59:59.000Z",
  });
  assert(facultyEvents.success, "Faculty retrieves calendar events");
  const facultyEventIds = (facultyEvents.data || []).map((e) => e.id);
  assert(facultyEventIds.includes(principalCreate.data!.id), "Faculty feed includes published CAMPUS_WIDE event (Convocation)");
  assert(facultyEventIds.includes(tcEvent.data!.id), "Faculty feed includes published own-department (TC) event");
  assert(!facultyEventIds.includes(hodCreate.data!.id), "Faculty feed EXCLUDES other-department (Culinary) event");

  // Student visibility: receives campus-wide and enrolled-department (TC)
  setTestSessionToken(studentToken);
  const studentEvents = await getCalendarEventsAction({
    windowStart: "2026-12-01T00:00:00.000Z",
    windowEnd: "2026-12-31T23:59:59.000Z",
  });
  const studentEventIds = (studentEvents.data || []).map((e) => e.id);
  assert(studentEventIds.includes(principalCreate.data!.id), "Student feed includes published CAMPUS_WIDE event");
  assert(studentEventIds.includes(tcEvent.data!.id), "Student feed includes enrolled department (TC) event");

  // --------------------------------------------------------------------------
  // SUITE 4: Half-Open Date Interval & Timezone Validation (10 assertions)
  // --------------------------------------------------------------------------
  console.log("\n--- SUITE 4: Half-Open Date Interval & Timezone Validation ---");
  setTestSessionToken(adminToken);

  // Negative interval rejected
  const negativeInterval = await createCalendarEventAction({
    academicYearId: academicYear!.id,
    targetAudience: "CAMPUS_WIDE",
    eventType: "INSTITUTIONAL_EVENT",
    title: "Negative Interval Event",
    startDate: "2026-12-25T14:00:00.000+05:30",
    endDate: "2026-12-25T10:00:00.000+05:30",
    isAllDay: false,
  });
  assert(
    !negativeInterval.success && negativeInterval.code === "INVALID_DATE_INTERVAL",
    "Negative duration interval strictly rejected with INVALID_DATE_INTERVAL"
  );

  // Single-day all-day event: [2026-12-25, 2026-12-26 midnight IST) = 24 hours
  const singleAllDay = await createCalendarEventAction({
    academicYearId: academicYear!.id,
    targetAudience: "CAMPUS_WIDE",
    eventType: "HOLIDAY",
    title: "Christmas Holiday",
    startDate: "2026-12-25",
    endDate: "2026-12-25",
    isAllDay: true,
    status: "PUBLISHED",
  });
  assert(singleAllDay.success, "Single-day all-day holiday created");
  const singleStart = new Date(singleAllDay.data!.startDate);
  const singleEnd = new Date(singleAllDay.data!.endDate);
  const singleDurationHours = (singleEnd.getTime() - singleStart.getTime()) / (1000 * 60 * 60);
  assert(singleDurationHours === 24, `Single-day all-day event validates exact 24-hour duration (${singleDurationHours}h)`);

  // Multi-day all-day event (3 days: Dec 28 to Dec 30): [2026-12-28, 2026-12-31 midnight IST) = 72 hours
  const multiAllDay = await createCalendarEventAction({
    academicYearId: academicYear!.id,
    targetAudience: "CAMPUS_WIDE",
    eventType: "ACADEMIC_TERM",
    title: "Semester Term Break",
    startDate: "2026-12-28",
    endDate: "2026-12-30",
    isAllDay: true,
    status: "PUBLISHED",
  });
  assert(multiAllDay.success, "Multi-day all-day term break created");
  const multiStart = new Date(multiAllDay.data!.startDate);
  const multiEnd = new Date(multiAllDay.data!.endDate);
  const multiDurationHours = (multiEnd.getTime() - multiStart.getTime()) / (1000 * 60 * 60);
  assert(multiDurationHours === 72, `Multi-day all-day event (3 days) validates exact 72-hour duration (${multiDurationHours}h)`);

  // Format final occupied day in Asia/Kolkata
  const finalOccupiedDay = CalendarService.formatFinalOccupiedDayIST(multiEnd);
  assert(finalOccupiedDay.includes("30") && finalOccupiedDay.includes("Dec"), `Format final occupied day (T_end - 1ms) displays Dec 30 (${finalOccupiedDay})`);

  // Overlap queries on half-open interval [W_start, W_end)
  // Window covering exactly Dec 28 intersects
  const overlapDec28 = await getCalendarEventsAction({
    windowStart: "2026-12-28T00:00:00.000+05:30",
    windowEnd: "2026-12-28T23:59:59.000+05:30",
  });
  const hasDec28 = (overlapDec28.data || []).some((e) => e.id === multiAllDay.data!.id);
  assert(hasDec28, "Window on Dec 28 intersects multi-day event");

  // Window covering Dec 30 (last day) intersects
  const overlapDec30 = await getCalendarEventsAction({
    windowStart: "2026-12-30T00:00:00.000+05:30",
    windowEnd: "2026-12-30T23:59:59.000+05:30",
  });
  const hasDec30 = (overlapDec30.data || []).some((e) => e.id === multiAllDay.data!.id);
  assert(hasDec30, "Window on Dec 30 (final occupied day) intersects multi-day event");

  // Window starting Dec 31 midnight IST (exclusive end boundary) does NOT intersect
  const overlapDec31 = await getCalendarEventsAction({
    windowStart: "2026-12-31T00:00:00.000+05:30",
    windowEnd: "2026-12-31T23:59:59.000+05:30",
  });
  const hasDec31 = (overlapDec31.data || []).some((e) => e.id === multiAllDay.data!.id);
  assert(!hasDec31, "Window on Dec 31 (exclusive end boundary) correctly excludes multi-day event");

  // Stored timestamp matches expected UTC representation of IST midnight (18:30 UTC previous day)
  const multiStartIso = multiStart.toISOString();
  assert(multiStartIso.includes("T18:30:00.000Z"), `Stored UTC timestamp matches expected IST midnight offset (${multiStartIso})`);

  // Timed event with valid same-day hours succeeds
  const timedEvent = await createCalendarEventAction({
    academicYearId: academicYear!.id,
    targetAudience: "CAMPUS_WIDE",
    eventType: "GUEST_LECTURE",
    title: "Hospitality Industry Keynote",
    startDate: "2026-12-29T10:00:00.000+05:30",
    endDate: "2026-12-29T12:00:00.000+05:30",
    isAllDay: false,
    status: "PUBLISHED",
  });
  assert(timedEvent.success, "Same-day timed event with valid interval (10:00 < 12:00) succeeds");

  // --------------------------------------------------------------------------
  // SUITE 4B: Date-Offset Consistency & Create/Edit Lifecycle (Cases A-F)
  // --------------------------------------------------------------------------
  console.log("\n--- SUITE 4B: Date-Offset Consistency & Create/Edit Lifecycle (Cases A-F) ---");
  setTestSessionToken(adminToken);

  // Helper to test if an event intersects a specific calendar day in IST
  const eventOccupiesDay = (event: { startDate: Date | string; endDate: Date | string }, dateStr: string): boolean => {
    const dayStartIso = `${dateStr}T00:00:00+05:30`;
    const [y, m, d] = dateStr.split("-").map(Number);
    const next = new Date(Date.UTC(y, m - 1, d + 1));
    const nextStr = `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}-${String(next.getUTCDate()).padStart(2, "0")}`;
    const dayEndIso = `${nextStr}T00:00:00+05:30`;

    const eventStart = new Date(event.startDate).getTime();
    const eventEnd = new Date(event.endDate).getTime();
    const cellStart = new Date(dayStartIso).getTime();
    const cellEnd = new Date(dayEndIso).getTime();

    return cellStart < eventEnd && cellEnd > eventStart;
  };

  // Helper simulating the form's conversion from persisted exclusive end to form inclusive end
  const getFormInclusiveEnd = (exclusiveEndDate: Date | string): string => {
    const d = new Date(exclusiveEndDate);
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
    const [y, m, dNum] = parts.split("-").map(Number);
    const prev = new Date(Date.UTC(y, m - 1, dNum - 1));
    const py = prev.getUTCFullYear();
    const pm = String(prev.getUTCMonth() + 1).padStart(2, "0");
    const pd = String(prev.getUTCDate()).padStart(2, "0");
    return `${py}-${pm}-${pd}`;
  };

  // Case A — Single-day holiday (29 November 2026)
  const caseA = await createCalendarEventAction({
    academicYearId: academicYear!.id,
    targetAudience: "CAMPUS_WIDE",
    eventType: "HOLIDAY",
    title: "Constitution Day Observation",
    startDate: "2026-11-29T00:00:00+05:30",
    endDate: "2026-11-29T00:00:00+05:30",
    isAllDay: true,
    status: "PUBLISHED",
  });
  assert(caseA.success, "Case A: Single-day holiday created for 29 Nov 2026");
  assert(eventOccupiesDay(caseA.data!, "2026-11-29"), "Case A: 29 Nov 2026 is occupied");
  assert(!eventOccupiesDay(caseA.data!, "2026-11-30"), "Case A: 30 Nov 2026 is strictly NOT occupied");
  assert(new Date(caseA.data!.endDate).toISOString() === "2026-11-29T18:30:00.000Z", "Case A: Persisted exclusive end matches 2026-11-29T18:30:00.000Z (Nov 30 midnight IST)");

  // Case B — Edit existing holiday (reopen Case A without changing dates)
  const formInclusiveEndCaseA = getFormInclusiveEnd(caseA.data!.endDate);
  assert(formInclusiveEndCaseA === "2026-11-29", `Case B: Reopened form displays inclusive end date as 29 Nov (${formInclusiveEndCaseA})`);
  const caseB = await updateCalendarEventAction(caseA.data!.id, {
    title: "Constitution Day Observation (Confirmed)",
    startDate: "2026-11-29T00:00:00+05:30",
    endDate: "2026-11-29T00:00:00+05:30",
    isAllDay: true,
  });
  assert(caseB.success, "Case B: Saved without changing dates succeeds");
  assert(eventOccupiesDay(caseB.data!, "2026-11-29"), "Case B: Still occupies 29 Nov 2026");
  assert(!eventOccupiesDay(caseB.data!, "2026-11-30"), "Case B: Still strictly excludes 30 Nov 2026 (zero double-conversion)");

  // Case C — Change date from 29 Nov to 30 Nov
  const caseC = await updateCalendarEventAction(caseA.data!.id, {
    startDate: "2026-11-30T00:00:00+05:30",
    endDate: "2026-11-30T00:00:00+05:30",
    isAllDay: true,
  });
  assert(caseC.success, "Case C: Updated holiday to 30 Nov 2026");
  assert(!eventOccupiesDay(caseC.data!, "2026-11-29"), "Case C: 29 Nov is no longer occupied");
  assert(eventOccupiesDay(caseC.data!, "2026-11-30"), "Case C: 30 Nov is now occupied");
  assert(!eventOccupiesDay(caseC.data!, "2026-12-01"), "Case C: 01 Dec is strictly NOT occupied");

  // Case D — Multi-day event (29 Nov through 2 Dec inclusive = 4 occupied dates)
  const caseD = await createCalendarEventAction({
    academicYearId: academicYear!.id,
    targetAudience: "CAMPUS_WIDE",
    eventType: "ACADEMIC_TERM",
    title: "Culinary Leadership Summit",
    startDate: "2026-11-29T00:00:00+05:30",
    endDate: "2026-12-02T00:00:00+05:30",
    isAllDay: true,
    status: "PUBLISHED",
  });
  assert(caseD.success, "Case D: Multi-day event created (29 Nov through 02 Dec)");
  assert(eventOccupiesDay(caseD.data!, "2026-11-29"), "Case D: 29 Nov occupied");
  assert(eventOccupiesDay(caseD.data!, "2026-11-30"), "Case D: 30 Nov occupied");
  assert(eventOccupiesDay(caseD.data!, "2026-12-01"), "Case D: 01 Dec occupied");
  assert(eventOccupiesDay(caseD.data!, "2026-12-02"), "Case D: 02 Dec occupied");
  assert(!eventOccupiesDay(caseD.data!, "2026-12-03"), "Case D: 03 Dec strictly excluded (half-open boundary)");
  const formInclusiveEndCaseD = getFormInclusiveEnd(caseD.data!.endDate);
  assert(formInclusiveEndCaseD === "2026-12-02", `Case D: Form inclusive end displays 02 Dec (${formInclusiveEndCaseD})`);

  // Case E — All-day toggle
  // Switch caseD to timed (10:00 to 14:00 on Nov 29)
  const caseETimed = await updateCalendarEventAction(caseD.data!.id, {
    startDate: "2026-11-29T10:00:00+05:30",
    endDate: "2026-11-29T14:00:00+05:30",
    isAllDay: false,
  });
  assert(caseETimed.success, "Case E: Switched event to timed");
  assert(caseETimed.data!.isAllDay === false, "Case E: isAllDay is false");
  const timedHours = (new Date(caseETimed.data!.endDate).getTime() - new Date(caseETimed.data!.startDate).getTime()) / (1000 * 60 * 60);
  assert(timedHours === 4, `Case E: Timed duration is exactly 4 hours (${timedHours}h)`);

  // Switch back to all-day on Nov 29
  const caseEAllDay = await updateCalendarEventAction(caseD.data!.id, {
    startDate: "2026-11-29T00:00:00+05:30",
    endDate: "2026-11-29T00:00:00+05:30",
    isAllDay: true,
  });
  assert(caseEAllDay.success, "Case E: Switched back to all-day");
  assert(caseEAllDay.data!.isAllDay === true, "Case E: isAllDay is true");
  const allDayHours = (new Date(caseEAllDay.data!.endDate).getTime() - new Date(caseEAllDay.data!.startDate).getTime()) / (1000 * 60 * 60);
  assert(allDayHours === 24, `Case E: All-day duration normalized back to 24 hours (${allDayHours}h)`);
  assert(eventOccupiesDay(caseEAllDay.data!, "2026-11-29"), "Case E: Occupies 29 Nov");
  assert(!eventOccupiesDay(caseEAllDay.data!, "2026-11-30"), "Case E: Excludes 30 Nov");

  // Case F — Month and year boundaries
  // 1-day event on final day of month: 30 Nov 2026
  const caseFMonthEnd = await createCalendarEventAction({
    academicYearId: academicYear!.id,
    targetAudience: "CAMPUS_WIDE",
    eventType: "HOLIDAY",
    title: "End of Month Audit Day",
    startDate: "2026-11-30T00:00:00+05:30",
    endDate: "2026-11-30T00:00:00+05:30",
    isAllDay: true,
    status: "PUBLISHED",
  });
  assert(caseFMonthEnd.success, "Case F1: Event on month-end 30 Nov created");
  assert(eventOccupiesDay(caseFMonthEnd.data!, "2026-11-30"), "Case F1: 30 Nov is occupied");
  assert(!eventOccupiesDay(caseFMonthEnd.data!, "2026-12-01"), "Case F1: 01 Dec is strictly excluded");

  // 1-day event on 31 Dec 2026 (year rollover boundary)
  const caseFYearEnd = await createCalendarEventAction({
    academicYearId: academicYear!.id,
    targetAudience: "CAMPUS_WIDE",
    eventType: "HOLIDAY",
    title: "New Year Eve Holiday",
    startDate: "2026-12-31T00:00:00+05:30",
    endDate: "2026-12-31T00:00:00+05:30",
    isAllDay: true,
    status: "PUBLISHED",
  });
  assert(caseFYearEnd.success, "Case F2: Event on year-end 31 Dec created");
  assert(eventOccupiesDay(caseFYearEnd.data!, "2026-12-31"), "Case F2: 31 Dec is occupied");
  assert(!eventOccupiesDay(caseFYearEnd.data!, "2027-01-01"), "Case F2: 01 Jan 2027 is strictly excluded");

  // Leap-year boundary: 29 Feb 2028 (2028 is a leap year)
  const caseFLeap = await createCalendarEventAction({
    academicYearId: academicYear!.id,
    targetAudience: "CAMPUS_WIDE",
    eventType: "HOLIDAY",
    title: "Leap Day Special Seminar",
    startDate: "2028-02-29T00:00:00+05:30",
    endDate: "2028-02-29T00:00:00+05:30",
    isAllDay: true,
    status: "PUBLISHED",
  });
  assert(caseFLeap.success, "Case F3: Event on leap day 29 Feb 2028 created");
  assert(eventOccupiesDay(caseFLeap.data!, "2028-02-29"), "Case F3: 29 Feb 2028 is occupied");
  assert(!eventOccupiesDay(caseFLeap.data!, "2028-03-01"), "Case F3: 01 Mar 2028 is strictly excluded");

  // Non-leap year boundary: 28 Feb 2027
  const caseFNonLeap = await createCalendarEventAction({
    academicYearId: academicYear!.id,
    targetAudience: "CAMPUS_WIDE",
    eventType: "HOLIDAY",
    title: "Winter Term Closing",
    startDate: "2027-02-28T00:00:00+05:30",
    endDate: "2027-02-28T00:00:00+05:30",
    isAllDay: true,
    status: "PUBLISHED",
  });
  assert(caseFNonLeap.success, "Case F4: Event on non-leap 28 Feb 2027 created");
  assert(eventOccupiesDay(caseFNonLeap.data!, "2027-02-28"), "Case F4: 28 Feb 2027 is occupied");
  assert(!eventOccupiesDay(caseFNonLeap.data!, "2027-03-01"), "Case F4: 01 Mar 2027 is strictly excluded");

  // --------------------------------------------------------------------------
  // SUITE 5: Event Lifecycle & Cancellation Audit (8 assertions)
  // --------------------------------------------------------------------------
  console.log("\n--- SUITE 5: Event Lifecycle & Cancellation Audit ---");
  setTestSessionToken(adminToken);

  // Draft event creation
  const draftItem = await createCalendarEventAction({
    academicYearId: academicYear!.id,
    targetAudience: "CAMPUS_WIDE",
    eventType: "INSTITUTIONAL_EVENT",
    title: "Draft Annual Sports Meet",
    startDate: "2027-01-20T09:00:00.000+05:30",
    endDate: "2027-01-20T17:00:00.000+05:30",
    status: "DRAFT",
  });
  assert(draftItem.success && draftItem.data?.status === "DRAFT", "Draft event created with status DRAFT");

  // Non-admin query excludes DRAFT
  setTestSessionToken(studentToken);
  const studentJanEvents = await getCalendarEventsAction({
    windowStart: "2027-01-01T00:00:00.000Z",
    windowEnd: "2027-01-31T23:59:59.000Z",
  });
  const hasDraft = (studentJanEvents.data || []).some((e) => e.id === draftItem.data!.id);
  assert(!hasDraft, "Student query strictly excludes DRAFT events");

  // Admin query includes DRAFT
  setTestSessionToken(adminToken);
  const adminJanEvents = await getCalendarEventsAction({
    windowStart: "2027-01-01T00:00:00.000Z",
    windowEnd: "2027-01-31T23:59:59.000Z",
  });
  const adminHasDraft = (adminJanEvents.data || []).some((e) => e.id === draftItem.data!.id);
  assert(adminHasDraft, "Admin query includes DRAFT events in administrative workspace");

  // Transition DRAFT to PUBLISHED
  const publishUpdate = await updateCalendarEventAction(draftItem.data!.id, {
    status: "PUBLISHED",
  });
  assert(publishUpdate.success && publishUpdate.data?.status === "PUBLISHED", "Transitioning DRAFT to PUBLISHED succeeds");

  // Cancelling without reason fails
  const cancelNoReason = await cancelCalendarEventAction(draftItem.data!.id, "");
  assert(!cancelNoReason.success && cancelNoReason.code === "REASON_REQUIRED", "Cancelling event without reason fails with REASON_REQUIRED");

  // Cancelling with short reason fails
  const cancelShortReason = await cancelCalendarEventAction(draftItem.data!.id, "bad");
  assert(!cancelShortReason.success && cancelShortReason.code === "REASON_REQUIRED", "Cancelling with reason < 5 characters fails with REASON_REQUIRED");

  // Cancelling with valid reason succeeds
  const cancelValid = await cancelCalendarEventAction(
    draftItem.data!.id,
    "Postponed due to University semester exam clash"
  );
  assert(
    cancelValid.success && cancelValid.data?.status === "CANCELLED",
    "Cancelling with valid reason sets status: CANCELLED and records audit reason"
  );
  assert(
    cancelValid.data?.cancelledById === adminUser!.id && cancelValid.data?.cancelledAt !== null,
    "Cancellation records cancelledById and cancelledAt timestamp attribution"
  );

  // --------------------------------------------------------------------------
  // SUITE 6: Institutional Deletion Request Workflow Integration (4 assertions)
  // --------------------------------------------------------------------------
  console.log("\n--- SUITE 6: Institutional Deletion Request Workflow Integration ---");

  // HOD submits deletion request for CANCELLED event
  setTestSessionToken(hodToken);
  const delReq = await submitDeletionRequestAction({
    entityType: "ACADEMIC_EVENT",
    targetRecordId: draftItem.data!.id,
    reason: "Erronously scheduled sports meet cancelled and no longer needed in planning.",
  });
  assert(delReq.success && delReq.data?.entityType === "ACADEMIC_EVENT", "HOD submits deletion request for ACADEMIC_EVENT");

  // HOD approval attempt rejected
  const hodSelfApprove = await approveDeletionRequestAction(delReq.data!.id, "Self approving");
  assert(
    !hodSelfApprove.success && hodSelfApprove.code === "FORBIDDEN",
    "HOD approval attempt strictly rejected (FORBIDDEN / 403 - Only Principal authorized)"
  );

  // Principal self-approval prevention (SYSTEM_ADMIN cannot approve request they authored)
  setTestSessionToken(adminToken);
  const principalReq = await submitDeletionRequestAction({
    entityType: "ACADEMIC_EVENT",
    targetRecordId: timedEvent.data!.id,
    reason: "Principal submitted deletion request for test",
  });
  assert(principalReq.success, "Principal submitted deletion request");
  const principalSelfApprove = await approveDeletionRequestAction(principalReq.data!.id, "Approving own request");
  assert(
    !principalSelfApprove.success && principalSelfApprove.code === "SELF_APPROVAL_FORBIDDEN",
    "Principal self-approval strictly rejected with SELF_APPROVAL_FORBIDDEN"
  );

  // Approval of historical event that already occurred is rejected due to retention
  // Create past event
  setTestSessionToken(adminToken);
  const pastEvent = await prisma.academicEvent.create({
    data: {
      academicYearId: academicYear!.id,
      targetAudience: "CAMPUS_WIDE",
      eventType: "INSTITUTIONAL_EVENT",
      title: "Past Historic Convocation 2025",
      startDate: new Date("2025-10-15T10:00:00.000Z"),
      endDate: new Date("2025-10-15T14:00:00.000Z"),
      status: "PUBLISHED",
      createdById: adminUser!.id,
    },
  });

  setTestSessionToken(hodToken);
  const pastDelReq = await submitDeletionRequestAction({
    entityType: "ACADEMIC_EVENT",
    targetRecordId: pastEvent.id,
    reason: "Attempting to delete past event",
  });
  assert(!pastDelReq.success && pastDelReq.code === "TARGET_HAS_HISTORICAL_RECORDS", "Deletion request for past occurred event blocked at submission by retention check");

  // Principal approves eligible request, executing underlying deletion
  setTestSessionToken(adminToken);
  const principalApprove = await approveDeletionRequestAction(
    delReq.data!.id,
    "Approved: cancelled pre-term placeholder removed"
  );
  assert(
    principalApprove.success && principalApprove.data?.status === "APPROVED" && principalApprove.data?.executionSuccess === true,
    "Principal approves eligible ACADEMIC_EVENT deletion request, executing underlying CalendarRepository.deleteEvent"
  );

  // --------------------------------------------------------------------------
  // SUITE 7: Operational Database & Backup Invariance (3 assertions)
  // --------------------------------------------------------------------------
  console.log("\n--- SUITE 7: Operational DB & Backup Invariance ---");

  const postDevDbBytes = fs.readFileSync(DEV_DB_PATH);
  const postDevDbHash = crypto.createHash("sha256").update(postDevDbBytes).digest("hex");
  const postDevDbSize = postDevDbBytes.length;

  assert(postDevDbSize === baselineDevDbSize, `dev.db size invariant (Pre: ${baselineDevDbSize} B, Post: ${postDevDbSize} B)`);
  assert(postDevDbHash === baselineDevDbHash, `dev.db SHA-256 hash invariant (${postDevDbHash})`);

  const postBakDbBytes = fs.readFileSync(BAK_DB_PATH);
  const postBakDbHash = crypto.createHash("sha256").update(postBakDbBytes).digest("hex");
  assert(postBakDbHash === baselineBakDbHash, `Historical backup SHA-256 hash invariant (${postBakDbHash})`);

  console.log("\n=================================================================");
  console.log(`ACADEMIC CALENDAR SUITE SUMMARY: ${passed} PASSED | ${failed} FAILED`);
  console.log("=================================================================\n");

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

run()
  .catch((err) => {
    console.error("Test execution failed with unhandled error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
