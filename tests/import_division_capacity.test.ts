import assert from "node:assert/strict";
import crypto from "node:crypto";
import path from "node:path";
import prisma from "../src/lib/db";
import {
  approveImportJob,
  createImportJob,
  queueApprovedImportJob,
} from "../src/lib/services/importJobLifecycle";
import { validateImportMapping } from "../src/lib/services/importPreviewService";
import { stageImportCsv } from "../src/lib/services/privateImportFileStaging";
import { processApprovedImportJob } from "../src/lib/services/importProcessingService";

async function main() {
  const dbPath = process.env.IMPORT_CAPACITY_TEST_DB;
  assert.ok(dbPath && process.env.APP_ENV === "test");
  const actual = (await prisma.$queryRaw<Array<{ file: string }>>`PRAGMA database_list`).find((x) => x.file)?.file;
  assert.equal(path.resolve(actual ?? ""), path.resolve(dbPath));

  const uid = (prefix: string) => `cap_${prefix}_${crypto.randomUUID().replaceAll("-", "")}`;
  const adminId = uid("admin");
  await prisma.userAccount.create({
    data: {
      id: adminId,
      email: `${adminId}@example.test`,
      passwordHash: "synthetic-unused",
      salt: "synthetic",
      fullName: "Synthetic Admin",
      role: "SYSTEM_ADMIN",
    },
  });

  const yearId = uid("ay");
  const deptId = uid("dept");
  const progId = uid("prog");
  const semId = uid("sem");
  await prisma.academicYear.create({
    data: {
      id: yearId,
      code: "CAP-2026",
      name: "Capacity Test Year 2026",
      startDate: new Date("2026-06-01Z"),
      endDate: new Date("2027-05-31Z"),
      isCurrent: true,
      status: "ACTIVE",
    },
  });
  await prisma.department.create({ data: { id: deptId, code: "CAP-IT", name: "Capacity Dept" } });
  await prisma.programme.create({
    data: { id: progId, code: "BSCIT", name: "BSc IT", degreeLevel: "UNDERGRADUATE", departmentId: deptId },
  });
  await prisma.semester.create({ data: { id: semId, programmeId: progId, semesterNumber: 1, termType: "ODD" } });

  const divA = uid("divA");
  const divB = uid("divB");
  const divC = uid("divC");
  const divD = uid("divD");
  await prisma.division.create({ data: { id: divA, semesterId: semId, name: "A", maxCapacity: 3 } });
  await prisma.division.create({ data: { id: divB, semesterId: semId, name: "B", maxCapacity: 12 } });
  await prisma.division.create({ data: { id: divC, semesterId: semId, name: "C", maxCapacity: 2 } });
  await prisma.division.create({ data: { id: divD, semesterId: semId, name: "D", maxCapacity: 2 } });

  async function seedEnrolledStudent(prn: string, divisionId: string) {
    const stu = await prisma.student.create({
      data: {
        id: uid("stu"),
        rollNumber: `R-${prn}`,
        prn,
        fullName: `Existing ${prn}`,
        email: `${prn.toLowerCase()}@example.test`,
        phone: "+91-9800000001",
        dob: new Date("2005-01-01Z"),
      },
    });
    await prisma.enrolment.create({
      data: {
        id: uid("enr"),
        studentId: stu.id,
        academicYearId: yearId,
        programmeId: progId,
        semesterId: semId,
        divisionId,
        status: "ENROLLED",
      },
    });
    return stu;
  }

  const studentMap = {
    prn: "PRN",
    rollNumber: "Roll",
    fullName: "Name",
    email: "Email",
    phone: "Phone",
    programmeCode: "Programme",
    academicYearCode: "Year",
    semesterNumber: "Semester",
    divisionName: "Division",
    dob: "DOB",
  };
  const header = "PRN,Roll,Name,Email,Phone,Programme,Year,Semester,Division,DOB";
  const makeRow = (prn: string, divName: string) =>
    `${prn},R-${prn},Student ${prn},${prn.toLowerCase()}@example.test,+91-9876543210,BSCIT,CAP-2026,1,${divName},2005-01-02`;

  async function prepareJob(rows: string[], chunkSize = 100) {
    const csv = `${header}\n${rows.join("\n")}\n`;
    const created = await createImportJob({
      actorId: adminId,
      entityType: "STUDENT",
      sourceFileName: "students.csv",
      idempotencyKey: uid("idem"),
      chunkSize,
    });
    await stageImportCsv({
      actorId: adminId,
      jobId: created.id,
      fileName: "students.csv",
      contentType: "text/csv",
      body: new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(csv));
          controller.close();
        },
      }),
    });
    const preview = await validateImportMapping(adminId, created.id, studentMap);
    assert.ok(preview.previewFingerprint);
    await approveImportJob({
      actorId: adminId,
      jobId: created.id,
      expectedPreviewFingerprint: preview.previewFingerprint!,
    });
    await queueApprovedImportJob(adminId, created.id);
    return created.id;
  }

  // 1. Existing enrolment (1) + 4 rows in same file for Division A (maxCapacity=3) -> 2 committed, 2 rejected
  await seedEnrolledStudent("CAP-A0", divA);
  const jobA = await prepareJob([
    makeRow("CAP-A1", "A"),
    makeRow("CAP-A2", "A"),
    makeRow("CAP-A3", "A"),
    makeRow("CAP-A4", "A"),
  ]);
  const resA = await processApprovedImportJob(jobA);
  assert.equal(resA.status, "COMPLETED_WITH_ERRORS");
  assert.equal(resA.insertedRows, 2, "Only 2 remaining seats should be inserted in Division A");
  assert.equal(resA.rejectedRows, 2, "2 over-capacity rows must be rejected in Division A");
  assert.equal(
    await prisma.enrolment.count({ where: { divisionId: divA, academicYearId: yearId, status: "ENROLLED" } }),
    3
  );
  assert.equal(await prisma.student.count({ where: { prn: { in: ["CAP-A3", "CAP-A4"] } } }), 0);

  const outcomesA = await prisma.importRowOutcome.findMany({
    where: { jobId: jobA },
    orderBy: { rowNumber: "asc" },
  });
  assert.equal(outcomesA[2].status, "REJECTED");
  assert.equal(outcomesA[2].errorCode, "DIVISION_CAPACITY_EXCEEDED");
  assert.equal(outcomesA[2].fieldPath, "divisionName");
  assert.ok(outcomesA[2].safeMessage?.includes("3"), "Rejected row must show clear capacity reason");
  assert.equal(outcomesA[3].status, "REJECTED");
  assert.equal(outcomesA[3].errorCode, "DIVISION_CAPACITY_EXCEEDED");

  // 2. Multi-chunk enforcement in same file (Division B maxCapacity=12, chunkSize=10, 14 rows -> 12 committed, 2 rejected)
  const rowsB = Array.from({ length: 14 }, (_, i) => makeRow(`CAP-B${i + 1}`, "B"));
  const jobB = await prepareJob(rowsB, 10);
  const resB = await processApprovedImportJob(jobB);
  assert.equal(resB.status, "COMPLETED_WITH_ERRORS");
  assert.equal(resB.insertedRows, 12);
  assert.equal(resB.rejectedRows, 2);
  assert.equal(
    await prisma.enrolment.count({ where: { divisionId: divB, academicYearId: yearId, status: "ENROLLED" } }),
    12
  );
  assert.equal(await prisma.student.count({ where: { prn: { in: ["CAP-B13", "CAP-B14"] } } }), 0);

  // 3. Duplicate skipped row must not consume a seat (Division C maxCapacity=2, 1 existing)
  await seedEnrolledStudent("CAP-C0", divC);
  const jobC = await prepareJob([makeRow("CAP-C0", "C"), makeRow("CAP-C1", "C")]);
  const resC = await processApprovedImportJob(jobC);
  assert.equal(resC.duplicateRows, 1);
  assert.equal(resC.insertedRows, 1);
  assert.equal(resC.rejectedRows, 0);
  assert.equal(
    await prisma.enrolment.count({ where: { divisionId: divC, academicYearId: yearId, status: "ENROLLED" } }),
    2
  );

  // 4. Two concurrent imports competing for the last seat in Division D (maxCapacity=2, 1 existing)
  await seedEnrolledStudent("CAP-D0", divD);
  const jobD1 = await prepareJob([makeRow("CAP-D1", "D")]);
  const jobD2 = await prepareJob([makeRow("CAP-D2", "D")]);
  const [resD1, resD2] = await Promise.all([
    processApprovedImportJob(jobD1),
    processApprovedImportJob(jobD2),
  ]);
  const totalInsertedD = resD1.insertedRows + resD2.insertedRows;
  const totalRejectedD = resD1.rejectedRows + resD2.rejectedRows;
  assert.equal(totalInsertedD, 1, "Concurrent imports must not exceed Division.maxCapacity");
  assert.equal(totalRejectedD, 1, "Losing concurrent import row must be REJECTED");
  assert.equal(
    await prisma.enrolment.count({ where: { divisionId: divD, academicYearId: yearId, status: "ENROLLED" } }),
    2
  );
  assert.equal(await prisma.student.count({ where: { prn: { in: ["CAP-D1", "CAP-D2"] } } }), 1);

  console.log("IMPORT_DIVISION_CAPACITY_TESTS=PASS");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
