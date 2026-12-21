import crypto from "crypto";
import fs from "fs";
import { PrismaClient } from "@prisma/client";

const testPrisma = new PrismaClient({
  datasources: { db: { url: "file:G:/rpihm-campusos/prisma/isolated_test.db" } },
});

const devPrisma = new PrismaClient({
  datasources: { db: { url: "file:G:/rpihm-campusos/prisma/dev.db" } },
});

async function main() {
  console.log("=== 1. VERIFYING PROGRESSION TRANSACTION IN prisma/isolated_test.db ===");

  const prog = await testPrisma.programme.findFirst({
    where: { code: "SYN-PRG-A-1795583289853" },
    include: {
      semesters: {
        orderBy: { semesterNumber: "asc" },
        include: { divisions: true },
      },
    },
  });

  if (!prog) {
    throw new Error("SYN-PRG-A-1795583289853 not found in isolated_test.db");
  }

  const enrolments = await testPrisma.enrolment.findMany({
    where: { programmeId: prog.id },
    include: {
      student: true,
      semester: true,
      division: true,
      academicYear: true,
    },
    orderBy: [{ student: { rollNumber: "asc" } }, { semester: { semesterNumber: "asc" } }],
  });

  const byStudent = new Map<string, typeof enrolments>();
  for (const e of enrolments) {
    const arr = byStudent.get(e.studentId) || [];
    arr.push(e);
    byStudent.set(e.studentId, arr);
  }

  console.log(`Programme: ${prog.code} (${prog.id}) — Total students in cohort: ${byStudent.size}`);
  const progressed: Array<{ id: string; rollNumber: string; fullName: string; isSynthetic: boolean }> = [];

  for (const [stdId, stdEnrs] of byStudent.entries()) {
    const std = stdEnrs[0].student;
    const isSynthetic =
      std.rollNumber.startsWith("SYN_") || std.fullName.startsWith("SYN_");
    const sem1Enrs = stdEnrs.filter((e) => e.semester.semesterNumber === 1);
    const sem2Enrs = stdEnrs.filter((e) => e.semester.semesterNumber === 2);

    const enrSummary = stdEnrs
      .map(
        (e) =>
          `Sem ${e.semester.semesterNumber}: ${e.status} (Div: ${e.division.name}, AY: ${e.academicYear.code})`
      )
      .join(" | ");

    console.log(
      `  - [${std.rollNumber}] ${std.fullName} (UUID: ${stdId}, synthetic=${isSynthetic}, currentSem=${std.currentSemester}): ${enrSummary}`
    );

    if (
      sem1Enrs.some((e) => e.status === "COMPLETED") &&
      sem2Enrs.some((e) => e.status === "ENROLLED")
    ) {
      progressed.push({
        id: stdId,
        rollNumber: std.rollNumber,
        fullName: std.fullName,
        isSynthetic,
      });
    }
  }

  console.log(`\nProgressed students count in SYN-PRG-A-1795583289853: ${progressed.length}`);
  for (const p of progressed) {
    console.log(`  PROGRESSED: ${p.id} | ${p.rollNumber} | ${p.fullName} | synthetic=${p.isSynthetic}`);
  }

  // Check if previewCohortProgression on Sem 1 of SYN-PRG-A-1795583289853 now excludes them
  process.env.DATABASE_URL = "file:G:/rpihm-campusos/prisma/isolated_test.db";
  const { StudentRepository } = await import("../src/lib/dal/studentRepository");
  const sem1 = prog.semesters.find((s) => s.semesterNumber === 1)!;
  const ayId = enrolments[0].academicYearId;
  const previewSem1 = await StudentRepository.previewCohortProgression({
    programmeId: prog.id,
    semesterId: sem1.id,
    academicYearId: ayId,
  });
  console.log(
    `\nRepeat previewCohortProgression on Sem 1 (AY: ${enrolments[0].academicYear.code}): totalCandidates=${previewSem1.data?.summary.totalCandidates}, eligible=${previewSem1.data?.summary.eligibleCount}`
  );
  for (const c of previewSem1.data?.candidates || []) {
    console.log(`  Remaining Sem 1 candidate: [${c.rollNumber}] isEligible=${c.isEligible} (${c.statusLabel})`);
  }

  // Check dev.db does not contain SYN_MANUAL_ROLL_PASS or SYN-PRG-A-1795583289853
  const devProg = await devPrisma.programme.findFirst({ where: { code: "SYN-PRG-A-1795583289853" } });
  const devFresh = await devPrisma.student.findUnique({ where: { id: "4eb133b8-2a4d-4a2d-9c30-bf2d02840cc6" } });
  console.log(`\nOperational DB (prisma/dev.db) check: SYN-PRG-A=${Boolean(devProg)}, SYN_MANUAL_ROLL_PASS=${Boolean(devFresh)}`);

  console.log("\n=== 2. INVESTIGATING ACADEMIC YEARS IN prisma/isolated_test.db ===");
  const allAys = await testPrisma.academicYear.findMany({
    orderBy: [{ createdAt: "asc" }],
  });
  const currentAys = allAys.filter((a) => a.isCurrent);
  const nonCurrentAys = allAys.filter((a) => !a.isCurrent);
  console.log(`Total AcademicYear records in isolated_test.db: ${allAys.length}`);
  console.log(`  isCurrent = true:  ${currentAys.length}`);
  console.log(`  isCurrent = false: ${nonCurrentAys.length}`);

  const prefixCounts: Record<string, number> = {};
  for (const a of currentAys) {
    const prefix = a.code.replace(/-\d+$/, "");
    prefixCounts[prefix] = (prefixCounts[prefix] || 0) + 1;
  }
  console.log("  isCurrent=true breakdown by prefix:", JSON.stringify(prefixCounts));

  console.log("\nAll AcademicYear records (ID | Code | Name | Start..End | isCurrent):");
  for (const a of allAys) {
    console.log(
      `  ${a.id} | ${a.code} | ${a.name} | ${a.startDate.toISOString().slice(0, 10)}..${a.endDate.toISOString().slice(0, 10)} | isCurrent=${a.isCurrent}`
    );
  }

  console.log("\n=== Operational DB (prisma/dev.db) AcademicYears ===");
  const devAys = await devPrisma.academicYear.findMany({ orderBy: [{ startDate: "asc" }] });
  console.log(`Total AcademicYear records in dev.db: ${devAys.length}`);
  for (const a of devAys) {
    console.log(
      `  ${a.id} | ${a.code} | ${a.name} | ${a.startDate.toISOString().slice(0, 10)}..${a.endDate.toISOString().slice(0, 10)} | isCurrent=${a.isCurrent}`
    );
  }

  const devHash = crypto.createHash("sha256").update(fs.readFileSync("prisma/dev.db")).digest("hex");
  const bakHash = crypto.createHash("sha256").update(fs.readFileSync("prisma/dev.db.pre_notices_migration.bak")).digest("hex");
  console.log(`\nHashes:\n  prisma/dev.db: ${devHash}\n  backup:        ${bakHash}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await testPrisma.$disconnect();
    await devPrisma.$disconnect();
  });
