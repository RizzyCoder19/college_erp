import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

// Run from the repository root. All mutations target a fresh temporary copy.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "campusos-finance-"));
const target = path.join(dir, "fixture.db");
const source = path.resolve("prisma/g4_8_integration_runtime.db");
execFileSync("python", ["-c",
  "import sqlite3,sys; s=sqlite3.connect('file:'+sys.argv[1].replace('\\\\','/')+'?mode=ro',uri=True); d=sqlite3.connect(sys.argv[2]); s.backup(d); d.close(); s.close()",
  source, target]);
process.env.DATABASE_URL = `file:${target.replaceAll("\\", "/")}`;
process.env.APP_ENV = "test";
Object.assign(process.env, { NODE_ENV: "test" });

async function run() {
  const prisma = (await import("../src/lib/db")).default;
  try {
    const databases = await prisma.$queryRawUnsafe<Array<{file: string}>>("PRAGMA database_list");
    assert.equal(path.resolve(databases[0].file), target);
    const { toPaise, fromPaise, sumPaise } = await import("../src/lib/utils/money");
    const { FeeRepository } = await import("../src/lib/dal/feeRepository");
    assert.equal(sumPaise([0.1, 0.2]), 30);
    assert.equal(fromPaise(toPaise(100.3) - sumPaise([0.1, 0.2])), 100);
    assert.equal(fromPaise(toPaise(100.3) - sumPaise([100, 0.3])), 0);
    const invoices = await prisma.studentFeeInvoice.findMany({ include: { receipts: true } });
    for (const inv of invoices) {
      for (const receipt of inv.receipts) assert.equal(receipt.studentId, inv.studentId);
      const paid = sumPaise(inv.receipts.map(r => r.amountPaid));
      assert.ok(paid <= toPaise(inv.totalDemand));
    }
    const overview = await FeeRepository.getFinanceOverview();
    assert.ok(overview.success);
    const demand = invoices.filter(i => i.status !== "CANCELLED").reduce((s,i) => s + toPaise(i.totalDemand), 0);
    assert.equal(toPaise(overview.data!.totalDemand), demand);
    const existing = invoices.find(i => i.status === "PAID");
    assert.ok(existing);
    const duplicate = await FeeRepository.generateStudentInvoice({
      studentId: existing.studentId, enrolmentId: existing.enrolmentId,
      feeStructureId: existing.feeStructureId, dueDate: existing.dueDate,
    });
    assert.equal(duplicate.success, false);
    const cancel = await FeeRepository.cancelStudentInvoice(existing.id, "Test cancellation", { id: "fixture", role: "SYSTEM_ADMIN" });
    assert.equal(cancel.success, false);
    const payment = {
      invoiceId: existing.id, amountPaid: 0.01, paymentMethod: "CASH" as const,
      transactionReference: "FIXTURE-ONLY-PAID",
      collectedById: (await prisma.userAccount.findFirstOrThrow()).id,
    };
    assert.equal((await FeeRepository.recordFeePayment(payment)).success, false);
    assert.equal((await FeeRepository.recordFeePayment({ ...payment, amountPaid: -1 })).success, false);
    const unpaid = invoices.find(i => i.status === "PENDING");
    assert.ok(unpaid);
    const partial = await FeeRepository.recordFeePayment({
      ...payment, invoiceId: unpaid.id, amountPaid: 0.01, transactionReference: "FIXTURE-ONLY-PARTIAL",
    });
    assert.ok(partial.success);
    assert.equal(partial.data!.invoiceStatus, "PARTIALLY_PAID");
    const full = await FeeRepository.recordFeePayment({
      ...payment, invoiceId: unpaid.id, amountPaid: partial.data!.newOutstanding, transactionReference: "FIXTURE-ONLY-FULL",
    });
    assert.ok(full.success);
    assert.equal(full.data!.newOutstanding, 0);
    assert.equal(full.data!.invoiceStatus, "PAID");
    const cancellable = invoices.find(i => i.status === "PENDING" && i.receipts.length === 0 && i.id !== unpaid.id);
    assert.ok(cancellable);
    const actor = { id: payment.collectedById, role: "SYSTEM_ADMIN" };
    const shortReason = await FeeRepository.cancelStudentInvoice(cancellable.id, "no", actor);
    assert.equal(shortReason.success, false);
    const cancelled = await FeeRepository.cancelStudentInvoice(cancellable.id, "Fixture cancellation", actor);
    assert.ok(cancelled.success);
    const before = await prisma.studentFeeInvoice.findMany({ orderBy: { id: "asc" } });
    const receiptsBefore = await prisma.feeReceipt.findMany({ orderBy: { id: "asc" } });
    const auditBefore = await prisma.financeAuditLog.findMany({ orderBy: { id: "asc" } });
    assert.equal(before.find(i => i.id === cancellable.id)?.status, "CANCELLED");
    const rejected = await FeeRepository.recordFeePayment({ ...payment, invoiceId: cancellable.id, transactionReference: "FIXTURE-CANCELLED" });
    assert.equal(rejected.success, false);
    if (!rejected.success) assert.equal(rejected.code, "INVOICE_CANCELLED");
    assert.equal((await FeeRepository.cancelStudentInvoice(cancellable.id, "Repeat cancellation", actor)).success, false);
    assert.deepEqual(await prisma.studentFeeInvoice.findMany({ orderBy: { id: "asc" } }), before);
    assert.deepEqual(await prisma.feeReceipt.findMany({ orderBy: { id: "asc" } }), receiptsBefore);
    assert.deepEqual(await prisma.financeAuditLog.findMany({ orderBy: { id: "asc" } }), auditBefore);
    const { ReportsRepository } = await import("../src/lib/dal/reportsRepository");
    const report = await ReportsRepository.getFinanceCollectionReport({ academicYearId: "all", programmeId: "all" });
    const allOverview = await FeeRepository.getFinanceOverview();
    assert.ok(report.success && allOverview.success);
    assert.equal(toPaise(report.data!.summary.totalDemand), toPaise(allOverview.data!.totalDemand));
    assert.equal(toPaise(report.data!.summary.totalPaid), toPaise(allOverview.data!.totalCollected));
    assert.equal(toPaise(report.data!.summary.outstanding), toPaise(allOverview.data!.totalOutstanding));
    const { StudentRepository } = await import("../src/lib/dal/studentRepository");
    const multiReceipt = invoices.find(i => i.receipts.length > 1);
    assert.ok(multiReceipt);
    const samples = (["PAID", "PARTIALLY_PAID", "PENDING"] as const).map(status => {
      const sample = invoices.find(i => i.status === status);
      assert.ok(sample);
      return sample;
    });
    samples.push(multiReceipt);
    for (const sample of samples) {
      const dossier = await StudentRepository.getStudentDossier360(sample.studentId);
      const ledger = await FeeRepository.getStudentFeeLedger(sample.studentId);
      assert.ok(dossier.success && ledger.success);
      assert.equal(toPaise(dossier.data!.finance.summary.totalBilled), toPaise(ledger.data!.totalDemand));
      assert.equal(toPaise(dossier.data!.finance.summary.totalPaid), toPaise(ledger.data!.totalPaid));
      assert.equal(toPaise(dossier.data!.finance.summary.outstandingBalance), toPaise(ledger.data!.outstandingBalance));
      assert.equal(dossier.data!.finance.invoices.length, ledger.data!.invoices.length);
      assert.equal(new Set(dossier.data!.finance.receipts.map(r => r.id)).size, dossier.data!.finance.receipts.length);
    }
    const years = await prisma.academicYear.findMany();
    for (const year of years) {
      const scoped = await ReportsRepository.getFinanceCollectionReport({ academicYearId: year.id });
      assert.ok(scoped.success);
      const scopedInvoices = await prisma.studentFeeInvoice.findMany({ where: { feeStructure: { academicYearId: year.id } }, include: { receipts: true } });
      const active = scopedInvoices.filter(i => i.status !== "CANCELLED");
      assert.equal(toPaise(scoped.data!.summary.totalDemand), sumPaise(active.map(i => i.totalDemand)));
      assert.equal(toPaise(scoped.data!.summary.totalPaid), sumPaise(scopedInvoices.flatMap(i => i.receipts.map(r => r.amountPaid))));
      assert.equal(toPaise(scoped.data!.summary.outstanding), active.reduce((n,i) => n + Math.max(0, toPaise(i.totalDemand) - sumPaise(i.receipts.map(r => r.amountPaid))), 0));
    }
    // Add a second, year-consistent invoice for each scenario in this temporary copy only.
    const futureYear = await prisma.academicYear.findUniqueOrThrow({ where: { code: "2027-28" } });
    const unpaidSample = invoices.find(i => i.status === "PENDING" && i.id !== unpaid.id && i.id !== cancellable.id);
    const paidSample = invoices.find(i => i.status === "PAID");
    assert.ok(unpaidSample && paidSample);
    for (const [scenario, original] of [["UNPAID", unpaidSample], ["MIXED", paidSample]] as const) {
      const originalEnrolment = await prisma.enrolment.findUniqueOrThrow({ where: { id: original.enrolmentId } });
      const originalStructure = await prisma.feeStructure.findUniqueOrThrow({ where: { id: original.feeStructureId }, include: { feeHeads: true } });
      const enrolment = await prisma.enrolment.create({ data: {
        studentId: original.studentId, academicYearId: futureYear.id, programmeId: originalEnrolment.programmeId,
        semesterId: originalEnrolment.semesterId, divisionId: originalEnrolment.divisionId, status: "ENROLLED",
      } });
      const structure = await prisma.feeStructure.create({ data: {
        academicYearId: futureYear.id, programmeId: originalStructure.programmeId,
        semesterNumber: originalStructure.semesterNumber, name: `FIXTURE ONLY ${scenario}`,
        totalAmount: originalStructure.totalAmount,
        feeHeads: { create: originalStructure.feeHeads.map(h => ({ headName: h.headName, amount: h.amount, isOptional: h.isOptional })) },
      } });
      const issued = await FeeRepository.generateStudentInvoice({ studentId: original.studentId, enrolmentId: enrolment.id,
        feeStructureId: structure.id, dueDate: futureYear.endDate }, actor);
      assert.ok(issued.success && issued.data);
      if (scenario === "MIXED") {
        const paid = await FeeRepository.recordFeePayment({ ...payment, invoiceId: issued.data.id,
          amountPaid: 123.45, transactionReference: "FIXTURE-MULTI-SECOND" }, actor);
        assert.ok(paid.success && paid.data);
        assert.equal(paid.data.invoiceStatus, "PARTIALLY_PAID");
      }
      const rows = await prisma.studentFeeInvoice.findMany({ where: { studentId: original.studentId }, include: { receipts: true } });
      assert.equal(rows.length, 2);
      const receipts = rows.flatMap(i => i.receipts);
      assert.equal(new Set(receipts.map(r => r.id)).size, receipts.length);
      for (const i of rows) for (const r of i.receipts) {
        assert.equal(r.invoiceId, i.id);
        assert.equal(r.studentId, original.studentId);
      }
      const demand = sumPaise(rows.map(i => i.totalDemand));
      const collected = sumPaise(receipts.map(r => r.amountPaid));
      const balance = rows.reduce((n,i) => n + Math.max(0, toPaise(i.totalDemand) - sumPaise(i.receipts.map(r => r.amountPaid))), 0);
      assert.equal(balance, demand - collected);
      assert.deepEqual(rows.map(i => i.status).sort(), scenario === "UNPAID" ? ["PENDING", "PENDING"] : ["PAID", "PARTIALLY_PAID"]);
      const dossier = await StudentRepository.getStudentDossier360(original.studentId);
      const ledger = await FeeRepository.getStudentFeeLedger(original.studentId);
      assert.ok(dossier.success && dossier.data && ledger.success && ledger.data);
      assert.equal(dossier.data.finance.invoices.length, 2);
      assert.equal(ledger.data.invoices.length, 2);
      assert.equal(dossier.data.finance.receipts.length, receipts.length);
      for (const value of [dossier.data.finance.summary.totalBilled, ledger.data.totalDemand]) assert.equal(toPaise(value), demand);
      for (const value of [dossier.data.finance.summary.totalPaid, ledger.data.totalPaid]) assert.equal(toPaise(value), collected);
      for (const value of [dossier.data.finance.summary.outstandingBalance, ledger.data.outstandingBalance]) assert.equal(toPaise(value), balance);
      console.log("Multiple-invoice fixture", { scenario, invoices: rows.length, receipts: receipts.length, demandPaise: demand, collectedPaise: collected, balancePaise: balance });
    }
    console.log("Financial fixture checks passed", { invoices: invoices.length });
  } finally {
    await prisma.$disconnect();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
