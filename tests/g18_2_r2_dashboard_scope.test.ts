import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const target = process.env.G182_TEST_DATABASE_PATH;
assert.ok(target && process.env.APP_ENV === "test" && process.env.NODE_ENV !== "production");
const dbPath = fs.realpathSync(target);
assert.equal(path.dirname(path.dirname(dbPath)), fs.realpathSync(os.tmpdir()));
assert.match(path.basename(path.dirname(dbPath)), /^campusos-g63-[a-f0-9]{32}$/);
assert.equal(path.basename(dbPath), "g63_fixture.db");
assert.equal(process.env.DATABASE_URL?.replaceAll("\\", "/"), `file:${dbPath.replaceAll("\\", "/")}`);

async function main() {
  const { default: db } = await import("../src/lib/db");
  const connected = await db.$queryRaw<Array<{ file: string }>>`PRAGMA database_list`;
  assert.equal(fs.realpathSync(connected.find(row => row.file)?.file ?? ""), dbPath);
  const { getDashboardScopeFilters } = await import("../src/lib/dashboard/dashboardScope");
  const results: Array<{ name: string; pass: boolean; details?: string }> = [];
  async function check(name: string, test: () => Promise<void>) {
    try { await test(); results.push({ name, pass: true }); }
    catch (error) {
      results.push({ name, pass: false, details: error instanceof Error ? error.message : String(error) });
    }
  }

  try {
    const hodResult = await getDashboardScopeFilters({ role: "ACADEMIC_ADMIN" }, "ay0");
    assert.equal(hodResult.success, true);
    if (!hodResult.success) throw new Error("HOD scope did not resolve");
    const hod = hodResult.data;
    const adminResult = await getDashboardScopeFilters({ role: "SYSTEM_ADMIN" }, "ay0");
    assert.equal(adminResult.success, true);
    if (!adminResult.success) throw new Error("Administrator scope did not resolve");
    const admin = adminResult.data;

    await check("hod-core-counts-and-current-enrolments-scoped", async () => {
      assert.equal(await db.student.count({ where: hod.student }), 5);
      assert.equal(await db.programme.count({ where: hod.programme }), 5);
      assert.equal(await db.division.count({ where: hod.division }), 10);
      assert.equal(await db.enrolment.count({ where: hod.enrolment }), 5);
      const programmes = await db.programme.findMany({ where: hod.programme, select: { code: true } });
      assert.deepEqual(programmes.map(row => row.code).sort(), ["ADM", "BSCCS", "BSCDS-AI", "BSCIT", "TC"]);
    });

    await check("hod-finance-aggregates-and-recent-receipts-scoped", async () => {
      const invoice = await db.studentFeeInvoice.aggregate({ where: { AND: [{ status: { not: "CANCELLED" } }, hod.invoice!] }, _sum: { totalDemand: true }, _count: { id: true } });
      const receipt = await db.feeReceipt.aggregate({ where: hod.receipt, _sum: { amountPaid: true }, _count: { id: true } });
      const recent = await db.feeReceipt.findMany({ where: hod.receipt, select: { id: true, student: { select: { fullName: true } } } });
      assert.equal(invoice._count.id, 1);
      assert.equal(invoice._sum.totalDemand, 100);
      assert.equal(receipt._count.id, 1);
      assert.equal(receipt._sum.amountPaid, 25);
      assert.deepEqual(recent.map(row => row.id), ["private-receipt"]);
      assert.ok(recent.every(row => row.student.fullName !== "Synthetic Student BSC-HS"));
    });

    await check("hod-examination-metrics-and-recent-results-scoped", async () => {
      const published = await db.examResultSummary.findMany({ where: { approvalStatus: "PUBLISHED", AND: [hod.result!] }, select: { id: true, semester: { select: { programme: { select: { code: true } } } } } });
      const sessions = await db.examSession.findMany({ where: hod.examSession, select: { id: true } });
      assert.ok(published.length > 0);
      assert.ok(published.every(row => ["ADM", "TC", "BSCDS-AI", "BSCIT", "BSCCS"].includes(row.semester.programme.code)));
      assert.ok(!published.some(row => row.id === "outside-result"));
      assert.ok(sessions.some(row => row.id === "exam"));
    });

    await check("hod-attendance-and-staff-aggregates-scoped", async () => {
      const sessions = await db.attendanceSession.findMany({ where: hod.attendanceSession, select: { id: true, semester: { select: { programme: { select: { code: true } } } } } });
      const records = await db.attendanceRecord.findMany({ where: hod.attendanceRecord, select: { id: true, studentId: true } });
      const staffCount = await db.staff.count({ where: hod.staff });
      assert.deepEqual(sessions.map(row => row.id), ["inside-attendance-session"]);
      assert.deepEqual(records.map(row => row.id), ["inside-attendance-record"]);
      assert.equal(staffCount, 2);
    });

    await check("hod-notices-and-deletion-requests-have-explicit-scope", async () => {
      const notices = await db.institutionalNotice.findMany({ where: hod.notice, select: { programmeId: true } });
      const requests = await db.institutionalDeletionRequest.findMany({ where: hod.deletionRequest, select: { targetRecordId: true } });
      assert.ok(notices.every(row => !row.programmeId || hod.scope!.programmeIds.includes(row.programmeId)));
      assert.ok(requests.every(row => hod.scope!.studentIds.includes(row.targetRecordId)));
    });

    await check("system-admin-retains-institution-wide-dashboard-data", async () => {
      assert.equal(admin.scope, null);
      assert.equal(await db.student.count({ where: admin.student }), 10);
      assert.equal(await db.programme.count({ where: admin.programme }), 10);
      const receipts = await db.feeReceipt.findMany({ where: admin.receipt, select: { id: true } });
      const resultsAll = await db.examResultSummary.findMany({ where: { approvalStatus: "PUBLISHED", ...(admin.result ? { AND: [admin.result] } : {}) }, select: { id: true } });
      const sessions = await db.attendanceSession.findMany({ where: admin.attendanceSession, select: { id: true } });
      assert.ok(receipts.some(row => row.id === "outside-receipt"));
      assert.ok(resultsAll.some(row => row.id === "outside-result"));
      assert.ok(sessions.some(row => row.id === "outside-attendance-session"));
    });

    await check("fixture-current-placement-and-published-result-agree", async () => {
      const placement = await db.enrolment.findFirst({ where: { studentId: "stu3" }, orderBy: { enrolledAt: "desc" }, include: { programme: true } });
      const result = await db.examResultSummary.findUniqueOrThrow({ where: { id: "result3" }, include: { semester: { include: { programme: true } } } });
      assert.equal(placement?.programme.code, "BSCIT");
      assert.equal(result.semester.programme.code, placement?.programme.code);
    });

    await check("disposable-sqlite-integrity", async () => {
      const integrity = await db.$queryRaw<Array<{ integrity_check: string }>>`PRAGMA integrity_check`;
      assert.equal(integrity[0].integrity_check, "ok");
      assert.deepEqual(await db.$queryRaw`PRAGMA foreign_key_check`, []);
    });
  } finally {
    await db.$disconnect();
  }

  const evidence = process.env.G182R2_EVIDENCE_PATH;
  if (evidence) {
    assert.equal(path.dirname(path.resolve(evidence)), path.dirname(dbPath));
    fs.writeFileSync(evidence, JSON.stringify(results, null, 2));
  }
  console.log(JSON.stringify(results, null, 2));
  console.log(`PASS=${results.filter(row => row.pass).length} FAIL=${results.filter(row => !row.pass).length}`);
  if (results.some(row => !row.pass)) process.exitCode = 1;
}

main().catch(error => { console.error(error); process.exitCode = 1; });
