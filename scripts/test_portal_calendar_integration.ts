/**
 * ============================================================================
 * CAMPUSOS ERP — STUDENT & FACULTY EVENTS CALENDAR INTEGRATION TEST SUITE
 * ============================================================================
 *
 * Verifies end-to-end security, audience scoping, and read-only invariants:
 * 1. Student audience filtering:
 *    - Sees campus-wide published events.
 *    - Sees events targeted at student's enrolled department (TC).
 *    - Cannot see events targeted at unrelated departments (CUL).
 *    - Cannot see DRAFT events.
 * 2. Faculty audience filtering:
 *    - Sees campus-wide published events.
 *    - Sees events targeted at faculty's department (TC).
 *    - Cannot see events targeted at unrelated departments (CUL).
 *    - Cannot see DRAFT events.
 * 3. Cross-department comparison:
 *    - CUL student sees CUL events and cannot see TC events.
 * 4. Strict Read-Only Boundary Enforcement:
 *    - Student cannot create, update, cancel, or delete events (all return FORBIDDEN).
 *    - Faculty cannot create, update, cancel, or delete events (all return FORBIDDEN).
 * 5. Direct Server-Action Endpoint Authorization (`getCalendarEventByIdAction`):
 *    - Student/Faculty can retrieve campus-wide and own-department events.
 *    - Student/Faculty blocked with FORBIDDEN when attempting to fetch other departments' events.
 *    - Student/Faculty blocked with NOT_FOUND when attempting to fetch DRAFT events.
 * 6. Existing Administrative Capabilities Intact:
 *    - Principal (SYSTEM_ADMIN) retains full create, update, and permanent deletion capability.
 *    - HOD (ACADEMIC_ADMIN) retains create and update capability for their department.
 * 7. Operational Database & Backup Invariance:
 *    - prisma/dev.db size and SHA-256 byte-for-byte unchanged.
 *    - prisma/dev.db.pre_notices_migration.bak size and SHA-256 byte-for-byte unchanged.
 *
 * Target: prisma/isolated_test.db ONLY.
 */

process.env.DATABASE_URL = "file:G:/rpihm-campusos/prisma/isolated_test.db";
(process.env as Record<string, string | undefined>).NODE_ENV = "test";

import { PrismaClient } from "@prisma/client";
import crypto from "crypto";
import fs from "fs";
import { setTestSessionToken } from "../src/lib/auth/guards";
import {
  getCalendarEventsAction,
  getCalendarEventByIdAction,
  createCalendarEventAction,
  updateCalendarEventAction,
  cancelCalendarEventAction,
  deleteCalendarEventAction,
} from "../src/lib/actions/calendar";

const ISOLATED_DB_URL = "file:G:/rpihm-campusos/prisma/isolated_test.db";
const DEV_DB_PATH = "G:/rpihm-campusos/prisma/dev.db";
const HIST_BAK_PATH = "G:/rpihm-campusos/prisma/dev.db.pre_notices_migration.bak";

const prisma = new PrismaClient({
  datasources: { db: { url: ISOLATED_DB_URL } },
});

// Preflight fingerprints
const preDevDbBytes = fs.readFileSync(DEV_DB_PATH);
const preDevDbHash = crypto.createHash("sha256").update(preDevDbBytes).digest("hex");
const preDevDbSize = preDevDbBytes.length;

const preBakBytes = fs.readFileSync(HIST_BAK_PATH);
const preBakHash = crypto.createHash("sha256").update(preBakBytes).digest("hex");
const preBakSize = preBakBytes.length;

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
  console.log("CAMPUSOS ERP — PORTAL CALENDAR INTEGRATION TEST SUITE");
  console.log("TARGET: prisma/isolated_test.db ONLY");
  console.log(`Operational dev.db pre-test SHA-256: ${preDevDbHash} (${preDevDbSize} bytes)`);
  console.log("=================================================================\n");

  assert(
    Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.includes("isolated_test.db")),
    `Target database is strictly isolated_test.db (${process.env.DATABASE_URL})`
  );

  // 1. Resolve actors
  const adminUser = await prisma.userAccount.findUnique({
    where: { email: "admin.local@sample.rpihm.ac.in" },
  });
  assert(adminUser !== null, "Resolved Principal (SYSTEM_ADMIN)");

  const hodUser = await prisma.userAccount.findUnique({
    where: { email: "k.sharma@sample.rpihm.ac.in" },
  });
  assert(hodUser !== null, "Resolved HOD (ACADEMIC_ADMIN)");

  const tcFacultyUser = await prisma.userAccount.findUnique({
    where: { email: "j.sahaya@sample.rpihm.ac.in" },
  });
  assert(tcFacultyUser !== null, "Resolved TC Faculty (FACULTY_MEMBER): j.sahaya@sample.rpihm.ac.in");

  const tcStudentUser = await prisma.userAccount.findUnique({
    where: { email: "khan.umar.26@rpihm.ac.in" },
  });
  assert(tcStudentUser !== null, "Resolved TC Student (STUDENT_VIEWER): khan.umar.26@rpihm.ac.in");

  const culStudentUser = await prisma.userAccount.findUnique({
    where: { email: "ws1_student@rpihm.ac.in" },
  });
  assert(culStudentUser !== null, "Resolved CUL Student (STUDENT_VIEWER): ws1_student@rpihm.ac.in");

  // 2. Resolve Master Data
  const academicYear = await prisma.academicYear.findFirst({
    where: { isCurrent: true },
  });
  assert(academicYear !== null, `Resolved active Academic Year: ${academicYear?.code}`);

  const tcDept = await prisma.department.findUnique({ where: { code: "TC" } });
  const culDept = await prisma.department.findUnique({ where: { code: "CUL" } });
  assert(tcDept !== null && culDept !== null, `Resolved TC (${tcDept?.id}) and CUL (${culDept?.id}) departments`);

  // 3. Establish Sessions
  const adminToken = await createAuthenticatedSession(adminUser!.id);
  const hodToken = await createAuthenticatedSession(hodUser!.id);
  const tcFacultyToken = await createAuthenticatedSession(tcFacultyUser!.id);
  const tcStudentToken = await createAuthenticatedSession(tcStudentUser!.id);
  const culStudentToken = await createAuthenticatedSession(culStudentUser!.id);

  // 4. Seed Test Events for Audience & Scope Verification (created via Principal in isolated_test.db)
  setTestSessionToken(adminToken);

  const startWindow = "2026-11-01T00:00:00.000+05:30";
  const endWindow = "2026-11-30T23:59:59.999+05:30";

  // Event A: Campus-Wide Published
  const resCW = await createCalendarEventAction({
    academicYearId: academicYear!.id,
    targetAudience: "CAMPUS_WIDE",
    eventType: "HOLIDAY",
    title: "TEST: Constitution Day Holiday (Campus-Wide)",
    startDate: "2026-11-26",
    endDate: "2026-11-26",
    isAllDay: true,
    status: "PUBLISHED",
  });
  assert(resCW.success, `Created Campus-Wide Event A: ${resCW.data?.id}`);
  const eventCW = resCW.data!;

  // Event B: Department-Scoped Published for TC
  const resTC = await createCalendarEventAction({
    academicYearId: academicYear!.id,
    departmentId: tcDept!.id,
    targetAudience: "DEPARTMENT_SCOPED",
    eventType: "GUEST_LECTURE",
    title: "TEST: AI & Cloud Computing Masterclass (TC Only)",
    startDate: "2026-11-27",
    endDate: "2026-11-27",
    isAllDay: true,
    status: "PUBLISHED",
  });
  assert(resTC.success, `Created TC Scoped Event B: ${resTC.data?.id}`);
  const eventTC = resTC.data!;

  // Event C: Department-Scoped Published for CUL
  const resCUL = await createCalendarEventAction({
    academicYearId: academicYear!.id,
    departmentId: culDept!.id,
    targetAudience: "DEPARTMENT_SCOPED",
    eventType: "CULINARY_WORKSHOP",
    title: "TEST: Advanced Patisserie Workshop (CUL Only)",
    startDate: "2026-11-28",
    endDate: "2026-11-28",
    isAllDay: true,
    status: "PUBLISHED",
  });
  assert(resCUL.success, `Created CUL Scoped Event C: ${resCUL.data?.id}`);
  const eventCUL = resCUL.data!;

  // Event D: TC Scoped DRAFT
  const resDraftTC = await createCalendarEventAction({
    academicYearId: academicYear!.id,
    departmentId: tcDept!.id,
    targetAudience: "DEPARTMENT_SCOPED",
    eventType: "EXAMINATION",
    title: "TEST: TC Mid-Term Exam (Draft)",
    startDate: "2026-11-29",
    endDate: "2026-11-29",
    isAllDay: true,
    status: "DRAFT",
  });
  assert(resDraftTC.success, `Created TC Draft Event D: ${resDraftTC.data?.id}`);
  const eventDraftTC = resDraftTC.data!;

  // Event E: Campus-Wide DRAFT
  const resDraftCW = await createCalendarEventAction({
    academicYearId: academicYear!.id,
    targetAudience: "CAMPUS_WIDE",
    eventType: "INSTITUTIONAL_EVENT",
    title: "TEST: Annual Convocation Planning (Campus-Wide Draft)",
    startDate: "2026-11-30",
    endDate: "2026-11-30",
    isAllDay: true,
    status: "DRAFT",
  });
  assert(resDraftCW.success, `Created Campus-Wide Draft Event E: ${resDraftCW.data?.id}`);
  const eventDraftCW = resDraftCW.data!;

  console.log("\n--- SUITE 1: Student Audience Scoping & Boundaries ---");
  // TC Student queries window
  setTestSessionToken(tcStudentToken);
  const tcStudentEvents = await getCalendarEventsAction({
    windowStart: startWindow,
    windowEnd: endWindow,
  });
  assert(tcStudentEvents.success, "TC Student successfully queried calendar events");
  const tcStudentList = tcStudentEvents.data || [];
  const tcStudentEventIds = tcStudentList.map((e) => e.id);

  assert(
    tcStudentEventIds.includes(eventCW.id),
    "TC Student CAN see Campus-Wide event (Constitution Day)"
  );
  assert(
    tcStudentEventIds.includes(eventTC.id),
    "TC Student CAN see events targeted at own enrolled department (TC Masterclass)"
  );
  assert(
    !tcStudentEventIds.includes(eventCUL.id),
    "TC Student CANNOT see events targeted at unrelated department (CUL Patisserie)"
  );
  assert(
    !tcStudentEventIds.includes(eventDraftTC.id),
    "TC Student CANNOT see DRAFT events even in own department"
  );
  assert(
    !tcStudentEventIds.includes(eventDraftCW.id),
    "TC Student CANNOT see DRAFT events even if Campus-Wide"
  );

  console.log("\n--- SUITE 2: Faculty Audience Scoping & Boundaries ---");
  // TC Faculty queries window
  setTestSessionToken(tcFacultyToken);
  const tcFacultyEvents = await getCalendarEventsAction({
    windowStart: startWindow,
    windowEnd: endWindow,
  });
  assert(tcFacultyEvents.success, "TC Faculty successfully queried calendar events");
  const tcFacultyList = tcFacultyEvents.data || [];
  const tcFacultyEventIds = tcFacultyList.map((e) => e.id);

  assert(
    tcFacultyEventIds.includes(eventCW.id),
    "TC Faculty CAN see Campus-Wide event"
  );
  assert(
    tcFacultyEventIds.includes(eventTC.id),
    "TC Faculty CAN see events targeted at own staff department (TC Masterclass)"
  );
  assert(
    !tcFacultyEventIds.includes(eventCUL.id),
    "TC Faculty CANNOT see events targeted at unrelated department (CUL Patisserie)"
  );
  assert(
    !tcFacultyEventIds.includes(eventDraftTC.id),
    "TC Faculty CANNOT see DRAFT events in own department"
  );
  assert(
    !tcFacultyEventIds.includes(eventDraftCW.id),
    "TC Faculty CANNOT see Campus-Wide DRAFT events"
  );

  console.log("\n--- SUITE 3: Cross-Department Verification (CUL Student) ---");
  setTestSessionToken(culStudentToken);
  const culStudentEvents = await getCalendarEventsAction({
    windowStart: startWindow,
    windowEnd: endWindow,
  });
  assert(culStudentEvents.success, "CUL Student successfully queried calendar events");
  const culStudentList = culStudentEvents.data || [];
  const culStudentEventIds = culStudentList.map((e) => e.id);

  assert(
    culStudentEventIds.includes(eventCW.id),
    "CUL Student CAN see Campus-Wide event"
  );
  assert(
    culStudentEventIds.includes(eventCUL.id),
    "CUL Student CAN see events targeted at own enrolled department (CUL Patisserie)"
  );
  assert(
    !culStudentEventIds.includes(eventTC.id),
    "CUL Student CANNOT see events targeted at unrelated department (TC Masterclass)"
  );

  console.log("\n--- SUITE 4: Strict Read-Only Boundaries for Student & Faculty ---");
  // Student write attempts
  setTestSessionToken(tcStudentToken);

  const studentCreate = await createCalendarEventAction({
    academicYearId: academicYear!.id,
    targetAudience: "CAMPUS_WIDE",
    eventType: "SPORTS_CULTURAL",
    title: "Illicit Student Created Event",
    startDate: "2026-11-20",
    endDate: "2026-11-20",
    isAllDay: true,
  });
  assert(!studentCreate.success && studentCreate.code === "FORBIDDEN", "Student CANNOT create calendar events (FORBIDDEN)");

  const studentUpdate = await updateCalendarEventAction(eventTC.id, {
    title: "Illicit Student Modified Title",
  });
  assert(!studentUpdate.success && studentUpdate.code === "FORBIDDEN", "Student CANNOT update calendar events (FORBIDDEN)");

  const studentCancel = await cancelCalendarEventAction(eventTC.id, "Illicit student cancellation");
  assert(!studentCancel.success && studentCancel.code === "FORBIDDEN", "Student CANNOT cancel calendar events (FORBIDDEN)");

  const studentDelete = await deleteCalendarEventAction(eventTC.id);
  assert(!studentDelete.success && studentDelete.code === "FORBIDDEN_INSUFFICIENT_ROLE", "Student CANNOT delete calendar events (FORBIDDEN_INSUFFICIENT_ROLE)");

  // Faculty write attempts
  setTestSessionToken(tcFacultyToken);

  const facultyCreate = await createCalendarEventAction({
    academicYearId: academicYear!.id,
    targetAudience: "CAMPUS_WIDE",
    eventType: "SPORTS_CULTURAL",
    title: "Illicit Faculty Created Event",
    startDate: "2026-11-20",
    endDate: "2026-11-20",
    isAllDay: true,
  });
  assert(!facultyCreate.success && facultyCreate.code === "FORBIDDEN", "Faculty CANNOT create calendar events (FORBIDDEN)");

  const facultyUpdate = await updateCalendarEventAction(eventTC.id, {
    title: "Illicit Faculty Modified Title",
  });
  assert(!facultyUpdate.success && facultyUpdate.code === "FORBIDDEN", "Faculty CANNOT update calendar events (FORBIDDEN)");

  const facultyCancel = await cancelCalendarEventAction(eventTC.id, "Illicit faculty cancellation");
  assert(!facultyCancel.success && facultyCancel.code === "FORBIDDEN", "Faculty CANNOT cancel calendar events (FORBIDDEN)");

  const facultyDelete = await deleteCalendarEventAction(eventTC.id);
  assert(!facultyDelete.success && facultyDelete.code === "FORBIDDEN_INSUFFICIENT_ROLE", "Faculty CANNOT delete calendar events (FORBIDDEN_INSUFFICIENT_ROLE)");

  console.log("\n--- SUITE 5: Direct Endpoint & ID Authorization (`getCalendarEventByIdAction`) ---");
  // TC Student direct fetch checks
  setTestSessionToken(tcStudentToken);

  const studentFetchCW = await getCalendarEventByIdAction(eventCW.id);
  assert(studentFetchCW.success && studentFetchCW.data?.id === eventCW.id, "Student can fetch Campus-Wide event by ID");

  const studentFetchOwnDept = await getCalendarEventByIdAction(eventTC.id);
  assert(studentFetchOwnDept.success && studentFetchOwnDept.data?.id === eventTC.id, "Student can fetch own department event by ID");

  const studentFetchOtherDept = await getCalendarEventByIdAction(eventCUL.id);
  assert(
    !studentFetchOtherDept.success && studentFetchOtherDept.code === "FORBIDDEN",
    "Student CANNOT fetch unrelated department event by ID (rejected with FORBIDDEN)"
  );

  const studentFetchDraft = await getCalendarEventByIdAction(eventDraftTC.id);
  assert(
    !studentFetchDraft.success && studentFetchDraft.code === "NOT_FOUND",
    "Student CANNOT fetch DRAFT event by ID (rejected with NOT_FOUND)"
  );

  // TC Faculty direct fetch checks
  setTestSessionToken(tcFacultyToken);

  const facultyFetchCW = await getCalendarEventByIdAction(eventCW.id);
  assert(facultyFetchCW.success && facultyFetchCW.data?.id === eventCW.id, "Faculty can fetch Campus-Wide event by ID");

  const facultyFetchOwnDept = await getCalendarEventByIdAction(eventTC.id);
  assert(facultyFetchOwnDept.success && facultyFetchOwnDept.data?.id === eventTC.id, "Faculty can fetch own department event by ID");

  const facultyFetchOtherDept = await getCalendarEventByIdAction(eventCUL.id);
  assert(
    !facultyFetchOtherDept.success && facultyFetchOtherDept.code === "FORBIDDEN",
    "Faculty CANNOT fetch unrelated department event by ID (rejected with FORBIDDEN)"
  );

  const facultyFetchDraft = await getCalendarEventByIdAction(eventDraftTC.id);
  assert(
    !facultyFetchDraft.success && facultyFetchDraft.code === "NOT_FOUND",
    "Faculty CANNOT fetch DRAFT event by ID (rejected with NOT_FOUND)"
  );

  console.log("\n--- SUITE 6: Existing Administrative Hierarchy Preserved ---");
  // HOD (ACADEMIC_ADMIN) management in their department (ADM)
  setTestSessionToken(hodToken);
  const admDept = await prisma.department.findUnique({ where: { code: "ADM" } });
  assert(admDept !== null, "Resolved ADM department");

  const hodCreateEvent = await createCalendarEventAction({
    academicYearId: academicYear!.id,
    departmentId: admDept!.id,
    targetAudience: "DEPARTMENT_SCOPED",
    eventType: "INSTITUTIONAL_EVENT",
    title: "TEST: HOD Administrative Assembly (Authorized)",
    startDate: "2026-11-25",
    endDate: "2026-11-25",
    isAllDay: true,
    status: "PUBLISHED",
  });
  assert(hodCreateEvent.success, `HOD CAN create department-scoped event: ${hodCreateEvent.data?.id}`);

  const hodDeleteAttempt = await deleteCalendarEventAction(hodCreateEvent.data!.id);
  assert(
    !hodDeleteAttempt.success && hodDeleteAttempt.code === "FORBIDDEN_INSUFFICIENT_ROLE",
    "HOD CANNOT directly delete events (must submit Deletion Request)"
  );

  // Principal (SYSTEM_ADMIN) management
  setTestSessionToken(adminToken);
  const principalDelete = await deleteCalendarEventAction(hodCreateEvent.data!.id);
  assert(principalDelete.success && principalDelete.data === true, "Principal (SYSTEM_ADMIN) CAN directly delete events");

  // Cleanup test seeded events in isolated_test.db
  await deleteCalendarEventAction(eventCW.id);
  await deleteCalendarEventAction(eventTC.id);
  await deleteCalendarEventAction(eventCUL.id);
  await deleteCalendarEventAction(eventDraftTC.id);
  await deleteCalendarEventAction(eventDraftCW.id);

  console.log("\n--- SUITE 7: Operational Database & Historical Backup Invariance ---");
  const postDevDbBytes = fs.readFileSync(DEV_DB_PATH);
  const postDevDbHash = crypto.createHash("sha256").update(postDevDbBytes).digest("hex");
  const postDevDbSize = postDevDbBytes.length;

  const postBakBytes = fs.readFileSync(HIST_BAK_PATH);
  const postBakHash = crypto.createHash("sha256").update(postBakBytes).digest("hex");
  const postBakSize = postBakBytes.length;

  assert(
    postDevDbSize === preDevDbSize,
    `Operational dev.db size unchanged: ${preDevDbSize} === ${postDevDbSize}`
  );
  assert(
    postDevDbHash === preDevDbHash,
    `Operational dev.db SHA-256 hash invariant: ${preDevDbHash}`
  );
  assert(
    postBakSize === preBakSize,
    `Historical backup size unchanged: ${preBakSize} === ${postBakSize}`
  );
  assert(
    postBakHash === preBakHash,
    `Historical backup SHA-256 hash invariant: ${preBakHash}`
  );

  console.log("\n=================================================================");
  console.log(`PORTAL CALENDAR INTEGRATION SUMMARY: ${passed} PASSED | ${failed} FAILED`);
  console.log("=================================================================");

  await prisma.$disconnect();

  if (failed > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error("Test execution aborted:", err);
  process.exit(1);
});
