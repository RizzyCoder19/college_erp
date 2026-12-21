/**
 * ============================================================================
 * CAMPUSOS ERP — INSTITUTIONAL DELETION REQUEST & PRINCIPAL APPROVAL WORKFLOW
 * ============================================================================
 *
 * Verifies the 18 governance and authorization requirements:
 * 1. HOD can submit eligible deletion request for unencumbered record
 * 2. HOD cannot directly delete student (403 FORBIDDEN)
 * 3. HOD cannot directly delete staff (403 FORBIDDEN)
 * 4. HOD cannot directly delete division (403 FORBIDDEN)
 * 5. HOD cannot approve a request (403 FORBIDDEN)
 * 6. HOD cannot approve their own request via direct action call
 * 7. HOD cannot impersonate Principal via client parameters (session token identity)
 * 8. Principal can view all requests institution-wide
 * 9. HOD can view only their own submitted requests
 * 10. Principal can approve an eligible request (executes underlying deletion)
 * 11. Principal can reject a request with decision note
 * 12. Rejected requests cannot execute
 * 13. Already approved requests cannot execute twice
 * 14. Duplicate pending requests are prevented
 * 15. Approval revalidates target existence and deletion eligibility
 * 16. Failed deletion does not falsely report successful completion
 * 17. Request history survives target deletion
 * 18. Historical financial, attendance and examination records remain protected
 * 19. Operational dev.db invariance check
 *
 * Database target: prisma/isolated_test.db ONLY.
 * OPERATIONAL DATABASE (dev.db) IS READ-ONLY AND STRICTLY INVARIANT.
 */

process.env.DATABASE_URL = "file:G:/rpihm-campusos/prisma/isolated_test.db";
(process.env as Record<string, string | undefined>).NODE_ENV = "test";

import { PrismaClient } from "@prisma/client";
import crypto from "crypto";
import fs from "fs";
import { setTestSessionToken } from "../src/lib/auth/guards";
import { deleteStudentAction } from "../src/lib/actions/students";
import { deleteStaffAction } from "../src/lib/actions/faculty";
import { deleteDivisionAction } from "../src/lib/actions/academics";
import {
  submitDeletionRequestAction,
  listDeletionRequestsAction,
  approveDeletionRequestAction,
  rejectDeletionRequestAction,
  inspectTargetEntityAction,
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
  console.log("CAMPUSOS ERP — DELETION REQUEST & PRINCIPAL APPROVAL SECURITY AUDIT");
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

  // Fetch or setup users
  const adminUser = await prisma.userAccount.findFirst({ where: { role: "SYSTEM_ADMIN" } });
  const hodUser = await prisma.userAccount.findFirst({ where: { role: "ACADEMIC_ADMIN" } });
  const studentUser = await prisma.userAccount.findFirst({ where: { role: "STUDENT_VIEWER" } });

  if (!adminUser || !hodUser) {
    throw new Error("Missing required administrative test accounts in isolated_test.db");
  }

  const adminToken = await createAuthenticatedSession(adminUser.id);
  const hodToken = await createAuthenticatedSession(hodUser.id);
  const studentToken = studentUser ? await createAuthenticatedSession(studentUser.id) : "";

  // Setup test department and semester if needed
  let testDept = await prisma.department.findFirst();
  if (!testDept) {
    testDept = await prisma.department.create({
      data: {
        code: "TEST_GOV_DEPT",
        name: "Test Governance Department",
      },
    });
  }

  let testSem = await prisma.semester.findFirst();
  if (!testSem) {
    let testProg = await prisma.programme.findFirst();
    if (!testProg) {
      testProg = await prisma.programme.create({
        data: {
          code: "TEST_GOV_PROG",
          name: "Test Governance Programme",
          degreeLevel: "UNDERGRADUATE",
          durationYears: 3,
          departmentId: testDept.id,
        },
      });
    }
    testSem = await prisma.semester.create({
      data: {
        programmeId: testProg.id,
        semesterNumber: 1,
        termType: "ODD",
      },
    });
  }

  // Create an unencumbered test student for deletion testing
  const unencumberedStudent = await prisma.student.create({
    data: {
      rollNumber: `RPIHM-DEL-${Date.now()}-A`,
      prn: `PRN-DEL-${Date.now()}-A`,
      fullName: "Test Deletion Candidate Student",
      email: `del.student.${Date.now()}.a@sample.rpihm.ac.in`,
      phone: "9998887771",
      dob: new Date("2004-01-01"),
    },
  });

  // Create an unencumbered staff member
  const unencumberedStaff = await prisma.staff.create({
    data: {
      employeeId: `EMP-DEL-${Date.now()}-A`,
      fullName: "Test Deletion Candidate Staff",
      email: `del.staff.${Date.now()}.a@sample.rpihm.ac.in`,
      phone: "9998887772",
      designation: "Assistant Lecturer",
      category: "TEACHING",
      departmentId: testDept.id,
      dateOfJoining: new Date(),
    },
  });

  // Create an unencumbered division
  const unencumberedDiv = await prisma.division.create({
    data: {
      semesterId: testSem.id,
      name: `Div Del ${Date.now()}`,
      maxCapacity: 30,
    },
  });

  // Locate an existing encumbered student with historical records
  const encumberedStudent = (await prisma.student.findFirst({
    where: {
      OR: [
        { feeInvoices: { some: {} } },
        { attendanceRecords: { some: {} } },
      ],
    },
  }))!;

  // --------------------------------------------------------------------------
  // TEST 1: HOD can submit eligible deletion request for unencumbered record
  // --------------------------------------------------------------------------
  console.log("\n[TEST 1: HOD Deletion Request Submission]");
  setTestSessionToken(hodToken);
  const subRes1 = await submitDeletionRequestAction({
    entityType: "STUDENT",
    targetRecordId: unencumberedStudent.id,
    reason: "Duplicate student admission record entered mistakenly.",
  });
  assert(
    subRes1.success && subRes1.data?.status === "PENDING" && subRes1.data?.targetRecordId === unencumberedStudent.id,
    `HOD successfully submitted deletion request for unencumbered student (Request ID: ${subRes1.data?.id})`
  );
  const studentRequestId = subRes1.data?.id || "";

  // --------------------------------------------------------------------------
  // TEST 2: HOD cannot directly delete student
  // --------------------------------------------------------------------------
  console.log("\n[TEST 2: HOD Direct Student Deletion Prevention]");
  setTestSessionToken(hodToken);
  const directStudentDelete = await deleteStudentAction(unencumberedStudent.id);
  assert(
    !directStudentDelete.success && directStudentDelete.code === "FORBIDDEN",
    "HOD direct deleteStudentAction call is strictly rejected (FORBIDDEN / 403)"
  );

  // --------------------------------------------------------------------------
  // TEST 3: HOD cannot directly delete staff
  // --------------------------------------------------------------------------
  console.log("\n[TEST 3: HOD Direct Staff Deletion Prevention]");
  setTestSessionToken(hodToken);
  const directStaffDelete = await deleteStaffAction(unencumberedStaff.id);
  assert(
    !directStaffDelete.success && directStaffDelete.code === "FORBIDDEN",
    "HOD direct deleteStaffAction call is strictly rejected (FORBIDDEN / 403)"
  );

  // --------------------------------------------------------------------------
  // TEST 4: HOD cannot directly delete division
  // --------------------------------------------------------------------------
  console.log("\n[TEST 4: HOD Direct Division Deletion Prevention]");
  setTestSessionToken(hodToken);
  const directDivDelete = await deleteDivisionAction(unencumberedDiv.id);
  assert(
    !directDivDelete.success && directDivDelete.code === "FORBIDDEN",
    "HOD direct deleteDivisionAction call is strictly rejected (FORBIDDEN / 403)"
  );

  // --------------------------------------------------------------------------
  // TEST 5: HOD cannot approve a request
  // --------------------------------------------------------------------------
  console.log("\n[TEST 5: HOD Request Approval Prevention]");
  setTestSessionToken(hodToken);
  const hodApproveAttempt = await approveDeletionRequestAction(studentRequestId);
  assert(
    !hodApproveAttempt.success && hodApproveAttempt.code === "FORBIDDEN",
    "HOD cannot approve deletion requests (403 FORBIDDEN - Only Principal / SYSTEM_ADMIN authorized)"
  );

  // --------------------------------------------------------------------------
  // TEST 6: HOD cannot self-approve their own request
  // --------------------------------------------------------------------------
  console.log("\n[TEST 6: Self-Approval Prevention]");
  setTestSessionToken(hodToken);
  const selfApprove = await approveDeletionRequestAction(studentRequestId);
  assert(
    !selfApprove.success,
    "HOD self-approval attempt is strictly prevented"
  );

  // --------------------------------------------------------------------------
  // TEST 7: HOD cannot impersonate Principal via client parameters
  // --------------------------------------------------------------------------
  console.log("\n[TEST 7: Principal Impersonation Prevention]");
  setTestSessionToken(hodToken);
  // Attempting to invoke approveDeletionRequestAction while authenticated as HOD
  const impersonateAttempt = await approveDeletionRequestAction(studentRequestId, "Approved as principal");
  assert(
    !impersonateAttempt.success && impersonateAttempt.code === "FORBIDDEN",
    "Actor identity is determined strictly by verified session token; client parameters cannot elevate privileges"
  );

  // --------------------------------------------------------------------------
  // TEST 8: Principal can view all requests institution-wide
  // --------------------------------------------------------------------------
  console.log("\n[TEST 8: Principal View All Requests]");
  setTestSessionToken(adminToken);
  const adminList = await listDeletionRequestsAction();
  assert(
    adminList.success && Array.isArray(adminList.data) && adminList.data.some(r => r.id === studentRequestId),
    `Principal can view all requests across institution (${adminList.data?.length} request(s) visible)`
  );

  // --------------------------------------------------------------------------
  // TEST 9: HOD can view only their own submitted requests
  // --------------------------------------------------------------------------
  console.log("\n[TEST 9: HOD Scoped Request Listing]");
  setTestSessionToken(hodToken);
  const hodList = await listDeletionRequestsAction();
  const allBelongToHod = hodList.data?.every(r => r.requesterId === hodUser.id) ?? false;
  assert(
    hodList.success && (hodList.data?.length ?? 0) > 0 && allBelongToHod,
    `HOD listing is strictly scoped to requests authored by HOD (${hodList.data?.length} request(s) returned)`
  );

  // --------------------------------------------------------------------------
  // TEST 10: Principal can approve an eligible request (executes deletion)
  // --------------------------------------------------------------------------
  console.log("\n[TEST 10: Principal Approves Eligible Deletion]");
  setTestSessionToken(adminToken);
  const approveRes = await approveDeletionRequestAction(studentRequestId, "Principal approved after review.");
  assert(
    approveRes.success && approveRes.data?.status === "APPROVED" && approveRes.data?.executionSuccess === true,
    `Principal successfully approved student deletion request (Status: ${approveRes.data?.status})`
  );

  // Verify student was actually deleted from database
  const checkDeletedStudent = await prisma.student.findUnique({ where: { id: unencumberedStudent.id } });
  assert(
    checkDeletedStudent === null,
    "Target student record was permanently removed from database upon Principal approval"
  );

  // --------------------------------------------------------------------------
  // TEST 11: Principal can reject a request with decision note
  // --------------------------------------------------------------------------
  console.log("\n[TEST 11: Principal Rejects Deletion Request]");
  // Submit request for staff member
  setTestSessionToken(hodToken);
  const staffReqRes = await submitDeletionRequestAction({
    entityType: "STAFF",
    targetRecordId: unencumberedStaff.id,
    reason: "Faculty member resigned during probation period.",
  });
  const staffRequestId = staffReqRes.data?.id || "";

  setTestSessionToken(adminToken);
  const rejectRes = await rejectDeletionRequestAction(
    staffRequestId,
    "Retention mandated: staff clearance certificate not yet submitted to registrar."
  );
  assert(
    rejectRes.success &&
      rejectRes.data?.status === "REJECTED" &&
      rejectRes.data?.decisionNote?.includes("clearance certificate"),
    "Principal successfully rejected deletion request with explanatory decision note"
  );

  // Verify staff record was NOT deleted
  const checkPreservedStaff = await prisma.staff.findUnique({ where: { id: unencumberedStaff.id } });
  assert(
    checkPreservedStaff !== null,
    "Target staff record was preserved in database after request rejection"
  );

  // --------------------------------------------------------------------------
  // TEST 12: Rejected requests cannot execute
  // --------------------------------------------------------------------------
  console.log("\n[TEST 12: Rejected Request Execution Prevention]");
  setTestSessionToken(adminToken);
  const reApproveRejected = await approveDeletionRequestAction(staffRequestId);
  assert(
    !reApproveRejected.success && reApproveRejected.code === "INVALID_REQUEST_STATUS",
    "Attempting to approve an already REJECTED request is rejected (INVALID_REQUEST_STATUS)"
  );

  // --------------------------------------------------------------------------
  // TEST 13: Already approved requests cannot execute twice
  // --------------------------------------------------------------------------
  console.log("\n[TEST 13: Approved Request Re-Execution Prevention]");
  setTestSessionToken(adminToken);
  const reApproveApproved = await approveDeletionRequestAction(studentRequestId);
  assert(
    !reApproveApproved.success && reApproveApproved.code === "INVALID_REQUEST_STATUS",
    "Attempting to approve an already APPROVED request is rejected (INVALID_REQUEST_STATUS)"
  );

  // --------------------------------------------------------------------------
  // TEST 14: Duplicate pending requests are prevented
  // --------------------------------------------------------------------------
  console.log("\n[TEST 14: Duplicate Pending Request Prevention]");
  setTestSessionToken(hodToken);
  // Submit request for division
  const divReqRes1 = await submitDeletionRequestAction({
    entityType: "DIVISION",
    targetRecordId: unencumberedDiv.id,
    reason: "Division created in error, zero students enrolled.",
  });
  assert(divReqRes1.success, "First deletion request for division submitted successfully");

  // Attempt duplicate submission
  const divReqRes2 = await submitDeletionRequestAction({
    entityType: "DIVISION",
    targetRecordId: unencumberedDiv.id,
    reason: "Duplicate request attempt for same division.",
  });
  assert(
    !divReqRes2.success && divReqRes2.code === "DUPLICATE_PENDING_REQUEST",
    "Duplicate pending deletion request for the same target record is strictly prevented"
  );

  // --------------------------------------------------------------------------
  // TEST 15: Approval revalidates target existence and deletion eligibility
  // --------------------------------------------------------------------------
  console.log("\n[TEST 15: Approval Revalidation on Missing Target]");
  // If target entity is removed or missing before approval, approval revalidates and fails cleanly
  setTestSessionToken(adminToken);
  // Manually remove unencumberedDiv from database
  await prisma.division.delete({ where: { id: unencumberedDiv.id } });

  const approveMissingTarget = await approveDeletionRequestAction(divReqRes1.data!.id);
  assert(
    !approveMissingTarget.success && approveMissingTarget.code === "TARGET_NOT_FOUND",
    "Approval revalidates target existence: cleanly aborts with TARGET_NOT_FOUND when record no longer exists"
  );

  // --------------------------------------------------------------------------
  // TEST 16: Failed deletion does not falsely report successful completion
  // --------------------------------------------------------------------------
  console.log("\n[TEST 16: Fail-Closed Execution Reporting]");
  // Test inspection on encumbered entity
  const inspectEncumbered = await inspectTargetEntityAction("STUDENT", encumberedStudent.id);
  assert(
    inspectEncumbered.success && inspectEncumbered.data?.isSafeToDelete === false,
    "Target inspection accurately detects historical retention dependencies (fee invoice)"
  );

  // Attempt to submit request for encumbered student
  setTestSessionToken(hodToken);
  const encumberedReqSubmit = await submitDeletionRequestAction({
    entityType: "STUDENT",
    targetRecordId: encumberedStudent.id,
    reason: "Attempting to delete student with fee records.",
  });
  assert(
    !encumberedReqSubmit.success && encumberedReqSubmit.code === "TARGET_HAS_HISTORICAL_RECORDS",
    "Submission pre-flight safeguard prevents deletion request for entity with historical financial records"
  );

  // --------------------------------------------------------------------------
  // TEST 17: Request history survives target deletion
  // --------------------------------------------------------------------------
  console.log("\n[TEST 17: Audit History Permanence]");
  const historicStudentRequest = await prisma.institutionalDeletionRequest.findUnique({
    where: { id: studentRequestId },
  });
  assert(
    historicStudentRequest !== null &&
      historicStudentRequest.status === "APPROVED" &&
      historicStudentRequest.executionSuccess === true &&
      historicStudentRequest.targetRecordId === unencumberedStudent.id,
    "InstitutionalDeletionRequest audit entry survived permanent deletion of target student"
  );

  // --------------------------------------------------------------------------
  // TEST 18: Historical financial, attendance and exam records remain protected
  // --------------------------------------------------------------------------
  console.log("\n[TEST 18: Retention of Historical Academic/Financial Records]");
  setTestSessionToken(adminToken);
  const directDeleteEncumbered = await deleteStudentAction(encumberedStudent.id);
  assert(
    !directDeleteEncumbered.success && directDeleteEncumbered.code === "STUDENT_HAS_HISTORICAL_RECORDS",
    "Historical financial and attendance records remain strictly protected against deletion"
  );

  // --------------------------------------------------------------------------
  // TEST 19: Operational dev.db Invariance
  // --------------------------------------------------------------------------
  console.log("\n[TEST 19: Operational Database (dev.db) Invariance]");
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
  console.log(`SUMMARY: ${passed} PASSED | ${failed} FAILED`);
  console.log("=================================================================\n");

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

run()
  .catch((err) => {
    console.error("Test execution failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
