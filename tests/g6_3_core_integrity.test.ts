import assert from "node:assert/strict";
import { test, after } from "node:test";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

// Run only against the fresh fixture created by g6_3_fixture.py.
const target = process.env.G63_TEST_DATABASE_PATH;
assert.ok(target && process.env.APP_ENV === "test", "Explicit test fixture required");
const actual = fs.realpathSync(target);
const parent = path.dirname(actual);
assert.equal(path.dirname(parent), fs.realpathSync(os.tmpdir()));
assert.match(path.basename(parent), /^campusos-g63-[a-f0-9]+$/);
assert.equal(path.basename(actual), "g63_fixture.db");
assert.equal(process.env.DATABASE_URL?.replaceAll("\\", "/"), "file:" + actual.replaceAll("\\", "/"));

test("G.6.3 isolated financial and academic integrity", async () => {
  const { default: db } = await import("../src/lib/db");
  const databases = await db.$queryRaw<Array<{ file: string }>>`PRAGMA database_list`;
  assert.equal(fs.realpathSync(databases.find(d => d.file)?.file || ""), actual);
  const { getProgrammeScope, requireScopedStudent } = await import("../src/lib/auth/programmeScope");
  const { FeeRepository } = await import("../src/lib/dal/feeRepository");
  const { StudentRepository } = await import("../src/lib/dal/studentRepository");
  after(async () => { await db.$disconnect(); });
  const hod = { role: "ACADEMIC_ADMIN" as const };
  const admin = { role: "SYSTEM_ADMIN" as const };
  const scope = await getProgrammeScope(hod);
  assert.equal(scope.success, true);
  assert.equal(scope.data?.studentIds.length, 5);
  for (let i = 0; i < 8; i++) {
    assert.equal((await requireScopedStudent(hod, "stu" + i)).success, i < 5);
    assert.equal((await requireScopedStudent(hod, "TEST-P" + i)).success, i < 5);
    assert.equal((await requireScopedStudent(admin, "stu" + i)).success, true);
  }
  const directory = await StudentRepository.getStudents({
    scopedStudentIds: scope.data!.studentIds, scopedProgrammeIds: scope.data!.programmeIds,
    search: "BSC-HS", pageSize: 1,
  });
  assert.equal(directory.data?.total, 0);
  const dueDate = new Date("2030-01-01T00:00:00Z");
  const base = { studentId: "stu0", enrolmentId: "en0", feeStructureId: "fee0", dueDate };
  const before = await db.studentFeeInvoice.count();
  for (const [change, code] of [
    [{ feeStructureId: "wrong-year" }, "STRUCTURE_ACADEMIC_YEAR_MISMATCH"],
    [{ feeStructureId: "wrong-sem" }, "STRUCTURE_MISMATCH"],
    [{ feeStructureId: "fee3" }, "STRUCTURE_MISMATCH"],
    [{ enrolmentId: "missing" }, "INVALID_ENROLMENT"],
    [{ feeStructureId: "missing" }, "STRUCTURE_NOT_FOUND"],
  ] as const) {
    const result = await FeeRepository.generateStudentInvoice({ ...base, ...change });
    assert.equal(result.success, false);
    assert.equal(result.code, code);
    assert.equal(await db.studentFeeInvoice.count(), before);
  }
  const actor = { id: "admin", role: "SYSTEM_ADMIN" };
  const issued = await FeeRepository.generateStudentInvoice(base, actor);
  assert.equal(issued.success, true);
  assert.equal((await FeeRepository.generateStudentInvoice(base, actor)).code, "DUPLICATE_INVOICE");
  const payment = await FeeRepository.recordFeePayment({
    invoiceId: issued.data!.id, amountPaid: 40, paymentMethod: "CASH",
    transactionReference: "G63-TEST", collectedById: "admin",
  }, actor);
  assert.equal(payment.success, true);
  assert.equal((await db.feeReceipt.count()), 1);
  const invoice = await db.studentFeeInvoice.findUniqueOrThrow({ where: { id: issued.data!.id } });
  assert.equal(invoice.status, "PARTIALLY_PAID");
  const progress = { studentId: "stu1", destinationAcademicYearId: "ay0",
    destinationSemesterId: "s1-2", destinationDivisionId: "d1-2" };
  for (const change of [
    { destinationSemesterId: "s3-2", destinationDivisionId: "d3-2" },
    { destinationSemesterId: "s1-1", destinationDivisionId: "d1-1" },
    { destinationDivisionId: "d3-2" },
    { studentId: "stu2", destinationSemesterId: "s2-2", destinationDivisionId: "d2-2" },
  ]) {
    const result = await StudentRepository.progressSingleStudent({ ...progress, ...change });
    assert.equal(result.success, false);
  }
  assert.equal((await db.enrolment.findUniqueOrThrow({ where: { id: "en1" } })).status, "ENROLLED");
  assert.equal(await db.enrolment.count({ where: { studentId: "stu1" } }), 1);
  assert.equal((await StudentRepository.progressSingleStudent(progress)).success, true);
  assert.equal((await db.enrolment.findUniqueOrThrow({ where: { id: "en1" } })).status, "COMPLETED");
  assert.equal(await db.enrolment.count({ where: { studentId: "stu1", semesterId: "s1-2", status: "ENROLLED" } }), 1);
});
