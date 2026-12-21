import { PrismaClient } from "@prisma/client";
import fs from "fs";
import path from "path";
import crypto from "crypto";

function sha256(filePath: string) {
  const buf = fs.readFileSync(filePath);
  return {
    hash: crypto.createHash("sha256").update(buf).digest("hex"),
    size: buf.length,
  };
}

function walkCsvs(dir: string, results: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next" || entry.name === ".git") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkCsvs(full, results);
    else if (entry.name.toLowerCase().endsWith(".csv")) results.push(full);
  }
  return results;
}

async function main() {
  const root = "G:/rpihm-campusos";
  console.log("=== DATABASE FINGERPRINTS ===");
  for (const rel of [
    "prisma/dev.db",
    "prisma/dev.db.pre_notices_migration.bak",
    "prisma/isolated_test.db",
  ]) {
    const info = sha256(path.join(root, rel));
    console.log(`${rel}: ${info.hash} (${info.size} bytes)`);
  }

  console.log("\n=== CSV FILES IN REPO ===");
  const csvs = walkCsvs(root);
  for (const csv of csvs) {
    const lines = fs.readFileSync(csv, "utf8").split(/\r?\n/).filter((l) => l.trim().length > 0);
    console.log(`${csv} -> ${lines.length} non-empty lines`);
    console.log(`  Header: ${lines[0]}`);
    if (lines.length > 1) console.log(`  Sample 1: ${lines[1]}`);
    if (lines.length > 2) console.log(`  Sample 2: ${lines[2]}`);
    // Check distinct names if it looks like a faculty roster
    if (lines.length > 5) {
      const headerCols = lines[0].split(",").map((c) => c.trim().toLowerCase());
      const nameIdx = headerCols.findIndex((c) => c.includes("name"));
      if (nameIdx >= 0) {
        const names = new Set(lines.slice(1).map((l) => (l.split(",")[nameIdx] || "").trim()));
        console.log(`  Distinct values in '${headerCols[nameIdx]}': ${names.size} (across ${lines.length - 1} data rows)`);
      }
    }
  }

  // Read-only Prisma inspection on dev.db
  const devPrisma = new PrismaClient({
    datasources: { db: { url: `file:${root}/prisma/dev.db?mode=ro` } },
  });

  try {
    console.log("\n=== DEV.DB TABLE COUNTS & PROVENANCE (READ-ONLY) ===");
    const [
      users,
      students,
      staff,
      depts,
      progs,
      sems,
      divs,
      subjects,
      enrolments,
      assignments,
      attSessions,
      attRecords,
      timetable,
      examSessions,
      assessComps,
      assessEntries,
      examSummaries,
      feeStructs,
      feeInvoices,
      feeReceipts,
      notices,
      events,
      delReqs,
      ays,
    ] = await Promise.all([
      devPrisma.userAccount.findMany({ select: { id: true, email: true, role: true, isActive: true, staffId: true, studentId: true } }),
      devPrisma.student.findMany({ select: { id: true, fullName: true, rollNumber: true, prn: true, email: true, status: true, currentSemester: true } }),
      devPrisma.staff.findMany({ select: { id: true, fullName: true, employeeId: true, email: true, departmentId: true, designation: true, status: true } }),
      devPrisma.department.count(),
      devPrisma.programme.count(),
      devPrisma.semester.count(),
      devPrisma.division.count(),
      devPrisma.subject.count(),
      devPrisma.enrolment.findMany({ select: { id: true, studentId: true, academicYearId: true, programmeId: true, semesterId: true, divisionId: true, status: true } }),
      devPrisma.teachingAssignment.count(),
      devPrisma.attendanceSession.count(),
      devPrisma.attendanceRecord.count(),
      devPrisma.timetableEntry.count(),
      devPrisma.examSession.count(),
      devPrisma.assessmentComponent.count(),
      devPrisma.studentAssessmentEntry.count(),
      devPrisma.examResultSummary.count(),
      devPrisma.feeStructure.count(),
      devPrisma.studentFeeInvoice.count(),
      devPrisma.feeReceipt.count(),
      devPrisma.institutionalNotice.count(),
      devPrisma.academicEvent.count(),
      devPrisma.institutionalDeletionRequest.count(),
      devPrisma.academicYear.findMany({ select: { id: true, code: true, isCurrent: true } }),
    ]);

    const sessions = await devPrisma.session.findMany({ select: { id: true, userId: true, createdAt: true, expiresAt: true } });
    console.log(`Active/stored Sessions in dev.db: ${sessions.length}`, JSON.stringify(sessions.slice(-5), null, 2));

    console.log({
      users: users.length,
      students: students.length,
      staff: staff.length,
      depts,
      progs,
      sems,
      divs,
      subjects,
      enrolments: enrolments.length,
      assignments,
      attSessions,
      attRecords,
      timetable,
      examSessions,
      assessComps,
      assessEntries,
      examSummaries,
      feeStructs,
      feeInvoices,
      feeReceipts,
      notices,
      events,
      delReqs,
      ays,
    });

    // Check student provenance patterns
    const studentEmails = students.map((s) => s.email || "");
    const sampleStudents = students.slice(0, 10);
    console.log("\nSample students in dev.db (first 10):", JSON.stringify(sampleStudents, null, 2));
    const studentsWithoutEnrolment = students.filter((s) => !enrolments.some((e) => e.studentId === s.id));
    console.log(`Students without any enrolment in dev.db: ${studentsWithoutEnrolment.length}`);

    const distinctStaffNames = new Set(staff.map((s) => s.fullName));
    console.log(`Staff in dev.db: ${staff.length}, distinct names: ${distinctStaffNames.size}`);
    console.log("Staff sample:", JSON.stringify(staff.slice(0, 10), null, 2));
    console.log("Users in dev.db:", JSON.stringify(users, null, 2));

    // Also inspect isolated_dev.db and isolated_test.db read-only counts
    for (const isoName of ["isolated_dev.db", "isolated_test.db"]) {
      const isoPrisma = new PrismaClient({
        datasources: { db: { url: `file:${root}/prisma/${isoName}?mode=ro` } },
      });
      try {
        const [isoStudents, isoStaff, isoEnrolments] = await Promise.all([
          isoPrisma.student.count(),
          isoPrisma.staff.count(),
          isoPrisma.enrolment.count(),
        ]);
        console.log(`\n${isoName} (read-only): students=${isoStudents}, staff=${isoStaff}, enrolments=${isoEnrolments}`);
      } finally {
        await isoPrisma.$disconnect();
      }
    }
  } finally {
    await devPrisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
