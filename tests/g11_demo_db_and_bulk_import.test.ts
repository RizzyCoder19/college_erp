/**
 * G.11 Verification Suite: Isolated HOD Demo DB + Reusable Bulk Import
 * Runs strictly on a fresh disposable OS-temp copy of prisma/campusos_hod_demo_g11.db.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import crypto from "node:crypto";

async function run() {
  assert.equal(process.env.APP_ENV, "test", "APP_ENV must be 'test'");
  const dbUrl = process.env.DATABASE_URL || "";
  assert.ok(dbUrl.startsWith("file:"), "DATABASE_URL must be a local file: SQLite URL");
  const targetPath = fs.realpathSync(dbUrl.slice("file:".length));
  const tmpRoot = fs.realpathSync(os.tmpdir());
  assert.ok(targetPath.toLowerCase().startsWith(tmpRoot.toLowerCase()), "Must target OS temp DB");

  const { default: prisma } = await import("../src/lib/db");
  const { createSession } = await import("../src/lib/auth/session");
  const { setTestSessionToken } = await import("../src/lib/auth/guards");
  const { bulkImportStudentsAction, bulkImportFacultyAction } = await import("../src/lib/actions/bulkImport");
  const { ReportsRepository } = await import("../src/lib/dal/reportsRepository");

  let passed = 0;
  let failed = 0;
  async function check(name: string, fn: () => Promise<void>) {
    try {
      await fn();
      passed += 1;
      console.log(`  [PASS] ${name}`);
    } catch (err) {
      failed += 1;
      console.error(`  [FAIL] ${name}:`, err instanceof Error ? err.message : err);
    }
  }

  const tag = crypto.randomBytes(3).toString("hex").toUpperCase();

  await check("1. SQLite integrity_check ok and Khan Umar / Kane Umar strictly separate", async () => {
    const ic = await prisma.$queryRaw<Array<{ integrity_check: string }>>`PRAGMA integrity_check`;
    assert.equal(ic[0]?.integrity_check, "ok");

    const khan = await prisma.student.findUnique({ where: { prn: "2026DS041" }, include: { enrolments: true } });
    const kane = await prisma.staff.findUnique({ where: { employeeId: "RPIHM-FAC-041" } });
    const komal = await prisma.student.findUnique({ where: { prn: "2026DS042" } });
    const khushali = await prisma.staff.findUnique({ where: { employeeId: "RPIHM-FAC-999" } });
    const jeicy = await prisma.staff.findUnique({ where: { employeeId: "RPIHM-FAC-075" } });

    assert.ok(khan && kane && komal && khushali && jeicy, "All 5 genuine identities must exist");
    assert.notEqual(khan.id, kane.id);
    assert.equal(kane.designation, "Dean");
  });

  await check("2. All 7 source programmes preserved; demo data strictly in BSCIT/BSCDS-AI/BSCCS & connected", async () => {
    const progs = await prisma.programme.findMany({ select: { code: true } });
    assert.equal(progs.length, 7, "Source programmes must be preserved intact");

    const demoStudents = await prisma.student.findMany({
      where: { prn: { startsWith: "DEMO-G11-" } },
      include: { enrolments: { include: { programme: true } } },
    });
    assert.equal(demoStudents.length, 72, "Expected 72 demo students (24 per programme)");
    assert.ok(
      demoStudents.every((s) => s.enrolments.every((e) => ["BSCIT", "BSCDS-AI", "BSCCS"].includes(e.programme.code))),
      "Demo students must belong strictly to BSCIT/BSCDS-AI/BSCCS"
    );

    const [ttCnt, attSessCnt, attRecCnt, resCnt, maintCnt, empCnt, driveCnt, appCnt, notCnt, evCnt] = await Promise.all([
      prisma.timetableEntry.count(),
      prisma.attendanceSession.count({ where: { status: "FINALIZED" } }),
      prisma.attendanceRecord.count(),
      prisma.campusResource.count({ where: { code: { startsWith: "DEMO-G11-" } } }),
      prisma.resourceMaintenance.count({ where: { title: { startsWith: "[DEMO-G11]" } } }),
      prisma.employer.count({ where: { name: { startsWith: "[DEMO-G11]" } } }),
      prisma.placementDrive.count({ where: { title: { startsWith: "[DEMO-G11]" } } }),
      prisma.placementApplication.count(),
      prisma.institutionalNotice.count({ where: { title: { startsWith: "[DEMO-G11]" } } }),
      prisma.academicEvent.count({ where: { title: { startsWith: "[DEMO-G11]" } } }),
    ]);
    assert.ok(ttCnt >= 5 && attSessCnt >= 10 && attRecCnt >= 150, `Got tt=${ttCnt}, attSess=${attSessCnt}, attRec=${attRecCnt}`);
    assert.equal(resCnt, 6);
    assert.equal(maintCnt, 4);
    assert.equal(empCnt, 4);
    assert.equal(driveCnt, 3);
    assert.equal(appCnt, 12);
    assert.equal(notCnt, 6);
    assert.equal(evCnt, 5);
  });

  await check("3. Cross-module reports derive live reconciled counts from demo DB", async () => {
    const activeAy = await prisma.academicYear.findFirstOrThrow({ where: { isCurrent: true, status: "ACTIVE" } });
    const [att, enr, wl, pl] = await Promise.all([
      ReportsRepository.getAttendanceSummaryReport({ academicYearId: activeAy.id }),
      ReportsRepository.getProgrammeEnrolmentReport(undefined, { academicYearId: activeAy.id }),
      ReportsRepository.getFacultyWorkloadReport({ academicYearId: activeAy.id }),
      ReportsRepository.getPlacementSummaryReport(),
    ]);
    assert.ok(att.success && att.data!.length >= 5, `Got att.data.length=${att.data?.length}`);
    assert.ok(enr.success && enr.data!.reduce((a, p) => a + p.totalEnrolled, 0) >= 85);
    assert.ok(wl.success && wl.data!.totalAssignments >= 5, `Got wl.totalAssignments=${wl.data?.totalAssignments}`);
    assert.ok(pl.success && pl.data!.counts.applications === 12);
  });

  // Bulk import tests
  const adm = await prisma.userAccount.findFirstOrThrow({ where: { role: "SYSTEM_ADMIN" } });
  const hod = await prisma.userAccount.findFirstOrThrow({ where: { role: "ACADEMIC_ADMIN" } });
  const stuUser = await prisma.userAccount.findFirstOrThrow({ where: { role: "STUDENT_VIEWER" } });
  const tokAdm = (await createSession(adm.id)).token;
  const tokHod = (await createSession(hod.id)).token;
  const tokStu = (await createSession(stuUser.id)).token;

  const activeAy = await prisma.academicYear.findFirstOrThrow({ where: { isCurrent: true, status: "ACTIVE" } });
  const bscit = await prisma.programme.findFirstOrThrow({ where: { code: "BSCIT" } });
  const sem1 = await prisma.semester.findFirstOrThrow({ where: { programmeId: bscit.id }, include: { divisions: true }, orderBy: { semesterNumber: "asc" } });
  const divName = sem1.divisions[0].name;

  const stuMapping = {
    prn: "PRN",
    rollNumber: "RollNo",
    fullName: "Name",
    email: "Email",
    phone: "Phone",
    programmeCode: "Prog",
    academicYearCode: "AY",
    semesterNumber: "Sem",
    divisionName: "Div",
  };

  await check("4. Bulk import explicitly rejects XLSX format", async () => {
    setTestSessionToken(tokAdm);
    const res = await bulkImportStudentsAction({
      fileName: "students.xlsx",
      csvText: "",
      mapping: stuMapping,
      origin: "INSTITUTIONAL_DEMONSTRATION",
    });
    assert.equal(res.success, false);
    assert.equal(res.code, "UNSUPPORTED_FORMAT");
  });

  const csvValid = [
    "PRN,RollNo,Name,Email,Phone,Prog,AY,Sem,Div",
    `IMP-${tag}-1,IMPR-${tag}-1,Import Learner One,imp1-${tag.toLowerCase()}@demo-g11.invalid,9001001001,BSCIT,${activeAy.code},${sem1.semesterNumber},${divName}`,
    `IMP-${tag}-2,IMPR-${tag}-2,Import Learner Two,imp2-${tag.toLowerCase()}@demo-g11.invalid,9001001002,BSCIT,${activeAy.code},${sem1.semesterNumber},${divName}`,
    `IMP-${tag}-BAD,IMPR-${tag}-BAD,Bad Email Row,not-an-email,9001001003,BSCIT,${activeAy.code},${sem1.semesterNumber},${divName}`,
  ].join("\n");

  await check("5. Bulk student dry-run performs 0 DB writes and returns CSV error report", async () => {
    setTestSessionToken(tokAdm);
    const before = await prisma.student.count();
    const res = await bulkImportStudentsAction({
      fileName: "batch.csv",
      csvText: csvValid,
      mapping: stuMapping,
      origin: "INSTITUTIONAL_DEMONSTRATION",
      dryRun: true,
    });
    const after = await prisma.student.count();
    assert.equal(res.success, true, res.error);
    assert.equal(after, before, "Dry run must write 0 students");
    assert.equal(res.data!.insertedCount, 0);
    assert.equal(res.data!.failedCount, 1);
    assert.ok(res.data!.errorReportCsv.includes("INVALID_EMAIL"));
  });

  await check("6. Bulk student import commits valid rows, flags invalid, and retry is idempotent", async () => {
    setTestSessionToken(tokAdm);
    const res1 = await bulkImportStudentsAction({
      fileName: "batch.csv",
      csvText: csvValid,
      mapping: stuMapping,
      origin: "INSTITUTIONAL_DEMONSTRATION",
      dryRun: false,
      chunkSize: 10,
    });
    assert.equal(res1.success, true, res1.error);
    assert.equal(res1.data!.insertedCount, 2);
    assert.equal(res1.data!.partialSuccess, true);
    assert.equal(res1.data!.failedCount, 1);

    // Retry same CSV: 2 existing skipped idempotently, 0 overwritten/inserted
    const res2 = await bulkImportStudentsAction({
      fileName: "batch.csv",
      csvText: csvValid,
      mapping: stuMapping,
      origin: "INSTITUTIONAL_DEMONSTRATION",
      dryRun: false,
    });
    assert.equal(res2.success, true, res2.error);
    assert.equal(res2.data!.insertedCount, 0);
    assert.equal(res2.data!.skippedDuplicateCount, 2);
  });

  await check("7. Bulk import enforces RBAC and HOD programme scope", async () => {
    setTestSessionToken(tokStu);
    const stuDenied = await bulkImportStudentsAction({
      fileName: "batch.csv",
      csvText: csvValid,
      mapping: stuMapping,
      origin: "INSTITUTIONAL_DEMONSTRATION",
      dryRun: true,
    });
    assert.equal(stuDenied.success, false);
    assert.equal(stuDenied.code, "FORBIDDEN");

    setTestSessionToken(tokHod);
    const hodFacDenied = await bulkImportFacultyAction({
      fileName: "fac.csv",
      csvText: "EmpId,Name,Email,Phone,Dept,Desig\nE1,A,a@example.test,123,TC,Prof",
      mapping: { employeeId: "EmpId", fullName: "Name", email: "Email", phone: "Phone", departmentCode: "Dept", designation: "Desig" },
      origin: "INSTITUTIONAL_DEMONSTRATION",
      dryRun: true,
    });
    assert.equal(hodFacDenied.success, false);
    assert.equal(hodFacDenied.code, "FORBIDDEN");

    const outOfScopeCsv = [
      "PRN,RollNo,Name,Email,Phone,Prog,AY,Sem,Div",
      `IMP-OOS-${tag},IMPROOS-${tag},Out Scope,oos-${tag.toLowerCase()}@demo-g11.invalid,9001001099,BSC-HS,${activeAy.code},1,Div A`,
    ].join("\n");
    const hodScope = await bulkImportStudentsAction({
      fileName: "oos.csv",
      csvText: outOfScopeCsv,
      mapping: stuMapping,
      origin: "INSTITUTIONAL_DEMONSTRATION",
      dryRun: false,
    });
    assert.equal(hodScope.success, true);
    assert.equal(hodScope.data!.insertedCount, 0);
    assert.ok(hodScope.data!.errors.some((e) => e.code === "FORBIDDEN_PROGRAMME_SCOPE"));
  });

  await check("8. Bulk faculty import succeeds and retry is idempotent", async () => {
    setTestSessionToken(tokAdm);
    const facCsv = [
      "EmpId,Name,Email,Phone,Dept,Desig",
      `IMP-FAC-${tag},Imported Demo Faculty,impfac-${tag.toLowerCase()}@demo-g11.invalid,9002002001,TC,Assistant Professor`,
    ].join("\n");
    const r1 = await bulkImportFacultyAction({
      fileName: "fac.csv",
      csvText: facCsv,
      mapping: { employeeId: "EmpId", fullName: "Name", email: "Email", phone: "Phone", departmentCode: "Dept", designation: "Desig" },
      origin: "INSTITUTIONAL_DEMONSTRATION",
      dryRun: false,
    });
    assert.equal(r1.success, true, r1.error);
    assert.equal(r1.data!.insertedCount, 1);

    const r2 = await bulkImportFacultyAction({
      fileName: "fac.csv",
      csvText: facCsv,
      mapping: { employeeId: "EmpId", fullName: "Name", email: "Email", phone: "Phone", departmentCode: "Dept", designation: "Desig" },
      origin: "INSTITUTIONAL_DEMONSTRATION",
      dryRun: false,
    });
    assert.equal(r2.success, true, r2.error);
    assert.equal(r2.data!.insertedCount, 0);
    assert.equal(r2.data!.skippedDuplicateCount, 1);
  });

  console.log(`\n=== G.11 RESULT: ${passed} PASSED, ${failed} FAILED ===`);
  await prisma.$disconnect();
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error("G.11 Fatal Error:", err);
  process.exit(1);
});
