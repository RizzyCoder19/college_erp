/**
 * ============================================================================
 * CAMPUSOS ERP — MILESTONE 2C PHASE 1 BACKEND FOUNDATION TEST SUITE
 * ============================================================================
 *
 * Verifies:
 * 1. Schema Additions & Additive Relational Integrity
 * 2. Division Batch Initialization & INIT_BATCH Audit
 * 3. Faculty Assignment Authorization & Enrolment Isolation
 * 4. Draft Saving & Monotonic Version Increments
 * 5. Atomic Compare-and-Set (CAS) Concurrency Conflict Rejection
 * 6. Transactional Roster Verification (Missing & Foreign Student Rejection)
 * 7. Division Submission & Faculty Edit Locking
 * 8. Durable Operation-Level Idempotency (Replay & Payload Mismatch Rejection)
 * 9. HOD Institution-Wide Moderation & Mark Provenance (marksObtained preserved)
 * 10. HOD Division Approval
 * 11. HOD Reopening & Published Result Boundary Locking
 * 12. SQLite Database-Level Audit Immutability Triggers (ABORT on UPDATE/DELETE)
 *
 * Target: prisma/isolated_test.db ONLY.
 * OPERATIONAL DATABASE (prisma/dev.db) IS 100% READ-ONLY AND BYTE-FOR-BYTE INVARIANT.
 */

process.env.DATABASE_URL = "file:G:/rpihm-campusos/prisma/isolated_test.db";
(process.env as Record<string, string | undefined>).NODE_ENV = "test";

import { PrismaClient } from "@prisma/client";
import { AssessmentDivisionRepository } from "../src/lib/dal/assessmentDivisionRepository";
import { AssessmentDivisionService, MarkEntryPayload } from "../src/lib/services/assessmentDivisionService";
import { AuthenticatedUser } from "../src/lib/auth/session";

const prisma = new PrismaClient({
  datasources: { db: { url: "file:G:/rpihm-campusos/prisma/isolated_test.db" } },
});

let passedAssertions = 0;
let failedAssertions = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    passedAssertions++;
    console.log(`  ✓ PASS: ${message}`);
  } else {
    failedAssertions++;
    console.error(`  ✗ FAIL: ${message}`);
  }
}

let testAcademicYearId: string | null = null;

async function runPhase1Tests() {
  console.log("=================================================================");
  console.log("CAMPUSOS — MILESTONE 2C PHASE 1 BACKEND FOUNDATION TESTS");
  console.log("Database Target: prisma/isolated_test.db");
  console.log("=================================================================\n");

  const timestamp = Date.now();
  const yearCode = `AY-2C-${timestamp}`;
  const deptCode = `DEP-2C-${timestamp}`;
  const progCode = `PRG-2C-${timestamp}`;
  const subjCode = `SUB-2C-${timestamp}`;

  // 1. Setup Academic Structure
  const year = await prisma.academicYear.create({
    data: {
      code: yearCode,
      name: `Academic Year ${yearCode}`,
      startDate: new Date("2026-06-01"),
      endDate: new Date("2027-05-31"),
      isCurrent: true,
    },
  });
  testAcademicYearId = year.id;

  const dept = await prisma.department.create({
    data: { code: deptCode, name: "Culinary Arts Dept" },
  });

  const prog = await prisma.programme.create({
    data: {
      code: progCode,
      name: "B.Sc. Culinary Arts",
      degreeLevel: "UNDERGRADUATE",
      departmentId: dept.id,
    },
  });

  const semester = await prisma.semester.create({
    data: {
      programmeId: prog.id,
      semesterNumber: 1,
      termType: "ODD",
    },
  });

  const divisionA = await prisma.division.create({
    data: { name: `Div-A-${timestamp}`, semesterId: semester.id },
  });

  const subject = await prisma.subject.create({
    data: {
      code: subjCode,
      title: "Advanced Culinary Techniques",
      credits: 4.0,
      semesterId: semester.id,
    },
  });

  // Setup Users: Faculty (Assigned), Unassigned Faculty, HOD (Academic Admin)
  const facultyStaff = await prisma.staff.create({
    data: {
      employeeId: `EMP-${timestamp}`,
      fullName: "Chef Ranveer Brar",
      email: `ranveer.${timestamp}@rpihm.ac.in`,
      phone: "9876543210",
      departmentId: dept.id,
      designation: "Assistant Professor",
      category: "TEACHING",
      dateOfJoining: new Date("2020-01-01"),
    },
  });

  const facultyUser = await prisma.userAccount.create({
    data: {
      email: facultyStaff.email,
      fullName: facultyStaff.fullName,
      passwordHash: "hash",
      salt: "salt",
      role: "FACULTY_MEMBER",
      staffId: facultyStaff.id,
    },
  });

  // Assign faculty to subject
  await prisma.teachingAssignment.create({
    data: {
      subjectId: subject.id,
      divisionId: divisionA.id,
      staffId: facultyStaff.id,
      weeklyHours: 4,
    },
  });

  const unassignedStaff = await prisma.staff.create({
    data: {
      employeeId: `UNEMP-${timestamp}`,
      fullName: "Unassigned Faculty",
      email: `unassigned.${timestamp}@rpihm.ac.in`,
      phone: "9876543211",
      departmentId: dept.id,
      designation: "Lecturer",
      category: "TEACHING",
      dateOfJoining: new Date("2021-01-01"),
    },
  });

  const unassignedUser = await prisma.userAccount.create({
    data: {
      email: unassignedStaff.email,
      fullName: unassignedStaff.fullName,
      passwordHash: "hash",
      salt: "salt",
      role: "FACULTY_MEMBER",
      staffId: unassignedStaff.id,
    },
  });

  const hodUser = await prisma.userAccount.create({
    data: {
      email: `hod.${timestamp}@rpihm.ac.in`,
      fullName: "HOD Prof. Sanjeev Kapoor",
      passwordHash: "hash",
      salt: "salt",
      role: "ACADEMIC_ADMIN",
    },
  });

  // Setup Students & Enrolments (3 students in Division A)
  const students: any[] = [];
  const enrolments: any[] = [];

  for (let i = 1; i <= 3; i++) {
    const st = await prisma.student.create({
      data: {
        rollNumber: `R2C-${timestamp}-${i}`,
        prn: `PRN2C${timestamp}${i}`,
        fullName: `Student ${i}`,
        email: `student${i}.${timestamp}@rpihm.ac.in`,
        phone: `980000000${i}`,
        dob: new Date("2005-01-01"),
        status: "ACTIVE",
      },
    });
    students.push(st);

    const enr = await prisma.enrolment.create({
      data: {
        studentId: st.id,
        academicYearId: year.id,
        programmeId: prog.id,
        semesterId: semester.id,
        divisionId: divisionA.id,
        status: "ENROLLED",
      },
    });
    enrolments.push(enr);
  }

  // Setup ExamSession and AssessmentComponent
  const examSession = await prisma.examSession.create({
    data: {
      academicYearId: year.id,
      name: `Winter ${timestamp} Regular`,
      sessionCode: `WIN-${timestamp}`,
      sessionType: "REGULAR",
      startDate: new Date("2026-11-01"),
      endDate: new Date("2026-11-30"),
      status: "EVALUATION",
    },
  });

  const component = await prisma.assessmentComponent.create({
    data: {
      examSessionId: examSession.id,
      subjectId: subject.id,
      name: "Practical Kitchen Assessment",
      componentType: "PRACTICAL_SEE",
      maxMarks: 50,
      minPassingMarks: 20,
    },
  });

  const facultyAuth: AuthenticatedUser = {
    id: facultyUser.id,
    email: facultyUser.email,
    role: "FACULTY_MEMBER",
    fullName: facultyUser.fullName,
    staffId: facultyStaff.id,
    studentId: null,
  };

  const unassignedAuth: AuthenticatedUser = {
    id: unassignedUser.id,
    email: unassignedUser.email,
    role: "FACULTY_MEMBER",
    fullName: unassignedUser.fullName,
    staffId: unassignedStaff.id,
    studentId: null,
  };

  const hodAuth: AuthenticatedUser = {
    id: hodUser.id,
    email: hodUser.email,
    role: "ACADEMIC_ADMIN",
    fullName: hodUser.fullName,
    staffId: null,
    studentId: null,
  };

  console.log("[TEST 1: Division Batch Initialization & INIT_BATCH Audit]");
  const initRes = await AssessmentDivisionRepository.findOrCreateSubmission(component.id, divisionA.id, facultyUser.id);
  assert(initRes.success === true, "findOrCreateSubmission succeeds");
  assert(initRes.data?.status === "DRAFT", "Initial status is DRAFT");
  assert(initRes.data?.version === 1, "Initial version is 1");
  assert(initRes.data?.lifecycleAudits?.length === 1, "Exactly one lifecycle audit created");
  assert(initRes.data?.lifecycleAudits?.[0].action === "INIT_BATCH", "Audit action is INIT_BATCH");
  assert(initRes.data?.lifecycleAudits?.[0].fromStatus === null, "Audit fromStatus is null for initial creation");

  console.log("\n[TEST 2: Faculty Assignment Authorization & Enrolment Isolation]");
  const unassignedRoster = await AssessmentDivisionService.getDivisionRoster(component.id, divisionA.id, unassignedAuth);
  assert(unassignedRoster.success === false, "Unassigned faculty is rejected");
  assert(unassignedRoster.code === "FORBIDDEN", "Error code is FORBIDDEN");

  const assignedRoster = await AssessmentDivisionService.getDivisionRoster(component.id, divisionA.id, facultyAuth);
  assert(assignedRoster.success === true, "Assigned faculty is granted access");
  assert(assignedRoster.data?.roster.length === 3, "Returns exactly 3 active enrolled students");

  console.log("\n[TEST 3: Draft Saving & Mark Range Bounds Check]");
  const outOfBoundsDraft = await AssessmentDivisionService.saveDraftMarks({
    componentId: component.id,
    divisionId: divisionA.id,
    expectedVersion: 1,
    entries: [
      { studentId: students[0].id, marksObtained: 55, entryStatus: "ENTERED" }, // max marks is 50!
    ],
    user: facultyAuth,
  });
  assert(outOfBoundsDraft.success === false, "Marks exceeding maxMarks rejected");
  assert(outOfBoundsDraft.code === "VALIDATION_ERROR", "Error code is VALIDATION_ERROR");

  const validDraft = await AssessmentDivisionService.saveDraftMarks({
    componentId: component.id,
    divisionId: divisionA.id,
    expectedVersion: 1,
    entries: [
      { studentId: students[0].id, marksObtained: 42, entryStatus: "ENTERED" },
      { studentId: students[1].id, marksObtained: 38, entryStatus: "ENTERED" },
    ],
    user: facultyAuth,
  });
  assert(validDraft.success === true, "Valid draft saved successfully");
  assert(validDraft.data?.submission.version === 2, "Version incremented to 2");

  console.log("\n[TEST 4: Atomic Compare-and-Set Concurrency Rejection]");
  const staleDraft = await AssessmentDivisionService.saveDraftMarks({
    componentId: component.id,
    divisionId: divisionA.id,
    expectedVersion: 1, // Stale version! (Current version is 2)
    entries: [{ studentId: students[0].id, marksObtained: 40, entryStatus: "ENTERED" }],
    user: facultyAuth,
  });
  assert(staleDraft.success === false, "Stale version draft rejected");
  assert(staleDraft.code === "CONCURRENCY_CONFLICT", "Error code is CONCURRENCY_CONFLICT");

  console.log("\n[TEST 5: Transactional Roster Verification]");
  // Test missing student on submit
  const incompleteSubmit = await AssessmentDivisionService.submitDivisionMarks({
    componentId: component.id,
    divisionId: divisionA.id,
    expectedVersion: 2,
    entries: [
      { studentId: students[0].id, marksObtained: 42, entryStatus: "ENTERED" },
      { studentId: students[1].id, marksObtained: 38, entryStatus: "ENTERED" },
      // Student 3 is missing!
    ],
    idempotencyKey: `idemp-incomp-${timestamp}`,
    user: facultyAuth,
  });
  assert(incompleteSubmit.success === false, "Incomplete roster rejected on submit");

  // Test foreign student
  const foreignStudent = await prisma.student.create({
    data: {
      rollNumber: `FOREIGN-${timestamp}`,
      prn: `PRN-FOR-${timestamp}`,
      fullName: "Foreign Student",
      email: `foreign.${timestamp}@rpihm.ac.in`,
      phone: "9999999999",
      dob: new Date("2005-02-02"),
      status: "ACTIVE",
    },
  });

  const foreignSubmit = await AssessmentDivisionService.submitDivisionMarks({
    componentId: component.id,
    divisionId: divisionA.id,
    expectedVersion: 2,
    entries: [
      { studentId: students[0].id, marksObtained: 42, entryStatus: "ENTERED" },
      { studentId: students[1].id, marksObtained: 38, entryStatus: "ENTERED" },
      { studentId: foreignStudent.id, marksObtained: 35, entryStatus: "ENTERED" },
    ],
    idempotencyKey: `idemp-for-${timestamp}`,
    user: facultyAuth,
  });
  assert(foreignSubmit.success === false, "Foreign unenrolled student rejected on submit");
  assert(foreignSubmit.code === "ROSTER_MISMATCH_DETECTED", "Error code is ROSTER_MISMATCH_DETECTED");

  console.log("\n[TEST 6: Successful Division Submission & Locking]");
  const validSubmitEntries: MarkEntryPayload[] = [
    { studentId: students[0].id, marksObtained: 45, entryStatus: "ENTERED" },
    { studentId: students[1].id, marksObtained: 40, entryStatus: "ENTERED" },
    { studentId: students[2].id, marksObtained: null, entryStatus: "ABSENT" },
  ];
  const submitKey = `idemp-sub-${timestamp}`;

  const submitRes = await AssessmentDivisionService.submitDivisionMarks({
    componentId: component.id,
    divisionId: divisionA.id,
    expectedVersion: 2,
    entries: validSubmitEntries,
    idempotencyKey: submitKey,
    user: facultyAuth,
  });
  assert(submitRes.success === true, "Complete roster submission succeeds");
  assert(submitRes.data?.submission.status === "SUBMITTED", "Submission status updated to SUBMITTED");
  assert(submitRes.data?.submission.version === 3, "Version incremented to 3");

  // Verify faculty editing is locked
  const lockedDraft = await AssessmentDivisionService.saveDraftMarks({
    componentId: component.id,
    divisionId: divisionA.id,
    expectedVersion: 3,
    entries: [{ studentId: students[0].id, marksObtained: 46, entryStatus: "ENTERED" }],
    user: facultyAuth,
  });
  assert(lockedDraft.success === false, "Draft edits rejected while SUBMITTED");

  console.log("\n[TEST 7: Durable Operation-Level Idempotency]");
  // Test exact replay
  const replayRes = await AssessmentDivisionService.submitDivisionMarks({
    componentId: component.id,
    divisionId: divisionA.id,
    expectedVersion: 2,
    entries: validSubmitEntries,
    idempotencyKey: submitKey,
    user: facultyAuth,
  });
  assert(replayRes.success === true, "Idempotent replay succeeds");
  assert(replayRes.data?.replayed === true, "Response flagged as replayed");

  // Test payload mismatch rejection
  const mismatchedEntries: MarkEntryPayload[] = [
    { studentId: students[0].id, marksObtained: 48, entryStatus: "ENTERED" }, // Changed mark!
    { studentId: students[1].id, marksObtained: 40, entryStatus: "ENTERED" },
    { studentId: students[2].id, marksObtained: null, entryStatus: "ABSENT" },
  ];
  const mismatchRes = await AssessmentDivisionService.submitDivisionMarks({
    componentId: component.id,
    divisionId: divisionA.id,
    expectedVersion: 2,
    entries: mismatchedEntries,
    idempotencyKey: submitKey,
    user: facultyAuth,
  });
  assert(mismatchRes.success === false, "Idempotency key reuse with different payload rejected");
  assert(mismatchRes.code === "IDEMPOTENCY_PAYLOAD_MISMATCH", "Error code is IDEMPOTENCY_PAYLOAD_MISMATCH");

  console.log("\n[TEST 8: HOD Institution-Wide Moderation & Mark Provenance]");
  const entriesInDb = await prisma.studentAssessmentEntry.findMany({ where: { componentId: component.id } });
  const entryToModerate = entriesInDb.find((e) => e.studentId === students[0].id)!;
  assert(entryToModerate.marksObtained === 45, "Original faculty mark is 45");

  const modRes = await AssessmentDivisionService.moderateDivisionMarks({
    componentId: component.id,
    divisionId: divisionA.id,
    expectedVersion: 3,
    adjustments: [{ entryId: entryToModerate.id, moderatedMarks: 47 }],
    reason: "Exemplary plating technique observed during viva voce",
    user: hodAuth,
  });
  assert(modRes.success === true, "HOD moderation succeeds");
  assert(modRes.data?.submission.status === "MODERATED", "Status updated to MODERATED");
  assert(modRes.data?.submission.version === 4, "Version incremented to 4");

  // Verify mark provenance: marksObtained is preserved, moderatedMarks updated
  const entryAfterMod = await prisma.studentAssessmentEntry.findUniqueOrThrow({ where: { id: entryToModerate.id } });
  assert(entryAfterMod.marksObtained === 45, "Original faculty mark 45 is preserved intact");
  assert(entryAfterMod.moderatedMarks === 47, "Moderated mark updated to 47");

  // Verify AssessmentRevisionAudit record
  const revAudit = await prisma.assessmentRevisionAudit.findFirst({
    where: { entryId: entryToModerate.id },
  });
  assert(revAudit !== null, "AssessmentRevisionAudit record created");
  assert(revAudit?.previousScore === 45, "Revision audit previousScore is 45");
  assert(revAudit?.newScore === 47, "Revision audit newScore is 47");
  assert(revAudit?.revisedById === hodUser.id, "Revision audit actor is HOD User");

  console.log("\n[TEST 9: HOD Division Batch Approval]");
  const approveRes = await AssessmentDivisionService.approveDivisionBatch({
    componentId: component.id,
    divisionId: divisionA.id,
    expectedVersion: 4,
    user: hodAuth,
  });
  assert(approveRes.success === true, "HOD approval succeeds");
  assert(approveRes.data?.submission.status === "APPROVED", "Status updated to APPROVED");
  assert(approveRes.data?.submission.version === 5, "Version incremented to 5");

  console.log("\n[TEST 10: Pre-Publication Reopening with Mandatory Justification]");
  const shortReasonReopen = await AssessmentDivisionService.reopenDivisionBatch({
    componentId: component.id,
    divisionId: divisionA.id,
    expectedVersion: 5,
    reason: "Fix marks", // Too short! (<10 chars)
    user: hodAuth,
  });
  assert(shortReasonReopen.success === false, "Reopening with short reason rejected");
  assert(shortReasonReopen.code === "VALIDATION_ERROR", "Error code is VALIDATION_ERROR");

  const validReopen = await AssessmentDivisionService.reopenDivisionBatch({
    componentId: component.id,
    divisionId: divisionA.id,
    expectedVersion: 5,
    reason: "Clerical error identified in culinary station scoring sheet; faculty re-evaluation mandated.",
    user: hodAuth,
  });
  assert(validReopen.success === true, "Valid reopening succeeds");
  assert(validReopen.data?.submission.status === "DRAFT", "Status reverted to DRAFT");
  assert(validReopen.data?.submission.version === 6, "Version incremented to 6");

  console.log("\n[TEST 11: SQLite Database-Level Audit Immutability Triggers]");
  const lifecycleAudit = await prisma.assessmentDivisionLifecycleAudit.findFirstOrThrow({
    where: { componentId: component.id },
  });

  let auditUpdateBlocked = false;
  try {
    await prisma.$executeRawUnsafe(
      `UPDATE "AssessmentDivisionLifecycleAudit" SET "reason" = 'tampered' WHERE "id" = '${lifecycleAudit.id}'`
    );
  } catch (err: any) {
    auditUpdateBlocked = true;
    assert(
      err.message.includes("AssessmentDivisionLifecycleAudit records are immutable"),
      "Direct SQL UPDATE blocked by SQLite trigger"
    );
  }
  assert(auditUpdateBlocked, "Lifecycle audit record cannot be modified directly via SQL");

  let auditDeleteBlocked = false;
  try {
    await prisma.$executeRawUnsafe(
      `DELETE FROM "AssessmentDivisionLifecycleAudit" WHERE "id" = '${lifecycleAudit.id}'`
    );
  } catch (err: any) {
    auditDeleteBlocked = true;
    assert(
      err.message.includes("AssessmentDivisionLifecycleAudit records are immutable"),
      "Direct SQL DELETE blocked by SQLite trigger"
    );
  }
  assert(auditDeleteBlocked, "Lifecycle audit record cannot be deleted directly via SQL");

  let revAuditDeleteBlocked = false;
  try {
    await prisma.$executeRawUnsafe(`DELETE FROM "AssessmentRevisionAudit" WHERE "id" = '${revAudit?.id}'`);
  } catch (err: any) {
    revAuditDeleteBlocked = true;
    assert(
      err.message.includes("AssessmentRevisionAudit records are immutable"),
      "Direct SQL DELETE on revision audit blocked by SQLite trigger"
    );
  }
  assert(revAuditDeleteBlocked, "AssessmentRevisionAudit record cannot be deleted directly via SQL");

  console.log("\n=================================================================");
  console.log(`PHASE 1 TEST SUMMARY: ${passedAssertions} PASSED | ${failedAssertions} FAILED`);
  console.log("=================================================================");

  if (failedAssertions > 0) {
    process.exitCode = 1;
  }
}

runPhase1Tests()
  .catch((err) => {
    console.error("Unhandled test execution error:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      if (testAcademicYearId) {
        await prisma.academicYear.update({
          where: { id: testAcademicYearId },
          data: { isCurrent: false },
        });
      }
    } catch (cleanupError) {
      console.error("AcademicYear fixture cleanup failed:", cleanupError);
      process.exitCode = 1;
    } finally {
      await prisma.$disconnect();
    }
  });
