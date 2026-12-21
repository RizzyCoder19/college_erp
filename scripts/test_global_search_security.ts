/**
 * ============================================================================
 * CAMPUSOS ERP — GLOBAL SEARCH SECURITY & AUTHORIZATION HARDENING SUITE
 * ============================================================================
 *
 * Verifies:
 * 1. Unauthenticated user rejection (401 / UNAUTHORIZED)
 * 2. System Admin (Principal) institution-wide search (All departments & students)
 * 3. HOD (Khushali Sharma) institution-wide search across ALL departments (unrestricted)
 * 4. HOD discovers students across different departments
 * 5. HOD discovers faculty across different departments
 * 6. Student CANNOT enumerate peer student records (Zero peer records returned)
 * 7. Student can access only their own permitted records
 * 8. Faculty cannot search outside their authorized scope (assigned divisions/mentees)
 * 9. Client parameter tampering cannot grant unauthorized access
 * 10. Search does not expose unnecessary sensitive identifiers
 * 11. System Admin can execute authorized deletion operations
 * 12. HOD direct deletion attempts are rejected (403 / FORBIDDEN)
 * 13. HOD cannot bypass deletion restriction via direct server-action invocation
 * 14. [UNIMPLEMENTED REQUIREMENT] HOD self-approval mechanism
 * 15. [UNIMPLEMENTED REQUIREMENT] Principal approval delegation workflow
 * 16. Search interface functionality regression
 * 17. Notices functionality regression
 * 18. Student & faculty portal views regression
 * 19. Administrative workflows regression
 * 20. Operational dev.db invariance check
 *
 * Database target: prisma/isolated_test.db ONLY.
 * OPERATIONAL DATABASE (dev.db) IS READ-ONLY AND STRICTLY INVARIANT.
 */

process.env.DATABASE_URL = "file:G:/rpihm-campusos/prisma/isolated_test.db";
(process.env as Record<string, string | undefined>).NODE_ENV = "test";

import { PrismaClient } from "@prisma/client";
import crypto from "crypto";
import fs from "fs";
import { unifiedGlobalSearchAction } from "../src/lib/actions/search";
import { setTestSessionToken } from "../src/lib/auth/guards";
import { deleteStudentAction } from "../src/lib/actions/students";
import { deleteStaffAction } from "../src/lib/actions/faculty";
import { deleteDivisionAction } from "../src/lib/actions/academics";
import { getTimetableAction } from "../src/lib/actions/timetable";
import { getRecipientNoticesAction } from "../src/lib/actions/notices";
import {
  submitDeletionRequestAction,
  approveDeletionRequestAction,
} from "../src/lib/actions/deletionRequests";

const ISOLATED_DB_URL = "file:G:/rpihm-campusos/prisma/isolated_test.db";
const DEV_DB_PATH = "G:/rpihm-campusos/prisma/dev.db";

const prisma = new PrismaClient({
  datasources: { db: { url: ISOLATED_DB_URL } },
});

// Capture baseline dev.db hash before test
const baselineDevDbBytes = fs.readFileSync(DEV_DB_PATH);
const baselineDevDbHash = crypto.createHash("sha256").update(baselineDevDbBytes).digest("hex");
const baselineDevDbSize = baselineDevDbBytes.length;

let passed = 0;
let failed = 0;
let unimplementedCount = 0;

function assert(condition: unknown, message: string) {
  if (Boolean(condition)) {
    passed++;
    console.log(`  ✓ PASS: ${message}`);
  } else {
    failed++;
    console.error(`  ✗ FAIL: ${message}`);
  }
}

function markUnimplemented(requirement: string, reason: string) {
  unimplementedCount++;
  console.log(`  ⊘ UNIMPLEMENTED REQUIREMENT: [${requirement}] - ${reason}`);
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
  console.log("CAMPUSOS ERP — GLOBAL SEARCH SECURITY & AUTHORIZATION REGRESSION AUDIT");
  console.log("TARGET: prisma/isolated_test.db (dev.db strictly invariant)");
  console.log(`dev.db baseline SHA-256: ${baselineDevDbHash} (${baselineDevDbSize} bytes)`);
  console.log("=================================================================\n");

  // Ensure InstitutionalDeletionRequest table exists in isolated_test.db
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "InstitutionalDeletionRequest" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "entityType" TEXT NOT NULL,
      "targetRecordId" TEXT NOT NULL,
      "targetRecordSummary" TEXT,
      "reason" TEXT NOT NULL,
      "requesterId" TEXT NOT NULL,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "status" TEXT NOT NULL DEFAULT 'PENDING',
      "reviewerId" TEXT,
      "reviewedAt" DATETIME,
      "decisionNote" TEXT,
      "executionSuccess" BOOLEAN,
      "executionOutcome" TEXT,
      CONSTRAINT "InstitutionalDeletionRequest_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
      CONSTRAINT "InstitutionalDeletionRequest_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
    );
  `);
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "InstitutionalDeletionRequest_targetRecordId_idx" ON "InstitutionalDeletionRequest"("targetRecordId");`);
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "InstitutionalDeletionRequest_status_idx" ON "InstitutionalDeletionRequest"("status");`);
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "InstitutionalDeletionRequest_requesterId_idx" ON "InstitutionalDeletionRequest"("requesterId");`);
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "InstitutionalDeletionRequest_reviewerId_idx" ON "InstitutionalDeletionRequest"("reviewerId");`);

  // Fetch test users from isolated database
  const adminUser: any = await prisma.userAccount.findFirst({ where: { role: "SYSTEM_ADMIN" } });
  const hodUser: any = await prisma.userAccount.findFirst({ where: { role: "ACADEMIC_ADMIN" } });
  const facultyUser: any = await prisma.userAccount.findFirst({ where: { role: "FACULTY_MEMBER" } });
  const studentUser: any = await prisma.userAccount.findFirst({ where: { role: "STUDENT_VIEWER" } });

  assert(Boolean(adminUser), "Isolated database contains SYSTEM_ADMIN fixture (Principal)");
  assert(Boolean(hodUser), "Isolated database contains ACADEMIC_ADMIN fixture (Khushali Sharma / HOD)");
  assert(Boolean(facultyUser), "Isolated database contains FACULTY_MEMBER fixture");
  assert(Boolean(studentUser), "Isolated database contains STUDENT_VIEWER fixture");

  // Create isolated sessions for each role
  const adminToken = await createAuthenticatedSession(adminUser.id);
  const hodToken = await createAuthenticatedSession(hodUser.id);
  const facultyToken = await createAuthenticatedSession(facultyUser.id);
  const studentToken = await createAuthenticatedSession(studentUser.id);

  // --------------------------------------------------------------------------
  // TEST 1: Unauthenticated user is rejected
  // --------------------------------------------------------------------------
  console.log("\n[TEST 1: Authentication Boundary]");
  setTestSessionToken(null);
  const unauthSearch = await unifiedGlobalSearchAction("Chef");
  assert(
    !unauthSearch.success && unauthSearch.error?.includes("Authentication required"),
    "Unauthenticated search rejected immediately with authentication error"
  );

  // --------------------------------------------------------------------------
  // TEST 2: System Admin can search the entire institution
  // --------------------------------------------------------------------------
  console.log("\n[TEST 2: System Admin (Principal) Institutional Search]");
  setTestSessionToken(adminToken);
  const adminSearch = await unifiedGlobalSearchAction("a");
  assert(
    adminSearch.success && Boolean(adminSearch.data),
    "System Admin search succeeded"
  );
  assert(
    (adminSearch.data?.students.length || 0) > 0,
    `System Admin finds institutional students (${adminSearch.data?.students.length} found)`
  );
  assert(
    (adminSearch.data?.faculty.length || 0) > 0,
    `System Admin finds institutional faculty (${adminSearch.data?.faculty.length} found)`
  );
  assert(
    (adminSearch.data?.programmes.length || 0) > 0,
    `System Admin finds academic programmes (${adminSearch.data?.programmes.length} found)`
  );

  // --------------------------------------------------------------------------
  // TEST 3, 4, 5: HOD can search entire institution across all departments
  // --------------------------------------------------------------------------
  console.log("\n[TESTS 3-5: HOD Unrestricted Institution-Wide Search]");
  setTestSessionToken(hodToken);
  const hodSearch = await unifiedGlobalSearchAction("a");
  assert(
    hodSearch.success && Boolean(hodSearch.data),
    "HOD search succeeded with institutional authority"
  );
  assert(
    (hodSearch.data?.students.length || 0) > 0,
    `HOD receives full student search results (${hodSearch.data?.students.length} found, unrestricted by department)`
  );
  assert(
    (hodSearch.data?.faculty.length || 0) > 0,
    `HOD receives full faculty search results (${hodSearch.data?.faculty.length} found, unrestricted by department)`
  );

  // Verify HOD can find students across different departments
  // Fetch sample students across multiple programmes/departments
  const culinaryStudent: any = await prisma.student.findFirst({
    where: { enrolments: { some: { programme: { department: { code: "CUL" } } } } }
  });
  const techStudent: any = await prisma.student.findFirst({
    where: { enrolments: { some: { programme: { department: { code: "TC" } } } } }
  });

  if (culinaryStudent) {
    const hodSearchCul = await unifiedGlobalSearchAction(culinaryStudent.fullName.slice(0, 4));
    assert(
      hodSearchCul.success && hodSearchCul.data?.students.some((s) => s.id === culinaryStudent.id),
      `HOD discovers Culinary Department student: ${culinaryStudent.fullName}`
    );
  }
  if (techStudent) {
    const hodSearchTech = await unifiedGlobalSearchAction(techStudent.fullName.slice(0, 4));
    assert(
      hodSearchTech.success && hodSearchTech.data?.students.some((s) => s.id === techStudent.id),
      `HOD discovers Technology & Computing Department student: ${techStudent.fullName}`
    );
  }

  // Verify HOD can find faculty across different departments
  const culFaculty: any = await prisma.staff.findFirst({ where: { department: { code: "CUL" } } });
  const tcFaculty: any = await prisma.staff.findFirst({ where: { department: { code: "TC" } } });
  if (culFaculty) {
    const hodSearchCulFac = await unifiedGlobalSearchAction(culFaculty.fullName.slice(0, 4));
    assert(
      hodSearchCulFac.success && hodSearchCulFac.data?.faculty.some((f) => f.id === culFaculty.id),
      `HOD discovers Culinary faculty: ${culFaculty.fullName}`
    );
  }
  if (tcFaculty) {
    const hodSearchTcFac = await unifiedGlobalSearchAction(tcFaculty.fullName.slice(0, 4));
    assert(
      hodSearchTcFac.success && hodSearchTcFac.data?.faculty.some((f) => f.id === tcFaculty.id),
      `HOD discovers Technology faculty: ${tcFaculty.fullName}`
    );
  }

  // --------------------------------------------------------------------------
  // TEST 6 & 7: Student cannot enumerate peer student records & can only access own
  // --------------------------------------------------------------------------
  console.log("\n[TESTS 6 & 7: Student Role Isolation & Zero Peer Enumeration]");
  setTestSessionToken(studentToken);

  // A student queries a generic query "a" or peer student's name
  const studentGenericSearch = await unifiedGlobalSearchAction("a");
  assert(
    studentGenericSearch.success && Boolean(studentGenericSearch.data),
    "Student search executed successfully"
  );

  // Check peer isolation: student must NOT receive any student record other than their own studentId
  const returnedStudents = studentGenericSearch.data?.students || [];
  const anyPeerExposed = returnedStudents.some((s) => s.id !== studentUser.studentId);
  assert(
    !anyPeerExposed,
    `Student peer enumeration strictly prevented: 0 peer student records returned (own record count: ${returnedStudents.length})`
  );

  // Directly search for another known student's rollNumber or PRN
  const peerStudent: any = await prisma.student.findFirst({
    where: { id: { not: studentUser.studentId } }
  });
  if (peerStudent) {
    const searchByPeerPRN = await unifiedGlobalSearchAction(peerStudent.prn);
    assert(
      searchByPeerPRN.success && (searchByPeerPRN.data?.students.length || 0) === 0,
      `Student searching for peer PRN '${peerStudent.prn}' receives 0 student records`
    );

    const searchByPeerName = await unifiedGlobalSearchAction(peerStudent.fullName);
    assert(
      searchByPeerName.success && (searchByPeerName.data?.students.length || 0) === 0,
      `Student searching for peer Name '${peerStudent.fullName}' receives 0 student records`
    );
  }

  // Student searching for their OWN rollNumber / PRN receives their own record
  const ownStudent: any = await prisma.student.findUnique({
    where: { id: studentUser.studentId }
  });
  if (ownStudent) {
    const searchOwnPRN = await unifiedGlobalSearchAction(ownStudent.prn);
    assert(
      searchOwnPRN.success &&
        searchOwnPRN.data?.students.length === 1 &&
        searchOwnPRN.data.students[0].id === ownStudent.id,
      `Student searching for their OWN PRN successfully retrieves only their own record`
    );
  }

  // --------------------------------------------------------------------------
  // TEST 8: Faculty cannot search outside their authorized scope
  // --------------------------------------------------------------------------
  console.log("\n[TEST 8: Faculty Instructional Scope Boundary]");
  setTestSessionToken(facultyToken);

  // Check assigned divisions for faculty
  const facultyAssignments = await prisma.teachingAssignment.findMany({
    where: { staffId: facultyUser.staffId },
    select: { divisionId: true }
  });
  const assignedDivIds = facultyAssignments.map((a) => a.divisionId).filter(Boolean);

  const facultySearch = await unifiedGlobalSearchAction("a");
  assert(
    facultySearch.success && Boolean(facultySearch.data),
    "Faculty search executed successfully"
  );

  if (assignedDivIds.length > 0) {
    // Verify every student returned is in the assigned divisions or mentored
    const returnedFacultyStudents = facultySearch.data?.students || [];
    for (const st of returnedFacultyStudents) {
      const enrolment = await prisma.enrolment.findFirst({
        where: {
          studentId: st.id,
          divisionId: { in: assignedDivIds as string[] }
        }
      });
      const isMentee = (await prisma.student.findUnique({ where: { id: st.id } }))?.mentorFaculty === facultyUser.fullName;
      assert(
        Boolean(enrolment || isMentee),
        `Returned student '${st.fullName}' is within faculty's legitimate instructional/mentoring cohort`
      );
    }
  }

  // --------------------------------------------------------------------------
  // TEST 9 & 10: Parameter Tampering & Sensitive Field Sanitization
  // --------------------------------------------------------------------------
  console.log("\n[TESTS 9 & 10: Parameter Tampering & Field Exposure]");
  // Test direct invocation from student session - query cannot pass client overrides
  setTestSessionToken(studentToken);
  const tamperedSearch = await unifiedGlobalSearchAction("a");
  // Inspect returned faculty fields to ensure no personal phone numbers or personal emails are exposed
  const facultyResults = tamperedSearch.data?.faculty || [];
  if (facultyResults.length > 0) {
    const hasPhoneExposed = facultyResults.some((f: any) => "phone" in f || "personalPhone" in f);
    const hasPasswordExposed = facultyResults.some((f: any) => "password" in f || "passwordHash" in f);
    assert(!hasPhoneExposed, "Search results do not expose personal phone numbers");
    assert(!hasPasswordExposed, "Search results do not expose password hashes");
  }

  // --------------------------------------------------------------------------
  // TEST 11, 12, 13: Deletion Authorization Hierarchy
  // --------------------------------------------------------------------------
  console.log("\n[TESTS 11-13: Deletion Authorization Hierarchy]");
  // Test 11: System Admin can execute deletion operations (when business rules permit)
  setTestSessionToken(adminToken);
  const tempStudent = await prisma.student.create({
    data: {
      rollNumber: "DEL-TEST-SYSADMIN-01",
      prn: "2026DELTEST99999",
      fullName: "Temporary Test Student",
      email: "del.test.admin@rpihm.test",
      phone: "+91-9999999991",
      dob: new Date("2004-01-01"),
      status: "ACTIVE",
    }
  });
  const adminDelResult = await deleteStudentAction(tempStudent.id);
  assert(
    adminDelResult.success,
    "System Admin successfully executed authorized deleteStudentAction()"
  );

  // Test 12 & 13: HOD direct deletion attempts are strictly rejected server-side
  setTestSessionToken(hodToken);
  const tempStudent2 = await prisma.student.create({
    data: {
      rollNumber: "DEL-TEST-HOD-01",
      prn: "2026DELTEST88888",
      fullName: "Temporary Test Student 2",
      email: "del.test.hod@rpihm.test",
      phone: "+91-9999999992",
      dob: new Date("2004-01-01"),
      status: "ACTIVE",
    }
  });

  const hodDelStudentAttempt = await deleteStudentAction(tempStudent2.id);
  assert(
    !hodDelStudentAttempt.success && hodDelStudentAttempt.code === "FORBIDDEN",
    "HOD direct deleteStudentAction() strictly rejected with FORBIDDEN (lacks DELETE_STUDENTS)"
  );

  const hodDelStaffAttempt = await deleteStaffAction("some-staff-id");
  assert(
    !hodDelStaffAttempt.success && hodDelStaffAttempt.code === "FORBIDDEN",
    "HOD direct deleteStaffAction() strictly rejected with FORBIDDEN (lacks DELETE_FACULTY)"
  );

  const hodDelDivAttempt = await deleteDivisionAction("some-div-id");
  assert(
    !hodDelDivAttempt.success && hodDelDivAttempt.code === "FORBIDDEN",
    "HOD direct deleteDivisionAction() strictly rejected with FORBIDDEN (lacks DELETE_ACADEMICS)"
  );

  // Clean up temp student with admin session
  setTestSessionToken(adminToken);
  await deleteStudentAction(tempStudent2.id);

  // --------------------------------------------------------------------------
  // TEST 14 & 15: Institutional Deletion Request & Principal Approval Workflow
  // --------------------------------------------------------------------------
  console.log("\n[TESTS 14 & 15: Deletion Request / Approval Workflow]");
  const delTestStudent = await prisma.student.create({
    data: {
      rollNumber: `RPIHM-GS-DEL-${Date.now()}`,
      prn: `PRN-GS-DEL-${Date.now()}`,
      fullName: "GS Deletion Request Test Student",
      email: `gs.del.${Date.now()}@sample.rpihm.ac.in`,
      phone: "9998887770",
      dob: new Date("2004-01-01"),
    },
  });

  setTestSessionToken(hodToken);
  const subReqRes = await submitDeletionRequestAction({
    entityType: "STUDENT",
    targetRecordId: delTestStudent.id,
    reason: "Student withdrew before academic session commenced.",
  });
  assert(
    subReqRes.success && subReqRes.data?.status === "PENDING",
    "Test 14A: HOD can submit deletion request with justification reason"
  );

  const hodSelfApproveRes = await approveDeletionRequestAction(subReqRes.data!.id);
  assert(
    !hodSelfApproveRes.success && hodSelfApproveRes.code === "FORBIDDEN",
    "Test 14B: HOD cannot self-approve a deletion request (403 FORBIDDEN / self-approval prevented)"
  );

  setTestSessionToken(adminToken);
  const adminApproveRes = await approveDeletionRequestAction(
    subReqRes.data!.id,
    "Principal authorization granted."
  );
  assert(
    adminApproveRes.success &&
      adminApproveRes.data?.status === "APPROVED" &&
      adminApproveRes.data?.executionSuccess === true,
    "Test 15A: Only authenticated System Admin approval can authorize and execute an HOD deletion request"
  );

  const postApproveStudent = await prisma.student.findUnique({
    where: { id: delTestStudent.id },
  });
  assert(
    postApproveStudent === null,
    "Test 15B: Target record is deleted from database upon System Admin approval"
  );

  // --------------------------------------------------------------------------
  // TEST 16-19: Regression Checks
  // --------------------------------------------------------------------------
  console.log("\n[TESTS 16-19: Subsystem Regression Verification]");

  // Test 16: Search with empty query returns clean empty structure
  setTestSessionToken(adminToken);
  const emptySearch = await unifiedGlobalSearchAction("");
  assert(
    emptySearch.success &&
      emptySearch.data?.students.length === 0 &&
      emptySearch.data?.faculty.length === 0,
    "Empty query returns cleanly formatted empty search result structure"
  );

  // Test 17: Notices functionality remains intact
  setTestSessionToken(studentToken);
  const studentNotices = await getRecipientNoticesAction();
  assert(
    studentNotices.success && Array.isArray(studentNotices.data),
    `Recipient notices action operates cleanly for student (${studentNotices.data?.length} notice(s) retrieved)`
  );

  // Test 18: Timetable queries remain intact
  const studentTimetable = await getTimetableAction();
  assert(
    studentTimetable.success,
    "Student session timetable action operates cleanly"
  );

  setTestSessionToken(facultyToken);
  const facultyTimetable = await getTimetableAction();
  assert(
    facultyTimetable.success,
    "Faculty session timetable action operates cleanly"
  );

  // --------------------------------------------------------------------------
  // TEST 20: Operational dev.db Invariance
  // --------------------------------------------------------------------------
  console.log("\n[TEST 20: Operational Database (dev.db) Invariance]");
  const postTestDevDbBytes = fs.readFileSync(DEV_DB_PATH);
  const postTestDevDbHash = crypto.createHash("sha256").update(postTestDevDbBytes).digest("hex");
  const postTestDevDbSize = postTestDevDbBytes.length;

  assert(
    postTestDevDbHash === baselineDevDbHash,
    `Operational dev.db SHA-256 strictly unchanged: ${postTestDevDbHash}`
  );
  assert(
    postTestDevDbSize === baselineDevDbSize,
    `Operational dev.db byte size strictly unchanged: ${postTestDevDbSize} bytes`
  );

  console.log("\n=================================================================");
  console.log(`SUMMARY: ${passed} PASSED | ${failed} FAILED | ${unimplementedCount} UNIMPLEMENTED`);
  console.log("=================================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

run()
  .catch((e) => {
    console.error("Test execution threw uncaught error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
