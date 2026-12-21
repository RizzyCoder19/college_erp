import crypto from "crypto";
import fs from "fs";
import { PrismaClient } from "@prisma/client";

async function main() {
  const devDbPath = "prisma/dev.db";
  const bakDbPath = "prisma/dev.db.pre_notices_migration.bak";
  const initialDevDbHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const initialBakDbHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");

  const db = new PrismaClient({
    datasources: { db: { url: "file:G:/rpihm-campusos/prisma/isolated_test.db" } },
  });

  // Find the latest active synthetic fixtures context
  const prog = await db.programme.findFirst({
    where: { code: { startsWith: "SYN-PRG-A" } },
    orderBy: { createdAt: "desc" },
    include: {
      department: true,
      semesters: {
        orderBy: { semesterNumber: "asc" },
        include: { divisions: true },
      },
    },
  });

  if (!prog) throw new Error("Synthetic programme not found in isolated_test.db");

  const sem1 = prog.semesters.find((s) => s.semesterNumber === 1);
  if (!sem1) throw new Error("Semester 1 not found");
  const div1A = sem1.divisions.find((d) => d.name === "Division A") || sem1.divisions[0];

  const ay = await db.academicYear.findFirst({
    where: { code: { startsWith: "SYN-AY26" } },
    orderBy: { createdAt: "desc" },
  });
  if (!ay) throw new Error("Synthetic Academic Year not found");

  const examSession = await db.examSession.findFirst({
    where: { sessionCode: { startsWith: "SYN-SEE" } },
    orderBy: { createdAt: "desc" },
  });
  if (!examSession) throw new Error("Synthetic Exam Session not found");

  const subj101 = await db.subject.findFirst({
    where: { code: { startsWith: "SYN-SUB-101" } },
    orderBy: { createdAt: "desc" },
  });

  // Check if fresh eligible fixture already exists
  const existingFresh = await db.student.findFirst({
    where: { rollNumber: "SYN_MANUAL_ROLL_PASS" },
    include: {
      enrolments: { include: { semester: true, division: true } },
      examResultSummaries: true,
    },
  });

  let freshStudent = existingFresh;

  if (!freshStudent) {
    const timestamp = Date.now();
    freshStudent = await db.student.create({
      data: {
        rollNumber: "SYN_MANUAL_ROLL_PASS",
        prn: `SYN_MANUAL_PRN_${timestamp}`,
        fullName: "SYN_TEST_FRESH_ELIGIBLE Student (Manual Test)",
        email: `syn_manual_fresh_${timestamp}@campusos.internal`,
        phone: "9876543999",
        dob: new Date("2004-06-15"),
        currentSemester: 1,
        status: "ACTIVE",
      },
      include: {
        enrolments: { include: { semester: true, division: true } },
        examResultSummaries: true,
      },
    });

    // Create single active enrolment in Semester 1
    const enrolment = await db.enrolment.create({
      data: {
        studentId: freshStudent.id,
        academicYearId: ay.id,
        programmeId: prog.id,
        semesterId: sem1.id,
        divisionId: div1A.id,
        status: "ENROLLED",
      },
    });

    // Create published passing ExamResultSummary
    const resultSummary = await db.examResultSummary.create({
      data: {
        examSessionId: examSession.id,
        studentId: freshStudent.id,
        enrolmentId: enrolment.id,
        semesterId: sem1.id,
        totalMaxMarks: 200,
        totalMarksObtained: 175,
        percentage: 87.5,
        sgpa: 9.0,
        letterGrade: "A+",
        resultStatus: "PASSED",
        approvalStatus: "PUBLISHED",
        publishedAt: new Date(),
      },
    });

    if (subj101) {
      await db.subjectResultEntry.create({
        data: {
          resultSummaryId: resultSummary.id,
          subjectId: subj101.id,
          totalMaxMarks: 100,
          totalMarksObtained: 88,
          credits: 4,
          gradePoint: 9.0,
          letterGrade: "A+",
          status: "PASS",
        },
      });
    }
  }

  // Refetch to display exact status
  const verifiedFresh = await db.student.findUnique({
    where: { rollNumber: "SYN_MANUAL_ROLL_PASS" },
    include: {
      enrolments: { include: { semester: true, division: true, programme: true, academicYear: true } },
      examResultSummaries: { include: { examSession: true } },
    },
  });

  console.log("=== FRESH SYNTHETIC ELIGIBLE CANDIDATE CREATED & VERIFIED ===");
  console.log({
    id: verifiedFresh?.id,
    fullName: verifiedFresh?.fullName,
    rollNumber: verifiedFresh?.rollNumber,
    prn: verifiedFresh?.prn,
    currentSemester: verifiedFresh?.currentSemester,
    status: verifiedFresh?.status,
    programme: verifiedFresh?.enrolments[0]?.programme?.code,
    semester: verifiedFresh?.enrolments[0]?.semester?.semesterNumber,
    division: verifiedFresh?.enrolments[0]?.division?.name,
    enrolmentStatus: verifiedFresh?.enrolments[0]?.status,
    totalEnrolments: verifiedFresh?.enrolments.length,
    examSession: verifiedFresh?.examResultSummaries[0]?.examSession?.sessionCode,
    resultStatus: verifiedFresh?.examResultSummaries[0]?.resultStatus,
    approvalStatus: verifiedFresh?.examResultSummaries[0]?.approvalStatus,
  });

  // Verify dev.db remains untouched
  const finalDevDbHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const finalBakDbHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");
  if (finalDevDbHash !== initialDevDbHash || finalBakDbHash !== initialBakDbHash) {
    throw new Error("CRITICAL: Operational database or backup hash altered!");
  }

  console.log("\nDATABASE INTEGRITY CONFIRMED:");
  console.log("Operational DB (prisma/dev.db) SHA-256 byte-for-byte invariant:", finalDevDbHash);
  console.log("Immutable Backup SHA-256 byte-for-byte invariant:", finalBakDbHash);

  await db.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
