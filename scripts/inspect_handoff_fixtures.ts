import { PrismaClient } from "@prisma/client";

async function main() {
  const testDb = new PrismaClient({ datasources: { db: { url: "file:G:/rpihm-campusos/prisma/isolated_test.db" } } });
  const devDb = new PrismaClient({ datasources: { db: { url: "file:G:/rpihm-campusos/prisma/dev.db" } } });

  const testStudents = await testDb.student.findMany({
    where: { rollNumber: { startsWith: "SYN_TEST_ROLL_" } },
    include: {
      enrolments: {
        include: { academicYear: true, programme: true, semester: true, division: true },
        orderBy: { enrolledAt: "asc" },
      },
      examResultSummaries: {
        include: { examSession: true, subjectResults: { include: { subject: true } } },
      },
    },
    orderBy: { rollNumber: "asc" },
  });

  console.log("=== SYNTHETIC FIXTURES IN prisma/isolated_test.db ===");
  console.log("Total Count:", testStudents.length);
  for (const s of testStudents) {
    const enr = s.enrolments[0];
    const ex = s.examResultSummaries[0];
    console.log({
      id: s.id,
      fullName: s.fullName,
      rollNumber: s.rollNumber,
      prn: s.prn,
      currentSemester: s.currentSemester,
      academicYear: enr?.academicYear?.code,
      programme: enr?.programme?.code,
      sourceSemester: enr?.semester?.semesterNumber,
      sourceDivision: enr?.division?.name,
      sessionCode: ex?.examSession?.sessionCode ?? "NO_SESSION",
      resultStatus: ex?.resultStatus ?? "NO_RECORD",
      approvalStatus: ex?.approvalStatus ?? "NO_RECORD",
      enrolmentsCount: s.enrolments.length,
      enrolmentStatuses: s.enrolments.map(e => `${e.semester.semesterNumber}: ${e.status} (${e.division?.name})`),
    });
  }

  const devCount = await devDb.student.count({
    where: { rollNumber: { startsWith: "SYN_TEST_" } },
  });
  console.log("\n=== SYNTHETIC RECORDS IN prisma/dev.db ===");
  console.log("Count in dev.db:", devCount);

  await testDb.$disconnect();
  await devDb.$disconnect();
}

main();
