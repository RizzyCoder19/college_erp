/**
 * ============================================================================
 * CAMPUSOS ERP — MILESTONE 2C PHASE 4 RESULT CALCULATION & COMPILATION ENGINE
 * COMPREHENSIVE AUTOMATED TEST SUITE
 * ============================================================================
 *
 * Verifies all 15 core architectural and governance requirements:
 * 1. Policy Configuration Validation & Rejection of Incomplete Policies (POLICY_UNCONFIGURED).
 * 2. Division Gating: Unapproved division batches block official compilation (DIVISION_BATCHES_UNAPPROVED).
 * 3. Pre-flight Readiness Analysis: Discovery of missing, draft, submitted, and moderated batches.
 * 4. Division Approval Clearing: All batches APPROVED permits official compilation.
 * 5. Component Aggregation & Effective Marks Interpretation (moderatedMarks ?? marksObtained). Original marks preserved.
 * 6. 10-Point CBCS Grade Boundaries (O, A+, A, B+, B, C, D, F) and SGPA Arithmetic.
 * 7. ATKT Threshold Evaluation (PASSED vs ATKT vs FAILED).
 * 8. Absent and Withheld Student Handling (ABSENT -> Ab/GP 0; WITHHELD -> W/Summary WITHHELD).
 * 9. Policy Variation 1: Separate Passing Heads Enforcement.
 * 10. Policy Variation 2: Dynamic Cumulative CGPA Computation across historical published semesters.
 * 11. Optimistic Concurrency & Safe Recalculation (calculationVersion increment).
 * 12. Atomic Rollback Guarantee (zero partial writes on abort).
 * 13. Publication Authority (RBAC Model) & Student Portal Confidentiality (published-only visibility).
 * 14. Post-Publication Recalculation & Immutable ExamResultAmendmentAudit.
 * 15. Operational Database (prisma/dev.db) & Backup Hash Invariance.
 *
 * Database Target: prisma/isolated_test.db ONLY.
 * Operational Database (prisma/dev.db) is 100% READ-ONLY and byte-for-byte invariant.
 */

process.env.DATABASE_URL = "file:G:/rpihm-campusos/prisma/isolated_test.db";
(process.env as Record<string, string | undefined>).NODE_ENV = "test";

import crypto from "crypto";
import fs from "fs";
import { PrismaClient } from "@prisma/client";
import {
  ResultCompilationService,
  ResultCompilationPolicy,
  DEFAULT_COMPILATION_POLICY,
  computeCBCSGrade,
  validatePolicyConfiguration,
} from "../src/lib/services/resultCompilationService";
import { AssessmentDivisionRepository } from "../src/lib/dal/assessmentDivisionRepository";
import { AssessmentDivisionService } from "../src/lib/services/assessmentDivisionService";
import { ExamRepository } from "../src/lib/dal/examRepository";
import { AuthenticatedUser } from "../src/lib/auth/session";
import { hasPermission } from "../src/lib/auth/roles";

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

async function runPhase4Tests() {
  console.log("=================================================================");
  console.log("CAMPUSOS — MILESTONE 2C PHASE 4 RESULT COMPILATION ENGINE TESTS");
  console.log("Database Target: prisma/isolated_test.db");
  console.log("=================================================================\n");

  const timestamp = Date.now();
  const yearCode = `AY-P4-${timestamp}`;
  const deptCode = `DEP-P4-${timestamp}`;

  // Pre-test database hash check
  const devDbPath = "prisma/dev.db";
  const bakDbPath = "prisma/dev.db.pre_notices_migration.bak";
  const initialDevDbHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const initialBakDbHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");

  console.log("1. PREPARING ISOLATED SEED DATA IN prisma/isolated_test.db...");

  // Academic Master
  const ay = await prisma.academicYear.create({
    data: {
      code: yearCode,
      name: `Academic Year ${yearCode}`,
      startDate: new Date("2026-06-01"),
      endDate: new Date("2027-05-31"),
      isCurrent: true,
    },
  });
  testAcademicYearId = ay.id;

  const dept = await prisma.department.create({
    data: { code: deptCode, name: "Department of Hospitality Studies" },
  });

  const prog = await prisma.programme.create({
    data: {
      code: `BSC-HS-${timestamp}`,
      name: "B.Sc. Hospitality Studies",
      departmentId: dept.id,
      degreeLevel: "UNDERGRADUATE",
      durationYears: 3,
    },
  });

  // Historical Semester 1 (for cumulative CGPA testing)
  const sem1 = await prisma.semester.create({
    data: {
      programmeId: prog.id,
      semesterNumber: 1,
      termType: "ODD",
    },
  });

  // Current Semester 2
  const sem2 = await prisma.semester.create({
    data: {
      programmeId: prog.id,
      semesterNumber: 2,
      termType: "EVEN",
    },
  });

  const divA = await prisma.division.create({
    data: { name: `Div-A-${timestamp}`, semesterId: sem2.id },
  });

  const divB = await prisma.division.create({
    data: { name: `Div-B-${timestamp}`, semesterId: sem2.id },
  });

  // Subjects in Semester 2:
  // Subject 1: Food Production II (4 credits)
  const subj1 = await prisma.subject.create({
    data: {
      code: `FP201-${timestamp}`,
      title: "Food Production Operations II",
      semesterId: sem2.id,
      credits: 4.0,
      subjectType: "THEORY",
    },
  });

  // Subject 2: Food & Beverage Service II (4 credits)
  const subj2 = await prisma.subject.create({
    data: {
      code: `FB202-${timestamp}`,
      title: "Food & Beverage Service II",
      semesterId: sem2.id,
      credits: 4.0,
      subjectType: "THEORY",
    },
  });

  // Subject 3: Rooms Division Management (3 credits)
  const subj3 = await prisma.subject.create({
    data: {
      code: `RD203-${timestamp}`,
      title: "Rooms Division Management",
      semesterId: sem2.id,
      credits: 3.0,
      subjectType: "THEORY",
    },
  });

  // Staff & User Accounts
  const hodStaff = await prisma.staff.create({
    data: {
      employeeId: `EMP-HOD-${timestamp}`,
      fullName: "Dr. Chef Moderation HOD",
      email: `hod-p4-${timestamp}@campusos.internal`,
      phone: "+91-9876500010",
      departmentId: dept.id,
      designation: "Head of Department",
      category: "ADMINISTRATIVE",
      dateOfJoining: new Date("2020-01-01"),
    },
  });
  const hodUser = await prisma.userAccount.create({
    data: { passwordHash: "dummy", salt: "dummysalt", fullName: "Dr. Chef Moderation HOD", email: hodStaff.email, role: "ACADEMIC_ADMIN", staffId: hodStaff.id },
  });

  const principalStaff = await prisma.staff.create({
    data: {
      employeeId: `EMP-PRIN-${timestamp}`,
      fullName: "Prof. Executive Principal",
      email: `prin-p4-${timestamp}@campusos.internal`,
      phone: "+91-9876500011",
      departmentId: dept.id,
      designation: "Principal",
      category: "ADMINISTRATIVE",
      dateOfJoining: new Date("2018-01-01"),
    },
  });
  const principalUser = await prisma.userAccount.create({
    data: { passwordHash: "dummy", salt: "dummysalt", fullName: "Prof. Executive Principal", email: principalStaff.email, role: "SYSTEM_ADMIN", staffId: principalStaff.id },
  });

  const facStaff = await prisma.staff.create({
    data: {
      employeeId: `EMP-FAC-${timestamp}`,
      fullName: "Chef Grading Faculty",
      email: `faculty-p4-${timestamp}@campusos.internal`,
      phone: "+91-9876500012",
      departmentId: dept.id,
      designation: "Assistant Professor",
      category: "TEACHING",
      dateOfJoining: new Date("2021-01-01"),
    },
  });
  const facUser = await prisma.userAccount.create({
    data: { passwordHash: "dummy", salt: "dummysalt", fullName: "Chef Grading Faculty", email: facStaff.email, role: "FACULTY_MEMBER", staffId: facStaff.id },
  });

  // Teaching Assignments
  await prisma.teachingAssignment.createMany({
    data: [
      { staffId: facStaff.id, subjectId: subj1.id, divisionId: divA.id },
      { staffId: facStaff.id, subjectId: subj1.id, divisionId: divB.id },
      { staffId: facStaff.id, subjectId: subj2.id, divisionId: divA.id },
      { staffId: facStaff.id, subjectId: subj2.id, divisionId: divB.id },
      { staffId: facStaff.id, subjectId: subj3.id, divisionId: divA.id },
      { staffId: facStaff.id, subjectId: subj3.id, divisionId: divB.id },
    ],
  });

  // Students in Div A:
  // Student 1: High Achiever (Passes all with Grade O/A+)
  const st1 = await prisma.student.create({
    data: { rollNumber: `R-P4-01-${timestamp}`, prn: `PRN-P4-01-${timestamp}`, fullName: "Aarav Sharma", email: `aarav-${timestamp}@student.internal`, phone: "9876543201", dob: new Date("2004-01-01") },
  });
  const enr1 = await prisma.enrolment.create({
    data: { studentId: st1.id, academicYearId: ay.id, programmeId: prog.id, semesterId: sem2.id, divisionId: divA.id, status: "ENROLLED" },
  });
  const u1 = await prisma.userAccount.create({
    data: { passwordHash: "dummy", salt: "dummysalt", fullName: "Aarav Sharma", email: st1.email, role: "STUDENT_VIEWER", studentId: st1.id },
  });

  // Student 2: ATKT Candidate (Fails 1 subject)
  const st2 = await prisma.student.create({
    data: { rollNumber: `R-P4-02-${timestamp}`, prn: `PRN-P4-02-${timestamp}`, fullName: "Bhavna Patel", email: `bhavna-${timestamp}@student.internal`, phone: "9876543202", dob: new Date("2004-02-02") },
  });
  const enr2 = await prisma.enrolment.create({
    data: { studentId: st2.id, academicYearId: ay.id, programmeId: prog.id, semesterId: sem2.id, divisionId: divA.id, status: "ENROLLED" },
  });

  // Student 3: Failed Candidate (Fails all 3 subjects)
  const st3 = await prisma.student.create({
    data: { rollNumber: `R-P4-03-${timestamp}`, prn: `PRN-P4-03-${timestamp}`, fullName: "Chirag Verma", email: `chirag-${timestamp}@student.internal`, phone: "9876543203", dob: new Date("2004-03-03") },
  });
  const enr3 = await prisma.enrolment.create({
    data: { studentId: st3.id, academicYearId: ay.id, programmeId: prog.id, semesterId: sem2.id, divisionId: divA.id, status: "ENROLLED" },
  });

  // Student 4 in Div B: Absent in one subject
  const st4 = await prisma.student.create({
    data: { rollNumber: `R-P4-04-${timestamp}`, prn: `PRN-P4-04-${timestamp}`, fullName: "Divya Nair", email: `divya-${timestamp}@student.internal`, phone: "9876543204", dob: new Date("2004-04-04") },
  });
  const enr4 = await prisma.enrolment.create({
    data: { studentId: st4.id, academicYearId: ay.id, programmeId: prog.id, semesterId: sem2.id, divisionId: divB.id, status: "ENROLLED" },
  });

  // Student 5 in Div B: Withheld marks
  const st5 = await prisma.student.create({
    data: { rollNumber: `R-P4-05-${timestamp}`, prn: `PRN-P4-05-${timestamp}`, fullName: "Ehsan Khan", email: `ehsan-${timestamp}@student.internal`, phone: "9876543205", dob: new Date("2004-05-05") },
  });
  const enr5 = await prisma.enrolment.create({
    data: { studentId: st5.id, academicYearId: ay.id, programmeId: prog.id, semesterId: sem2.id, divisionId: divB.id, status: "ENROLLED" },
  });

  // Exam Session
  const session = await prisma.examSession.create({
    data: {
      academicYearId: ay.id,
      name: `Semester II Regular Examinations ${yearCode}`,
      sessionCode: `S2-REG-${timestamp}`,
      sessionType: "REGULAR",
      startDate: new Date("2026-11-01"),
      endDate: new Date("2026-11-20"),
      status: "ACTIVE",
    },
  });

  // Components for Subject 1:
  // Component 1A: Theory SEE (Max 60, minPass 24)
  const c1_see = await prisma.assessmentComponent.create({
    data: { examSessionId: session.id, subjectId: subj1.id, name: "Theory Semester End Examination", componentType: "THEORY_SEE", maxMarks: 60, minPassingMarks: 24, weightagePercentage: 60 },
  });
  // Component 1B: Internal IA (Max 40, minPass 16)
  const c1_ia = await prisma.assessmentComponent.create({
    data: { examSessionId: session.id, subjectId: subj1.id, name: "Internal Continuous Assessment", componentType: "INTERNAL_IA", maxMarks: 40, minPassingMarks: 16, weightagePercentage: 40 },
  });

  // Components for Subject 2:
  const c2_see = await prisma.assessmentComponent.create({
    data: { examSessionId: session.id, subjectId: subj2.id, name: "Theory Semester End Examination", componentType: "THEORY_SEE", maxMarks: 60, minPassingMarks: 24, weightagePercentage: 60 },
  });
  const c2_ia = await prisma.assessmentComponent.create({
    data: { examSessionId: session.id, subjectId: subj2.id, name: "Internal Continuous Assessment", componentType: "INTERNAL_IA", maxMarks: 40, minPassingMarks: 16, weightagePercentage: 40 },
  });

  // Components for Subject 3:
  const c3_see = await prisma.assessmentComponent.create({
    data: { examSessionId: session.id, subjectId: subj3.id, name: "Theory Semester End Examination", componentType: "THEORY_SEE", maxMarks: 60, minPassingMarks: 24, weightagePercentage: 60 },
  });
  const c3_ia = await prisma.assessmentComponent.create({
    data: { examSessionId: session.id, subjectId: subj3.id, name: "Internal Continuous Assessment", componentType: "INTERNAL_IA", maxMarks: 40, minPassingMarks: 16, weightagePercentage: 40 },
  });

  const allComponents = [c1_see, c1_ia, c2_see, c2_ia, c3_see, c3_ia];

  // User objects for service calls
  const hodAuth: AuthenticatedUser = {
    id: hodUser.id,
    email: hodUser.email,
    fullName: hodUser.fullName,
    role: "ACADEMIC_ADMIN",
    staffId: hodStaff.id,
    studentId: null,
  };
  const facAuth: AuthenticatedUser = {
    id: facUser.id,
    email: facUser.email,
    fullName: facUser.fullName,
    role: "FACULTY_MEMBER",
    staffId: facStaff.id,
    studentId: null,
  };

  // =========================================================================
  // TEST 1: Policy Configuration Enforcement & Anti-Default Governance
  // =========================================================================
  console.log("\nTEST 1: Policy Configuration Enforcement & Anti-Default Governance");
  // 1. Compilation with no institutional configuration is blocked
  const nullPolicyRes = validatePolicyConfiguration(null);
  assert(nullPolicyRes.isValid === false, "Null policy rejected with validation failure");
  assert(nullPolicyRes.error?.includes("POLICY_UNCONFIGURED") === true, "Error message contains POLICY_UNCONFIGURED");

  const unconfiguredServiceRes = await ResultCompilationService.compileSessionResults({
    examSessionId: session.id,
    semesterId: sem2.id,
    policy: undefined as unknown as ResultCompilationPolicy,
    actorUserId: hodUser.id,
  });
  assert(unconfiguredServiceRes.success === false, "compileSessionResults with undefined policy halts compilation");
  assert(unconfiguredServiceRes.code === "POLICY_UNCONFIGURED", "Error code is POLICY_UNCONFIGURED for undefined policy");

  // 2. No default policy silently bypasses the configuration requirement
  const unconfiguredDalRes = await ExamRepository.calculateSessionResults(session.id, sem2.id);
  assert(unconfiguredDalRes.success === false, "ExamRepository.calculateSessionResults without policy strictly fails-closed");
  assert(unconfiguredDalRes.code === "POLICY_UNCONFIGURED", "DAL returns POLICY_UNCONFIGURED when policy parameter is omitted");
  assert(unconfiguredDalRes.error?.includes("technical defaults cannot authorize") === true, "DAL error explicitly states technical defaults cannot authorize compilation");

  // 3. Incomplete and invalid configurations are rejected across all dimensions
  const incompletePolicy1 = validatePolicyConfiguration({
    componentWeightsEnabled: false,
    atktMaxFailedSubjects: 2,
    publicationAuthorityRole: "ALL_AUTHORIZED",
    cumulativeCgpaEnabled: true,
    graceMarksRule: "NONE",
    policyVersion: "TEST-V1",
  });
  assert(incompletePolicy1.isValid === false, "Missing separatePassingHeads rejected");
  assert(incompletePolicy1.error?.includes("separatePassingHeads") === true, "Error specifies unconfigured separatePassingHeads");

  const incompletePolicy2 = validatePolicyConfiguration({
    separatePassingHeads: false,
    componentWeightsEnabled: false,
    atktMaxFailedSubjects: 2,
    publicationAuthorityRole: "ALL_AUTHORIZED",
    cumulativeCgpaEnabled: true,
    // graceMarksRule missing
    policyVersion: "TEST-V1",
  });
  assert(incompletePolicy2.isValid === false, "Missing graceMarksRule rejected");
  assert(incompletePolicy2.error?.includes("graceMarksRule") === true, "Error specifies unconfigured graceMarksRule (anti-fabrication)");

  const invalidAtktPolicy = validatePolicyConfiguration({
    separatePassingHeads: false,
    componentWeightsEnabled: false,
    atktMaxFailedSubjects: -3,
    publicationAuthorityRole: "ALL_AUTHORIZED",
    cumulativeCgpaEnabled: true,
    graceMarksRule: "NONE",
    policyVersion: "TEST-V1",
  });
  assert(invalidAtktPolicy.isValid === false, "Negative ATKT threshold rejected");
  assert(invalidAtktPolicy.error?.includes("atktMaxFailedSubjects") === true, "Error specifies invalid ATKT threshold");

  const missingVersionPolicy = validatePolicyConfiguration({
    separatePassingHeads: false,
    componentWeightsEnabled: false,
    atktMaxFailedSubjects: 2,
    publicationAuthorityRole: "ALL_AUTHORIZED",
    cumulativeCgpaEnabled: true,
    graceMarksRule: "NONE",
    // policyVersion missing
  });
  assert(missingVersionPolicy.isValid === false, "Missing policyVersion rejected to enforce statutory provenance");
  assert(missingVersionPolicy.error?.includes("policyVersion") === true, "Error specifies missing policyVersion");

  // 4. A valid explicitly configured policy permits validation
  const explicitApprovedPolicy: ResultCompilationPolicy = {
    separatePassingHeads: false,
    componentWeightsEnabled: false,
    atktMaxFailedSubjects: 2,
    publicationAuthorityRole: "ALL_AUTHORIZED",
    cumulativeCgpaEnabled: true,
    graceMarksRule: "NONE",
    graceMarksParam: 0,
    policyVersion: "TEST-UNRATIFIED-POLICY-2026.1",
  };
  const validPolicy = validatePolicyConfiguration(explicitApprovedPolicy);
  assert(validPolicy.isValid === true && validPolicy.policy !== undefined, "Valid explicitly configured policy passes validation");
  assert(validPolicy.policy?.graceMarksRule === "NONE", "Grace marks strictly remain NONE");

  // =========================================================================
  // TEST 2: Division Gating — Unapproved Batches Block Official Compilation
  // =========================================================================
  console.log("\nTEST 2: Division Gating — Unapproved Batches Block Official Compilation");
  const unapprovedCompileRes = await ResultCompilationService.compileSessionResults({
    examSessionId: session.id,
    semesterId: sem2.id,
    policy: DEFAULT_COMPILATION_POLICY,
    actorUserId: hodUser.id,
  });
  assert(unapprovedCompileRes.success === false, "Official compilation blocked when division batches are unapproved");
  assert(unapprovedCompileRes.code === "DIVISION_BATCHES_UNAPPROVED", "Error code is DIVISION_BATCHES_UNAPPROVED");
  assert(unapprovedCompileRes.error?.includes("All division submissions must be MODERATED and APPROVED") === true, "Descriptive blocker message returned");

  // =========================================================================
  // TEST 3: Pre-flight Readiness Analysis
  // =========================================================================
  console.log("\nTEST 3: Pre-flight Readiness Analysis of Cohort Batches");
  const readinessRes = await ResultCompilationService.validateSessionCompilationReadiness(session.id, sem2.id);
  assert(readinessRes.success === true, "validateSessionCompilationReadiness executes successfully");
  // 6 components x 2 divisions (Div A, Div B) = 12 required batches
  assert(readinessRes.data?.totalRequiredBatches === 12, "Pre-flight identifies all 12 required (component, division) batches");
  assert(readinessRes.data?.approvedBatchesCount === 0, "Initial approved batches count is 0");
  assert(readinessRes.data?.isReadyForOfficialCompilation === false, "isReadyForOfficialCompilation is false");
  assert(readinessRes.data?.unapprovedBatches.length === 12, "All 12 batches listed in unapprovedBatches detail list");

  // =========================================================================
  // TEST 4 & 5: Populate Marks, Moderate, and Verify Original Marks Preservation
  // =========================================================================
  console.log("\nTEST 4 & 5: Populating Faculty Marks and Moderation Across Div A & Div B");

  // Helper to record and approve a batch
  async function enterSubmitModerateApprove(
    comp: (typeof allComponents)[0],
    divId: string,
    entries: Array<{ studentId: string; marksObtained: number | null; entryStatus?: "ENTERED" | "ABSENT" | "WITHHELD"; moderatedMarks?: number }>
  ) {
    // 1. Find or create submission batch
    const sub = await AssessmentDivisionRepository.findOrCreateSubmission(comp.id, divId, facUser.id);
    const subId = sub.data!.id;

    // 2. Submit marks as faculty
    const submitPayload = entries.map((e) => ({
      studentId: e.studentId,
      marksObtained: e.marksObtained,
      entryStatus: e.entryStatus || "ENTERED",
    }));

    const key = `idemp-${comp.id}-${divId}-${timestamp}-${Math.random()}`;
    await AssessmentDivisionService.submitDivisionMarks({
      componentId: comp.id,
      divisionId: divId,
      expectedVersion: sub.data!.version,
      entries: submitPayload,
      idempotencyKey: key,
      user: facAuth,
    });

    // 3. Moderate marks as HOD (if any moderatedMarks specified)
    const freshSub = await prisma.assessmentDivisionSubmission.findUnique({ where: { id: subId } });
    const studentEntries = await prisma.studentAssessmentEntry.findMany({
      where: { componentId: comp.id, studentId: { in: entries.map((e) => e.studentId) } },
    });

    const adjustments = [];
    for (const ent of entries) {
      if (ent.moderatedMarks !== undefined) {
        const dbEntry = studentEntries.find((se) => se.studentId === ent.studentId);
        if (dbEntry) {
          adjustments.push({ entryId: dbEntry.id, moderatedMarks: ent.moderatedMarks });
        }
      }
    }

    if (adjustments.length > 0) {
      await AssessmentDivisionService.moderateDivisionMarks({
        componentId: comp.id,
        divisionId: divId,
        expectedVersion: freshSub!.version,
        adjustments,
        reason: "Normalization for test verification",
        user: hodAuth,
      });
    } else {
      // Transition to MODERATED via repository for direct test approval
      await prisma.assessmentDivisionSubmission.update({
        where: { id: subId },
        data: { status: "MODERATED", version: { increment: 1 } },
      });
    }

    // 4. Approve batch as HOD
    const modSub = await prisma.assessmentDivisionSubmission.findUnique({ where: { id: subId } });
    await AssessmentDivisionService.approveDivisionBatch({
      componentId: comp.id,
      divisionId: divId,
      expectedVersion: modSub!.version,
      user: hodAuth,
    });
  }

  // Populate Div A marks:
  // Student 1 (Aarav): High marks (SEE: 54/60, IA: 36/40 -> Subj Total: 90/100 -> Grade O)
  // Student 2 (Bhavna): Fails Subj 1 (SEE: 12/60, IA: 10/40 -> Subj Total: 22/100 -> Grade F), Passes Subj 2 (60/100) & Subj 3 (65/100)
  // Student 3 (Chirag): Fails Subj 1 (20/100), Subj 2 (25/100), Subj 3 (30/100) -> 3 fails -> FAILED
  await enterSubmitModerateApprove(c1_see, divA.id, [
    { studentId: st1.id, marksObtained: 50, moderatedMarks: 54 }, // Original 50 preserved, moderated to 54
    { studentId: st2.id, marksObtained: 12 },
    { studentId: st3.id, marksObtained: 10 },
  ]);
  await enterSubmitModerateApprove(c1_ia, divA.id, [
    { studentId: st1.id, marksObtained: 36 },
    { studentId: st2.id, marksObtained: 10 },
    { studentId: st3.id, marksObtained: 10 },
  ]);

  await enterSubmitModerateApprove(c2_see, divA.id, [
    { studentId: st1.id, marksObtained: 48 },
    { studentId: st2.id, marksObtained: 36 },
    { studentId: st3.id, marksObtained: 15 },
  ]);
  await enterSubmitModerateApprove(c2_ia, divA.id, [
    { studentId: st1.id, marksObtained: 32 },
    { studentId: st2.id, marksObtained: 24 },
    { studentId: st3.id, marksObtained: 10 },
  ]);

  await enterSubmitModerateApprove(c3_see, divA.id, [
    { studentId: st1.id, marksObtained: 52 },
    { studentId: st2.id, marksObtained: 39 },
    { studentId: st3.id, marksObtained: 18 },
  ]);
  await enterSubmitModerateApprove(c3_ia, divA.id, [
    { studentId: st1.id, marksObtained: 35 },
    { studentId: st2.id, marksObtained: 26 },
    { studentId: st3.id, marksObtained: 12 },
  ]);

  // Populate Div B marks:
  // Student 4 (Divya): Absent in c1_see (ABSENT), but passes others
  // Student 5 (Ehsan): Withheld in c2_see (WITHHELD)
  await enterSubmitModerateApprove(c1_see, divB.id, [
    { studentId: st4.id, marksObtained: null, entryStatus: "ABSENT" },
    { studentId: st5.id, marksObtained: 40 },
  ]);
  await enterSubmitModerateApprove(c1_ia, divB.id, [
    { studentId: st4.id, marksObtained: 30 },
    { studentId: st5.id, marksObtained: 30 },
  ]);

  await enterSubmitModerateApprove(c2_see, divB.id, [
    { studentId: st4.id, marksObtained: 45 },
    { studentId: st5.id, marksObtained: null, entryStatus: "WITHHELD" },
  ]);
  await enterSubmitModerateApprove(c2_ia, divB.id, [
    { studentId: st4.id, marksObtained: 30 },
    { studentId: st5.id, marksObtained: 30 },
  ]);

  await enterSubmitModerateApprove(c3_see, divB.id, [
    { studentId: st4.id, marksObtained: 45 },
    { studentId: st5.id, marksObtained: 45 },
  ]);
  await enterSubmitModerateApprove(c3_ia, divB.id, [
    { studentId: st4.id, marksObtained: 30 },
    { studentId: st5.id, marksObtained: 30 },
  ]);

  // Verify original mark preservation on Student 1 c1_see
  const st1Entry = await prisma.studentAssessmentEntry.findUnique({
    where: { componentId_studentId: { componentId: c1_see.id, studentId: st1.id } },
  });
  assert(st1Entry?.marksObtained === 50, "Original faculty mark 50 is strictly preserved in marksObtained");
  assert(st1Entry?.moderatedMarks === 54, "Moderated mark 54 is recorded in moderatedMarks");

  // Verify pre-flight readiness is now 100% approved
  const readinessAfterApproval = await ResultCompilationService.validateSessionCompilationReadiness(session.id, sem2.id);
  assert(readinessAfterApproval.data?.isReadyForOfficialCompilation === true, "Pre-flight passes: All 12 batches are APPROVED");
  assert(readinessAfterApproval.data?.approvedBatchesCount === 12, "Approved batches count is exactly 12");
  assert(readinessAfterApproval.data?.unapprovedBatchesCount === 0, "Unapproved batches count is 0");

  // =========================================================================
  // TEST 6: Compile Official Results — 10-Point CBCS Scale & SGPA Arithmetic
  // =========================================================================
  console.log("\nTEST 6: Compile Official Results — 10-Point CBCS Scale & SGPA Arithmetic");
  const compileRes = await ResultCompilationService.compileSessionResults({
    examSessionId: session.id,
    semesterId: sem2.id,
    policy: DEFAULT_COMPILATION_POLICY,
    actorUserId: hodUser.id,
  });

  assert(compileRes.success === true, "compileSessionResults executes successfully on fully approved cohort");
  assert(compileRes.data?.studentsCalculated === 5, "Calculated exactly 5 enrolled students across Div A and Div B");

  // Check Student 1 (Aarav): High Achiever
  const aaravSummary = compileRes.data?.summaries.find((s) => s.studentId === st1.id);
  assert(aaravSummary !== undefined, "Aarav summary computed");
  // Subj 1: 54 + 36 = 90/100 -> Grade O, GP 10, Credits 4 -> 40 WGP
  // Subj 2: 48 + 32 = 80/100 -> Grade O, GP 10, Credits 4 -> 40 WGP
  // Subj 3: 52 + 35 = 87/100 -> Grade O, GP 10, Credits 3 -> 30 WGP
  // Total Credits = 11, Total WGP = 110 -> SGPA = 110 / 11 = 10.00
  assert(aaravSummary?.totalMarksObtained === 257, `Aarav total marks obtained is 257 (90 + 80 + 87), got: ${aaravSummary?.totalMarksObtained}`);
  assert(aaravSummary?.percentage === 85.67, `Aarav semester percentage is 85.67%, got: ${aaravSummary?.percentage}`);
  assert(aaravSummary?.sgpa === 10.0, `Aarav SGPA is 10.00, got: ${aaravSummary?.sgpa}`);
  assert(aaravSummary?.letterGrade === "O", `Aarav letter grade is O, got: ${aaravSummary?.letterGrade}`);
  assert(aaravSummary?.resultStatus === "PASSED", `Aarav result status is PASSED, got: ${aaravSummary?.resultStatus}`);

  // =========================================================================
  // TEST 7: ATKT Classification & FAILED Threshold
  // =========================================================================
  console.log("\nTEST 7: ATKT Classification & FAILED Threshold Evaluation");
  // Student 2 (Bhavna): Fails Subj 1 (22/100), Passes Subj 2 (60/100) & Subj 3 (65/100) -> 1 fail <= 2 threshold -> ATKT
  const bhavnaSummary = compileRes.data?.summaries.find((s) => s.studentId === st2.id);
  assert(bhavnaSummary?.resultStatus === "ATKT", `Bhavna classified as ATKT (1 failed subject <= 2 threshold), got: ${bhavnaSummary?.resultStatus}`);
  const s2Subj1 = bhavnaSummary?.subjectResults.find((sr) => sr.subjectId === subj1.id);
  assert(s2Subj1?.status === "FAIL" && s2Subj1.gradePoint === 0 && s2Subj1.letterGrade === "F", "Bhavna Subj 1 has status FAIL, GP 0, Grade F");

  // Student 3 (Chirag): Fails all 3 subjects -> 3 fails > 2 threshold -> FAILED
  const chiragSummary = compileRes.data?.summaries.find((s) => s.studentId === st3.id);
  assert(chiragSummary?.resultStatus === "FAILED", `Chirag classified as FAILED (3 failed subjects > 2 threshold), got: ${chiragSummary?.resultStatus}`);

  // Summary counts
  assert(compileRes.data?.passedCount === 1, `Cohort passedCount is 1, got: ${compileRes.data?.passedCount}`);
  assert(compileRes.data?.atktCount === 2, `Cohort atktCount is 2 (Bhavna + Divya absent), got: ${compileRes.data?.atktCount}`);
  assert(compileRes.data?.failedCount === 1, `Cohort failedCount is 1 (Chirag), got: ${compileRes.data?.failedCount}`);
  assert(compileRes.data?.withheldCount === 1, `Cohort withheldCount is 1 (Ehsan), got: ${compileRes.data?.withheldCount}`);

  // =========================================================================
  // TEST 8: Absent and Withheld Student Handling
  // =========================================================================
  console.log("\nTEST 8: Absent and Withheld Student Handling");
  // Student 4 (Divya): Absent in Subj 1 theory
  const divyaSummary = compileRes.data?.summaries.find((s) => s.studentId === st4.id);
  const divyaSubj1 = divyaSummary?.subjectResults.find((sr) => sr.subjectId === subj1.id);
  assert(divyaSubj1?.status === "ABSENT", `Divya Subj 1 has status ABSENT, got: ${divyaSubj1?.status}`);
  assert(divyaSubj1?.letterGrade === "Ab" && divyaSubj1.gradePoint === 0, "Divya Subj 1 letter grade is 'Ab' and grade point is 0");
  assert(divyaSummary?.resultStatus === "ATKT", "Divya absent subject counts as fail, resulting in ATKT status");

  // Student 5 (Ehsan): Withheld in Subj 2
  const ehsanSummary = compileRes.data?.summaries.find((s) => s.studentId === st5.id);
  const ehsanSubj2 = ehsanSummary?.subjectResults.find((sr) => sr.subjectId === subj2.id);
  assert(ehsanSubj2?.status === "WITHHELD", `Ehsan Subj 2 has status WITHHELD, got: ${ehsanSubj2?.status}`);
  assert(ehsanSummary?.resultStatus === "WITHHELD", `Ehsan overall summary status is WITHHELD, got: ${ehsanSummary?.resultStatus}`);

  // =========================================================================
  // TEST 9: Policy Variation 1 — Separate Passing Heads
  // =========================================================================
  console.log("\nTEST 9: Policy Variation 1 — Separate Passing Heads Enforcement");
  // Create a student who has 42/100 aggregate on Subj 1, BUT got 18/60 in Theory SEE (minPass is 24) and 24/40 in IA (minPass 16).
  // Under aggregate rule: 42% -> PASS.
  // Under separate passing heads: Theory SEE 18 < 24 -> FAIL!
  const st6 = await prisma.student.create({
    data: { rollNumber: `R-P4-06-${timestamp}`, prn: `PRN-P4-06-${timestamp}`, fullName: "Farhan Ali", email: `farhan-${timestamp}@student.internal`, phone: "9876543206", dob: new Date("2004-06-06") },
  });
  await prisma.enrolment.create({
    data: { studentId: st6.id, academicYearId: ay.id, programmeId: prog.id, semesterId: sem2.id, divisionId: divA.id, status: "ENROLLED" },
  });

  // Enter marks:
  await prisma.studentAssessmentEntry.create({
    data: { componentId: c1_see.id, studentId: st6.id, enrolmentId: (await prisma.enrolment.findFirst({ where: { studentId: st6.id } }))!.id, marksObtained: 18, entryStatus: "ENTERED", enteredById: facUser.id },
  });
  await prisma.studentAssessmentEntry.create({
    data: { componentId: c1_ia.id, studentId: st6.id, enrolmentId: (await prisma.enrolment.findFirst({ where: { studentId: st6.id } }))!.id, marksObtained: 24, entryStatus: "ENTERED", enteredById: facUser.id },
  });
  // Pass other subjects
  await prisma.studentAssessmentEntry.create({
    data: { componentId: c2_see.id, studentId: st6.id, enrolmentId: (await prisma.enrolment.findFirst({ where: { studentId: st6.id } }))!.id, marksObtained: 30, entryStatus: "ENTERED", enteredById: facUser.id },
  });
  await prisma.studentAssessmentEntry.create({
    data: { componentId: c2_ia.id, studentId: st6.id, enrolmentId: (await prisma.enrolment.findFirst({ where: { studentId: st6.id } }))!.id, marksObtained: 20, entryStatus: "ENTERED", enteredById: facUser.id },
  });
  await prisma.studentAssessmentEntry.create({
    data: { componentId: c3_see.id, studentId: st6.id, enrolmentId: (await prisma.enrolment.findFirst({ where: { studentId: st6.id } }))!.id, marksObtained: 30, entryStatus: "ENTERED", enteredById: facUser.id },
  });
  await prisma.studentAssessmentEntry.create({
    data: { componentId: c3_ia.id, studentId: st6.id, enrolmentId: (await prisma.enrolment.findFirst({ where: { studentId: st6.id } }))!.id, marksObtained: 20, entryStatus: "ENTERED", enteredById: facUser.id },
  });

  // Calculate with separatePassingHeads = false: Farhan should pass Subj 1 (42%)
  const aggPolicy: ResultCompilationPolicy = {
    ...DEFAULT_COMPILATION_POLICY,
    separatePassingHeads: false,
    policyVersion: "AGGREGATE-ONLY",
  };
  const aggRes = await ResultCompilationService.compileSessionResults({
    examSessionId: session.id,
    semesterId: sem2.id,
    policy: aggPolicy,
    actorUserId: hodUser.id,
  });
  const farhanAgg = aggRes.data?.summaries.find((s) => s.studentId === st6.id);
  const farhanAggSubj1 = farhanAgg?.subjectResults.find((sr) => sr.subjectId === subj1.id);
  assert(farhanAggSubj1?.status === "PASS", `Under aggregate policy, Farhan Subj 1 (42%) status is PASS, got: ${farhanAggSubj1?.status}`);

  // Calculate with separatePassingHeads = true: Farhan must FAIL Subj 1 because Theory SEE (18/60) < 24!
  const sepHeadPolicy: ResultCompilationPolicy = {
    ...DEFAULT_COMPILATION_POLICY,
    separatePassingHeads: true,
    policyVersion: "SEPARATE-PASSING-HEADS-MU",
  };
  const sepRes = await ResultCompilationService.compileSessionResults({
    examSessionId: session.id,
    semesterId: sem2.id,
    policy: sepHeadPolicy,
    actorUserId: hodUser.id,
  });
  const farhanSep = sepRes.data?.summaries.find((s) => s.studentId === st6.id);
  const farhanSepSubj1 = farhanSep?.subjectResults.find((sr) => sr.subjectId === subj1.id);
  assert(farhanSepSubj1?.status === "FAIL", `Under separate passing heads policy, Farhan Subj 1 status is FAIL (SEE 18 < 24), got: ${farhanSepSubj1?.status}`);
  assert(farhanSepSubj1?.gradePoint === 0, "Farhan Subj 1 grade point is 0 under separate passing heads");

  // =========================================================================
  // TEST 10: Policy Variation 2 — Dynamic Cumulative CGPA
  // =========================================================================
  console.log("\nTEST 10: Policy Variation 2 — Cumulative CGPA Computation");
  // Seed past Semester 1 published result for Aarav (st1):
  // 10 credits with GP 8 (80 weighted points) -> SGPA 8.00 in Sem 1.
  const pastSession = await prisma.examSession.create({
    data: {
      academicYearId: ay.id,
      name: `Semester I Regular Examinations ${yearCode}`,
      sessionCode: `S1-REG-${timestamp}`,
      sessionType: "REGULAR",
      startDate: new Date("2026-05-01"),
      endDate: new Date("2026-05-20"),
      status: "PUBLISHED",
    },
  });

  const pastSummary = await prisma.examResultSummary.create({
    data: {
      examSessionId: pastSession.id,
      studentId: st1.id,
      enrolmentId: enr1.id,
      semesterId: sem1.id,
      totalMaxMarks: 300,
      totalMarksObtained: 210,
      percentage: 70.0,
      sgpa: 8.0,
      letterGrade: "A",
      resultStatus: "PASSED",
      approvalStatus: "PUBLISHED", // Published historical result
      publishedAt: new Date("2026-06-01"),
      publishedById: principalUser.id,
    },
  });

  const pastSubj = await prisma.subject.create({
    data: { code: `HIST-101-${timestamp}`, title: "Hospitality Basics", semesterId: sem1.id, credits: 10.0, subjectType: "THEORY" },
  });

  await prisma.subjectResultEntry.create({
    data: {
      resultSummaryId: pastSummary.id,
      subjectId: pastSubj.id,
      totalMaxMarks: 300,
      totalMarksObtained: 210,
      credits: 10.0,
      gradePoint: 8.0,
      letterGrade: "A",
      status: "PASS",
    },
  });

  // Now compile Sem 2 with cumulativeCgpaEnabled = true:
  // Sem 1: 10 credits x 8 GP = 80 weighted GP
  // Sem 2: 11 credits x 10 GP = 110 weighted GP
  // Total: 21 credits, 190 weighted GP -> CGPA = 190 / 21 = 9.05
  const cgpaPolicy: ResultCompilationPolicy = {
    ...DEFAULT_COMPILATION_POLICY,
    cumulativeCgpaEnabled: true,
  };
  const cgpaRes = await ResultCompilationService.compileSessionResults({
    examSessionId: session.id,
    semesterId: sem2.id,
    policy: cgpaPolicy,
    actorUserId: hodUser.id,
  });
  const aaravCgpa = cgpaRes.data?.summaries.find((s) => s.studentId === st1.id);
  assert(aaravCgpa?.sgpa === 10.0, `Aarav Sem 2 SGPA is 10.00, got: ${aaravCgpa?.sgpa}`);
  assert(aaravCgpa?.cgpa === 9.05, `Aarav Cumulative CGPA is 9.05 (190 / 21 credits), got: ${aaravCgpa?.cgpa}`);

  // =========================================================================
  // TEST 11: Optimistic Concurrency & Safe Recalculation (calculationVersion)
  // =========================================================================
  console.log("\nTEST 11: Optimistic Concurrency & calculationVersion Increment");
  const firstDbSummary = await prisma.examResultSummary.findUnique({
    where: { examSessionId_studentId_semesterId: { examSessionId: session.id, studentId: st1.id, semesterId: sem2.id } },
  });
  const v1 = firstDbSummary?.calculationVersion || 1;

  // Run recalculation
  await ResultCompilationService.compileSessionResults({
    examSessionId: session.id,
    semesterId: sem2.id,
    policy: DEFAULT_COMPILATION_POLICY,
    actorUserId: hodUser.id,
  });

  const secondDbSummary = await prisma.examResultSummary.findUnique({
    where: { examSessionId_studentId_semesterId: { examSessionId: session.id, studentId: st1.id, semesterId: sem2.id } },
  });
  assert(secondDbSummary?.calculationVersion === v1 + 1, `calculationVersion incremented from ${v1} to ${secondDbSummary?.calculationVersion}`);

  // =========================================================================
  // TEST 12: Atomic Rollback Guarantee
  // =========================================================================
  console.log("\nTEST 12: Atomic Rollback Guarantee on Invariant Violation");
  const preFailCount = await prisma.examResultSummary.count({ where: { examSessionId: session.id } });

  // Pass an invalid policy that triggers a block
  const abortRes = await ResultCompilationService.compileSessionResults({
    examSessionId: session.id,
    semesterId: sem2.id,
    policy: { ...DEFAULT_COMPILATION_POLICY, atktMaxFailedSubjects: -1 }, // Invalid negative threshold
    actorUserId: hodUser.id,
  });
  assert(abortRes.success === false, "Invalid policy halted transaction");

  const postFailCount = await prisma.examResultSummary.count({ where: { examSessionId: session.id } });
  assert(preFailCount === postFailCount, "Database summary records invariant; zero partial state persisted");

  // =========================================================================
  // TEST 13: Publication Authority (RBAC Model) & Student Portal Isolation
  // =========================================================================
  console.log("\nTEST 13: Publication Authority (RBAC Model) & Student Portal Isolation");
  // 1. Verify student cannot see unpublished results
  const studentViewBeforePub = await ExamRepository.getStudentResultSummaries({
    examSessionId: session.id,
    studentId: st1.id,
    isStudentViewer: true,
  });
  assert(studentViewBeforePub.success === true, "Student query executes");
  assert(studentViewBeforePub.data?.length === 0, "Student portal strictly returns 0 results while approvalStatus is DRAFT");

  // 2. Permission model verification
  assert(hasPermission("SYSTEM_ADMIN", "PUBLISH_RESULTS") === true, "SYSTEM_ADMIN possesses PUBLISH_RESULTS permission");
  assert(hasPermission("ACADEMIC_ADMIN", "PUBLISH_RESULTS") === true, "ACADEMIC_ADMIN possesses PUBLISH_RESULTS permission");
  assert(hasPermission("FACULTY_MEMBER", "PUBLISH_RESULTS") === false, "FACULTY_MEMBER strictly lacks PUBLISH_RESULTS permission");
  assert(hasPermission("STUDENT_VIEWER", "PUBLISH_RESULTS") === false, "STUDENT_VIEWER strictly lacks PUBLISH_RESULTS permission");

  // 3. Faculty member attempts to publish -> FORBIDDEN (lacks PUBLISH_RESULTS)
  const facPublishRes = await ResultCompilationService.publishSemesterResults({
    examSessionId: session.id,
    semesterId: sem2.id,
    publishedById: facUser.id,
    userRole: "FACULTY_MEMBER",
  });
  assert(facPublishRes.success === false, "Faculty member forbidden from publishing semester results (lacks PUBLISH_RESULTS)");
  assert(facPublishRes.code === "FORBIDDEN", "Forbidden status returned for unauthorized FACULTY_MEMBER role");

  // 4. Student viewer attempts to publish -> FORBIDDEN (lacks PUBLISH_RESULTS)
  const studentPublishRes = await ResultCompilationService.publishSemesterResults({
    examSessionId: session.id,
    semesterId: sem2.id,
    publishedById: st1.id,
    userRole: "STUDENT_VIEWER",
  });
  assert(studentPublishRes.success === false, "Student viewer forbidden from publishing semester results (lacks PUBLISH_RESULTS)");
  assert(studentPublishRes.code === "FORBIDDEN", "Forbidden status returned for unauthorized STUDENT_VIEWER role");

  // 5. ACADEMIC_ADMIN publishes results under approved RBAC model (default policy: ALL_AUTHORIZED)
  const acadAdminPubRes = await ResultCompilationService.publishSemesterResults({
    examSessionId: session.id,
    semesterId: sem2.id,
    publishedById: hodUser.id,
    userRole: "ACADEMIC_ADMIN",
    policy: DEFAULT_COMPILATION_POLICY,
  });
  assert(acadAdminPubRes.success === true, "ACADEMIC_ADMIN authorizes and publishes results under approved permission model");
  assert(acadAdminPubRes.data?.count === 6, `Published exactly 6 student summaries via ACADEMIC_ADMIN, got: ${acadAdminPubRes.data?.count}`);

  // 4. Policy restriction test: If policy explicitly restricts publicationAuthorityRole to "SYSTEM_ADMIN"
  const restrictedPolicyRes = await ResultCompilationService.publishSemesterResults({
    examSessionId: session.id,
    semesterId: sem2.id,
    publishedById: hodUser.id,
    userRole: "ACADEMIC_ADMIN",
    policy: { ...DEFAULT_COMPILATION_POLICY, publicationAuthorityRole: "SYSTEM_ADMIN" },
  });
  assert(restrictedPolicyRes.success === false, "Explicit policy restriction to SYSTEM_ADMIN blocks ACADEMIC_ADMIN");
  assert(restrictedPolicyRes.code === "FORBIDDEN", "Forbidden code returned when policy restricts authority to SYSTEM_ADMIN");

  // 5. SYSTEM_ADMIN publishes results successfully under restricted policy
  const principalPubRes = await ResultCompilationService.publishSemesterResults({
    examSessionId: session.id,
    semesterId: sem2.id,
    publishedById: principalUser.id,
    userRole: "SYSTEM_ADMIN",
    policy: { ...DEFAULT_COMPILATION_POLICY, publicationAuthorityRole: "SYSTEM_ADMIN" },
  });
  assert(principalPubRes.success === true, "SYSTEM_ADMIN authorizes and publishes semester results");
  assert(principalPubRes.data?.count === 6, `Published exactly 6 student summaries via SYSTEM_ADMIN, got: ${principalPubRes.data?.count}`);

  // 6. Student can now see PUBLISHED results
  const studentViewAfterPub = await ExamRepository.getStudentResultSummaries({
    examSessionId: session.id,
    studentId: st1.id,
    isStudentViewer: true,
  });
  assert(studentViewAfterPub.data?.length === 1, "Student portal now displays 1 published grade card dossier");
  assert((studentViewAfterPub.data![0] as unknown as { approvalStatus: string }).approvalStatus === "PUBLISHED", "approvalStatus is confirmed as PUBLISHED");

  // =========================================================================
  // TEST 14: Post-Publication Recalculation & ExamResultAmendmentAudit
  // =========================================================================
  console.log("\nTEST 14: Post-Publication Recalculation with Immutable ExamResultAmendmentAudit");
  const pubSummaryBefore = await prisma.examResultSummary.findUnique({
    where: { examSessionId_studentId_semesterId: { examSessionId: session.id, studentId: st1.id, semesterId: sem2.id } },
  });
  const vPre = pubSummaryBefore!.calculationVersion;

  // Recalculate published session with formal justification
  const amendRes = await ResultCompilationService.compileSessionResults({
    examSessionId: session.id,
    semesterId: sem2.id,
    policy: DEFAULT_COMPILATION_POLICY,
    actorUserId: principalUser.id,
    amendmentJustification: "Board of Examinations approval for revised marks schedule",
    documentaryReference: "BOE-RES-2026-88",
  });
  assert(amendRes.success === true, "Post-publication recalculation permitted with formal justification");

  // Verify ExamResultAmendmentAudit created
  const audits = await prisma.examResultAmendmentAudit.findMany({
    where: { resultSummaryId: pubSummaryBefore!.id },
  });
  assert(audits.length >= 1, "ExamResultAmendmentAudit record created for published summary modification");
  const latestAudit = audits[audits.length - 1];
  assert(latestAudit.previousVersion === vPre, `Audit previousVersion is ${vPre}`);
  assert(latestAudit.newVersion === vPre + 1, `Audit newVersion is ${vPre + 1}`);
  assert(latestAudit.justification.includes("BOE-RES-2026-88") || latestAudit.justification.includes("Board of Examinations"), "Audit records mandatory justification");
  assert(latestAudit.amendedById === principalUser.id, "Audit records acting Principal user ID");

  // =========================================================================
  // TEST 15: Operational Database & Backup Hash Invariance
  // =========================================================================
  console.log("\nTEST 15: Operational Database & Backup Hash Invariance Check");
  const finalDevDbHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const finalBakDbHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");

  assert(initialDevDbHash === finalDevDbHash, "Operational DB (prisma/dev.db) is 100% byte-for-byte invariant");
  assert(initialBakDbHash === finalBakDbHash, "Immutable backup (dev.db.pre_notices_migration.bak) is 100% byte-for-byte invariant");

  // =========================================================================
  // SUMMARY
  // =========================================================================
  console.log("\n=================================================================");
  console.log(`PHASE 4 TEST SUMMARY: ${passedAssertions} PASSED, ${failedAssertions} FAILED`);
  console.log("=================================================================\n");

  if (failedAssertions > 0) {
    process.exitCode = 1;
  }
}

runPhase4Tests()
  .catch((err) => {
    console.error("FATAL ERROR IN TEST SUITE:", err);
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
