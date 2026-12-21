/**
 * ============================================================================
 * CAMPUSOS ERP — MILESTONE 2D COHORT ACADEMIC YEAR & PROGRESSION CORRECTION
 * VERIFICATION SUITE
 * ============================================================================
 *
 * Verifies all Section F requirements on prisma/isolated_test.db ONLY:
 * 1. One current academic year -> auto-defaults cleanly.
 * 2. Multiple academic years marked current -> requires explicit selection + warning.
 * 3. No current academic year -> requires explicit selection + warning.
 * 4. Explicit selection of SYN-AY26-1795583289853 -> finds fresh eligible student.
 * 5. Fresh eligible student (SYN_MANUAL_ROLL_PASS) appears in preview as eligible.
 * 6. Pending-result student remains blocked in preview.
 * 7. Correct destination Semester 2 is shown.
 * 8. One-semester programme shows configuration explanation, NOT graduation assertion.
 * 9. Preview & execution use identical academic-year selection & server-side revalidation.
 * 10. Operational DB & backup remain byte-for-byte invariant.
 */

process.env.DATABASE_URL = "file:G:/rpihm-campusos/prisma/isolated_test.db";
(process.env as Record<string, string | undefined>).NODE_ENV = "test";

import crypto from "crypto";
import fs from "fs";
import { PrismaClient } from "@prisma/client";
import { StudentRepository } from "../src/lib/dal/studentRepository";
import { resolveCohortAcademicYearSelection } from "../src/lib/utils/cohortAcademicYear";

const prisma = new PrismaClient({
  datasources: { db: { url: "file:G:/rpihm-campusos/prisma/isolated_test.db" } },
});

let passed = 0;
let failed = 0;

function assert(cond: boolean, msg: string) {
  if (cond) {
    passed++;
    console.log(`  ✓ PASS: ${msg}`);
  } else {
    failed++;
    console.error(`  ✗ FAIL: ${msg}`);
  }
}

async function main() {
  console.log("=================================================================");
  console.log("MILESTONE 2D — COHORT ACADEMIC YEAR & PROGRESSION CORRECTION TESTS");
  console.log("Target Database: prisma/isolated_test.db ONLY");
  console.log("=================================================================\n");

  const devDbPath = "prisma/dev.db";
  const bakDbPath = "prisma/dev.db.pre_notices_migration.bak";
  const initialDevHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const initialBakHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");

  // --- 1-3. Academic Year Selection Resolution Logic ---
  console.log("1. Testing Academic Year Resolution Logic (1, Multiple, 0 current)...");
  const singleRes = resolveCohortAcademicYearSelection([
    { id: "ay1", code: "AY25", name: "2025-26", isCurrent: false },
    { id: "ay2", code: "AY26", name: "2026-27", isCurrent: true },
  ]);
  assert(singleRes.status === "SINGLE_CURRENT", "Single current year detected");
  assert(singleRes.defaultAcademicYearId === "ay2", "Defaults to the single current year ID");
  assert(singleRes.warning === null, "No warning when exactly one current year exists");

  const multiRes = resolveCohortAcademicYearSelection([
    { id: "ay1", code: "AY25", name: "2025-26", isCurrent: true },
    { id: "ay2", code: "AY26", name: "2026-27", isCurrent: true },
  ]);
  assert(multiRes.status === "MULTIPLE_CURRENT", "Multiple current years detected");
  assert(multiRes.defaultAcademicYearId === "", "Does not silently select first year when multiple are current");
  assert(
    Boolean(multiRes.warning && multiRes.warning.includes("Administrative Configuration Warning")),
    "Emits administrative configuration warning for multiple current years"
  );

  const noneRes = resolveCohortAcademicYearSelection([
    { id: "ay1", code: "AY25", name: "2025-26", isCurrent: false },
    { id: "ay2", code: "AY26", name: "2026-27", isCurrent: false },
  ]);
  assert(noneRes.status === "NO_CURRENT", "No current year detected");
  assert(noneRes.defaultAcademicYearId === "", "Requires explicit selection when no current year exists");
  assert(
    Boolean(noneRes.warning && noneRes.warning.includes("No active current academic year")),
    "Emits administrative configuration warning when no current year exists"
  );

  // --- 4-7. Explicit Selection of SYN-AY26-1795583289853 & Fresh Student Preview ---
  console.log("\n2. Testing Explicit SYN-AY26 Preview for Fresh Synthetic Eligible Student...");
  const freshStudent = await prisma.student.findUnique({
    where: { id: "4eb133b8-2a4d-4a2d-9c30-bf2d02840cc6" },
    include: { enrolments: true },
  });
  assert(Boolean(freshStudent), "Fresh synthetic student (4eb133b8-2a4d-4a2d-9c30-bf2d02840cc6) exists in isolated_test.db");

  const enr = freshStudent!.enrolments[0];
  const previewSyn = await StudentRepository.previewCohortProgression({
    programmeId: enr.programmeId,
    semesterId: enr.semesterId,
    academicYearId: enr.academicYearId, // Explicit SYN-AY26-1795583289853
  });

  assert(previewSyn.success === true && Boolean(previewSyn.data), "Preview succeeds with explicit SYN-AY26");
  const pData = previewSyn.data!;
  assert(pData.sourceAcademicYear.code === "SYN-AY26-1795583289853", "Preview sourceAcademicYear matches SYN-AY26-1795583289853");
  assert(pData.destinationSemester?.semesterNumber === 2, "Destination semester is Semester 2");
  assert(pData.isFinalSemester === false, "isFinalSemester is false when Semester 2 exists");
  assert((pData.sourceProgramme.semesterCount ?? 0) === 2, "sourceProgramme.semesterCount reflects actual 2 configured semesters");

  const freshCandidate = pData.candidates.find((c) => c.id === freshStudent!.id);
  assert(Boolean(freshCandidate), "Fresh eligible student appears in candidate preview");
  assert(freshCandidate?.isEligible === true, "Fresh eligible student is marked isEligible = true");
  assert(freshCandidate?.statusLabel === "Eligible for Promotion", "Fresh eligible student has statusLabel 'Eligible for Promotion'");

  const pendingCandidate = pData.candidates.find((c) => c.fullName.includes("SYN_TEST_UNPUBLISHED"));
  assert(Boolean(pendingCandidate), "Pending-result student appears in candidate preview");
  assert(pendingCandidate?.isEligible === false, "Pending-result student remains blocked (isEligible = false)");
  assert(pendingCandidate?.statusLabel === "Awaiting Results", "Pending-result student shows 'Awaiting Results'");

  // --- 8. One-Semester Programme Configuration Explanation ---
  console.log("\n3. Testing One-Semester Programme Missing Destination Semester Behaviour...");
  const oneSemProg = await prisma.programme.findFirst({
    where: { code: "BCA-1795515725176" },
    include: { semesters: true },
  });
  if (oneSemProg && oneSemProg.semesters.length === 1) {
    const oneSemPreview = await StudentRepository.previewCohortProgression({
      programmeId: oneSemProg.id,
      semesterId: oneSemProg.semesters[0].id,
      academicYearId: enr.academicYearId,
    });
    assert(oneSemPreview.success === true, "Preview succeeds for 1-semester programme");
    assert(oneSemPreview.data?.isFinalSemester === true, "isFinalSemester is true when no Sem 2 exists");
    assert(oneSemPreview.data?.destinationSemester === null, "destinationSemester is null when no Sem 2 exists");
    assert(oneSemPreview.data?.sourceProgramme.semesterCount === 1, "Reports actual configured semesterCount = 1");
  } else {
    assert(false, "Expected 1-semester programme BCA-1795515725176 in isolated_test.db");
  }

  // --- 9. Server-Side Revalidation & Source AY Consistency in Execute ---
  console.log("\n4. Testing Server-Side Revalidation & Execution Academic Year Isolation...");
  const ts = Date.now();
  const createdIds: {
    ay1?: string;
    ayWrong?: string;
    dept?: string;
    prog?: string;
    sem1?: string;
    sem2?: string;
    div1?: string;
    div2?: string;
    student?: string;
    session?: string;
  } = {};

  try {
    const ay1 = await prisma.academicYear.create({
      data: {
        code: `TMP-AY1-${ts}`,
        name: `Temp AY1 ${ts}`,
        startDate: new Date("2026-06-01"),
        endDate: new Date("2027-05-31"),
        isCurrent: false,
      },
    });
    createdIds.ay1 = ay1.id;

    const ayWrong = await prisma.academicYear.create({
      data: {
        code: `TMP-AYW-${ts}`,
        name: `Temp AY Wrong ${ts}`,
        startDate: new Date("2025-06-01"),
        endDate: new Date("2026-05-31"),
        isCurrent: false,
      },
    });
    createdIds.ayWrong = ayWrong.id;

    const dept = await prisma.department.create({
      data: { code: `TMP-DEP-${ts}`, name: `Temp Dept ${ts}` },
    });
    createdIds.dept = dept.id;

    const prog = await prisma.programme.create({
      data: {
        code: `TMP-PRG-${ts}`,
        name: `Temp Prog ${ts}`,
        degreeLevel: "UNDERGRADUATE",
        durationYears: 3,
        departmentId: dept.id,
      },
    });
    createdIds.prog = prog.id;

    const sem1 = await prisma.semester.create({
      data: { programmeId: prog.id, semesterNumber: 1, termType: "ODD" },
    });
    const sem2 = await prisma.semester.create({
      data: { programmeId: prog.id, semesterNumber: 2, termType: "EVEN" },
    });
    createdIds.sem1 = sem1.id;
    createdIds.sem2 = sem2.id;

    const div1 = await prisma.division.create({
      data: { semesterId: sem1.id, name: "Div A", maxCapacity: 60 },
    });
    const div2 = await prisma.division.create({
      data: { semesterId: sem2.id, name: "Div A", maxCapacity: 60 },
    });
    createdIds.div1 = div1.id;
    createdIds.div2 = div2.id;

    const student = await prisma.student.create({
      data: {
        rollNumber: `TMP_ROLL_${ts}`,
        prn: `TMP_PRN_${ts}`,
        fullName: `Temp Progression Student ${ts}`,
        email: `tmp_${ts}@campusos.internal`,
        phone: "9999999999",
        dob: new Date("2005-01-01"),
        currentSemester: 1,
        status: "ACTIVE",
      },
    });
    createdIds.student = student.id;

    const enrTmp = await prisma.enrolment.create({
      data: {
        studentId: student.id,
        academicYearId: ay1.id,
        programmeId: prog.id,
        semesterId: sem1.id,
        divisionId: div1.id,
        status: "ENROLLED",
      },
    });

    const examSession = await prisma.examSession.create({
      data: {
        sessionCode: `TMP-EXM-${ts}`,
        name: `Temp Exam ${ts}`,
        sessionType: "REGULAR",
        academicYearId: ay1.id,
        startDate: new Date("2026-11-01"),
        endDate: new Date("2026-11-20"),
        status: "PUBLISHED",
      },
    });
    createdIds.session = examSession.id;

    await prisma.examResultSummary.create({
      data: {
        examSessionId: examSession.id,
        studentId: student.id,
        enrolmentId: enrTmp.id,
        semesterId: sem1.id,
        totalMaxMarks: 100,
        totalMarksObtained: 80,
        percentage: 80,
        sgpa: 8.5,
        letterGrade: "A",
        resultStatus: "PASSED",
        approvalStatus: "PUBLISHED",
        publishedAt: new Date(),
      },
    });

    // 9a. Execution with WRONG sourceAcademicYearId must fail that candidate cleanly
    const wrongAyExec = await StudentRepository.executeCohortProgression({
      studentIds: [student.id],
      sourceSemesterId: sem1.id,
      sourceAcademicYearId: ayWrong.id,
      destinationAcademicYearId: ay1.id,
      destinationSemesterId: sem2.id,
      destinationDivisionId: div2.id,
    });
    assert(
      wrongAyExec.success === true &&
        wrongAyExec.data?.successfulIds.length === 0 &&
        wrongAyExec.data?.failedRecords[0]?.code === "SOURCE_ENROLMENT_NOT_FOUND",
      "executeCohortProgression blocks candidate when sourceAcademicYearId does not match student's active enrolment"
    );

    // 9b. Execution with MATCHING sourceAcademicYearId succeeds atomically
    const matchAyExec = await StudentRepository.executeCohortProgression({
      studentIds: [student.id],
      sourceSemesterId: sem1.id,
      sourceAcademicYearId: ay1.id,
      destinationAcademicYearId: ay1.id,
      destinationSemesterId: sem2.id,
      destinationDivisionId: div2.id,
    });
    assert(
      matchAyExec.success === true && matchAyExec.data?.successfulIds.includes(student.id) === true,
      "executeCohortProgression advances candidate when sourceAcademicYearId matches preview selection"
    );
  } finally {
    // Clean up only our explicitly namespaced temporary records
    if (createdIds.student) {
      await prisma.examResultSummary.deleteMany({ where: { studentId: createdIds.student } });
      await prisma.enrolment.deleteMany({ where: { studentId: createdIds.student } });
      await prisma.student.deleteMany({ where: { id: createdIds.student } });
    }
    if (createdIds.session) await prisma.examSession.deleteMany({ where: { id: createdIds.session } });
    if (createdIds.div1 || createdIds.div2) {
      await prisma.division.deleteMany({
        where: { id: { in: [createdIds.div1, createdIds.div2].filter(Boolean) as string[] } },
      });
    }
    if (createdIds.sem1 || createdIds.sem2) {
      await prisma.semester.deleteMany({
        where: { id: { in: [createdIds.sem1, createdIds.sem2].filter(Boolean) as string[] } },
      });
    }
    if (createdIds.prog) await prisma.programme.deleteMany({ where: { id: createdIds.prog } });
    if (createdIds.dept) await prisma.department.deleteMany({ where: { id: createdIds.dept } });
    if (createdIds.ay1 || createdIds.ayWrong) {
      await prisma.academicYear.deleteMany({
        where: { id: { in: [createdIds.ay1, createdIds.ayWrong].filter(Boolean) as string[] } },
      });
    }
  }

  // --- 10. Verify Fresh Manual Eligible Fixture Remains Untouched & Operational DB Invariant ---
  const freshAfter = await prisma.student.findUnique({
    where: { id: "4eb133b8-2a4d-4a2d-9c30-bf2d02840cc6" },
    include: { enrolments: true },
  });
  assert(
    freshAfter?.currentSemester === 1 &&
      freshAfter.enrolments.length === 1 &&
      freshAfter.enrolments[0].status === "ENROLLED",
    "Fresh manual fixture SYN_MANUAL_ROLL_PASS remains untouched in Sem 1 ENROLLED"
  );

  const finalDevHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const finalBakHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");
  assert(finalDevHash === initialDevHash, "Operational database (prisma/dev.db) SHA-256 invariant");
  assert(finalBakHash === initialBakHash, "Immutable backup SHA-256 invariant");

  console.log(`\n=================================================================`);
  console.log(`AY SELECTION & PROGRESSION CORRECTION SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log(`=================================================================\n`);
  if (failed > 0) process.exit(1);
}

main()
  .catch((err) => {
    console.error("Test aborted with error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
