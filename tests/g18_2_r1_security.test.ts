import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// No database module is loaded until the exact disposable target is verified.
const target = process.env.G182_TEST_DATABASE_PATH;
assert.ok(target && process.env.APP_ENV === "test" && process.env.NODE_ENV !== "production");
const dbPath = fs.realpathSync(target);
assert.equal(path.dirname(path.dirname(dbPath)), fs.realpathSync(os.tmpdir()));
assert.match(path.basename(path.dirname(dbPath)), /^campusos-g63-[a-f0-9]{32}$/);
assert.equal(path.basename(dbPath), "g63_fixture.db");
assert.equal(process.env.DATABASE_URL?.replaceAll("\\", "/"), `file:${dbPath.replaceAll("\\", "/")}`);

async function main() {
  const { default: db } = await import("../src/lib/db");
  const list = await db.$queryRaw<Array<{ file: string }>>`PRAGMA database_list`;
  assert.equal(fs.realpathSync(list.find(x => x.file)?.file ?? ""), dbPath);
  const { createSession } = await import("../src/lib/auth/session");
  const { setTestSessionToken } = await import("../src/lib/auth/guards");
  const students = await import("../src/lib/actions/students");
  const documents = await import("../src/lib/actions/studentDocuments");
  const fees = await import("../src/lib/actions/fees");
  const sessions: Record<string, string> = {};
  for (const id of ["admin", "hod", "faculty", "student"]) sessions[id] = (await createSession(id)).token;
  const results: Array<{ name: string; pass: boolean; error?: string }> = [];
  async function check(name: string, role: string, test: () => Promise<void>) {
    setTestSessionToken(sessions[role]);
    try { await test(); results.push({ name, pass: true }); }
    catch (e) { results.push({ name, pass: false, error: e instanceof Error ? e.message : String(e) }); }
  }
  async function snapshot() {
    return Promise.all([
      db.student.findMany({ orderBy: { id: "asc" } }),
      db.enrolment.findMany({ orderBy: { id: "asc" } }),
      db.studentFeeInvoice.findMany({ orderBy: { id: "asc" } }),
      db.feeReceipt.findMany({ orderBy: { id: "asc" } }),
      db.studentDocument.findMany({ orderBy: { id: "asc" } }),
    ]);
  }
  async function deniedWithoutWrites(operation: () => Promise<{ success: boolean }>) {
    const before = await snapshot();
    assert.equal((await operation()).success, false);
    assert.deepEqual(await snapshot(), before);
  }
  try {
    await check("admin-populated-control", "admin", async () => {
      const r = await students.getStudentDossierAction("stu3");
      assert.ok(r.success);
      assert.ok(r.data);
      assert.ok(r.data.finance.invoices.some(x => x.id === "private-invoice"));
      assert.ok(r.data.finance.receipts.some(x => x.id === "private-receipt"));
      assert.ok(r.data.enrolments.some(x => x.id === "sensitive-history"));
      assert.ok(JSON.stringify(r.data.documentsSummary).includes("private-document"));
    });
    await check("faculty-assigned-dossier-payload", "faculty", async () => {
      const r = await students.getStudentDossierAction("stu3");
      assert.ok(r.success);
      assert.ok(r.data);
      assert.equal(r.data.student.id, "stu3");
      assert.deepEqual(r.data.enrolments.map(x => x.id), ["en3"]);
      assert.deepEqual(r.data.finance.invoices, []);
      assert.deepEqual(r.data.finance.receipts, []);
      assert.deepEqual(r.data.attendance.records, []);
      assert.deepEqual(r.data.examinations.assessmentEntries, []);
      assert.equal(r.data.documentsSummary, undefined);
      for (const marker of ["private-invoice", "private-receipt", "private-document", "sensitive-history", "SYNTH-PRIVATE-REF"]) {
        assert.ok(!JSON.stringify(r.data).includes(marker), marker);
      }
    });
    await check("faculty-direct-record-payload", "faculty", async () => {
      const r = await students.getStudentByIdAction("stu3");
      assert.ok(r.success);
      assert.ok(r.data);
      assert.deepEqual(r.data.enrolments.map(x => x.id), ["en3"]);
      assert.deepEqual(r.data.feeInvoices, []);
    });
    await check("faculty-private-document-denied", "faculty", () => deniedWithoutWrites(() => documents.getStudentDocumentsAction("stu3")));
    await check("faculty-private-ledger-denied", "faculty", () => deniedWithoutWrites(() => fees.getStudentFeeLedgerAction("stu3")));
    await check("faculty-forged-directory-scope", "faculty", async () => {
      const r = await students.getStudentsAction({ scopedStudentIds: ["stu4"], allowedStudentIds: ["stu4"],
        allowedDivisionIds: ["d4-1"], scopedProgrammeIds: ["p4"] });
      assert.ok(r.success);
      assert.ok(r.data);
      assert.deepEqual(r.data.items.map(x => x.id), ["stu3"]);
      assert.deepEqual(r.data.items.flatMap(x => x.enrolments.map(e => e.id)), ["en3"]);
      assert.ok(r.data.items.every(x => x.enrolments.every(e => e.divisionId === "d3-1")));
    });
    await check("faculty-forged-programme-filter", "faculty", async () => {
      const r = await students.getStudentsAction({ programmeId: "p4", allowedDivisionIds: ["d4-1"], scopedStudentIds: ["stu4"] });
      assert.ok(r.success);
      assert.ok(r.data);
      assert.deepEqual(r.data.items.map(x => x.id), []);
    });
    await check("hod-forged-directory-scope", "hod", async () => {
      const r = await students.getStudentsAction({ scopedStudentIds: ["stu5"], allowedStudentIds: ["stu5"],
        allowedDivisionIds: ["d5-1"], scopedProgrammeIds: ["p5"] });
      assert.ok(r.success);
      assert.ok(r.data);
      assert.deepEqual(r.data.items.map(x => x.id).sort(), ["stu0","stu1","stu2","stu3","stu4"]);
      for (const x of r.data.items) assert.ok(x.enrolments.every(e => ["p0","p1","p2","p3","p4"].includes(e.programmeId)));
    });
    await check("hod-excluded-programme-filter", "hod", async () => {
      const r = await students.getStudentsAction({ programmeId: "p5", scopedStudentIds: ["stu5"], allowedDivisionIds: ["d5-1"] });
      assert.ok(r.success);
      assert.ok(r.data);
      assert.deepEqual(r.data.items.map(x => x.id), []);
    });
    await check("faculty-update-denied", "faculty", () => deniedWithoutWrites(() => students.updateStudentAction("stu4", { phone: "1111111111" })));
    await check("student-peer-update-denied", "student", () => deniedWithoutWrites(() => students.updateStudentAction("stu4", { phone: "1111111111" })));
    await check("hod-excluded-update-denied", "hod", () => deniedWithoutWrites(() => students.updateStudentAction("stu5", { phone: "1111111111" })));
    await check("hod-delete-denied", "hod", () => deniedWithoutWrites(() => students.deleteStudentAction("stu3")));
    await check("student-delete-denied", "student", () => deniedWithoutWrites(() => students.deleteStudentAction("stu3")));
    await check("admin-update-persists", "admin", async () => {
      const r = await students.updateStudentAction("stu4", { phone: "1111111111" });
      assert.ok(r.success);
      assert.ok(r.data);
      assert.equal((await db.student.findUniqueOrThrow({ where: { id: "stu4" } })).phone, "1111111111");
    });
    await check("sqlite-integrity", "admin", async () => {
      const rows = await db.$queryRaw<Array<{ integrity_check: string }>>`PRAGMA integrity_check`;
      assert.equal(rows[0].integrity_check, "ok");
      assert.deepEqual(await db.$queryRaw`PRAGMA foreign_key_check`, []);
    });
  } finally { setTestSessionToken(null); await db.$disconnect(); }
  const out = process.env.G182_EVIDENCE_PATH;
  if (out) {
    assert.equal(path.dirname(path.resolve(out)), path.dirname(dbPath));
    fs.writeFileSync(out, JSON.stringify(results, null, 2));
  }
  console.log(JSON.stringify(results, null, 2));
  console.log(`PASS=${results.filter(x => x.pass).length} FAIL=${results.filter(x => !x.pass).length}`);
  if (results.some(x => !x.pass)) process.exitCode = 1;
}
main().catch(e => { console.error(e); process.exitCode = 1; });
