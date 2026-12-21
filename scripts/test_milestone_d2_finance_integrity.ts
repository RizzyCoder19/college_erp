process.env.DATABASE_URL = "file:G:/rpihm-campusos/prisma/isolated_test.db";

import fs from "fs";
import crypto from "crypto";
import path from "path";
import { execSync } from "child_process";
import { PrismaClient } from "@prisma/client";

let passed = 0;
let failed = 0;

function assert(cond: boolean, msg: string) {
  if (cond) {
    passed += 1;
    console.log(`  ✓ PASS: ${msg}`);
  } else {
    failed += 1;
    console.error(`  ✗ FAIL: ${msg}`);
  }
}

function sha256(filePath: string): string {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex").toUpperCase();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let prismaRef: any = null;

async function runTests() {
  const { default: prisma } = await import("../src/lib/db");
  prismaRef = prisma;

  const { createSession } = await import("../src/lib/auth/session");
  const { setTestSessionToken } = await import("../src/lib/auth/guards");
  const { toPaise, fromPaise, sumPaise, isValidPositiveMoney } = await import("../src/lib/utils/money");
  const {
    getFinanceOverviewAction,
    createFeeStructureAction,
    updateFeeStructureAction,
    generateStudentInvoiceAction,
    cancelStudentInvoiceAction,
    recordFeePaymentAction,
  } = await import("../src/lib/actions/fees");
  const { FeeRepository } = await import("../src/lib/dal/feeRepository");
  const { ReportsRepository } = await import("../src/lib/dal/reportsRepository");

  console.log("=================================================================");
  console.log("CAMPUSOS — MILESTONE D.2: FINANCE INTEGRITY & AUDIT FOUNDATION");
  console.log("Target Database: prisma/isolated_test.db");
  console.log("=================================================================\n");

  const devDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db");
  const bakDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db.pre_notices_migration.bak");
  const devHashBefore = sha256(devDbPath);
  const bakHashBefore = sha256(bakDbPath);
  const devSizeBefore = fs.statSync(devDbPath).size;
  const bakSizeBefore = fs.statSync(bakDbPath).size;

  // 1. Money Utility Precision
  console.log("1. Testing integer-paise money precision utility...");
  assert(toPaise(0.1) + toPaise(0.2) === 30, "0.1 + 0.2 equals 30 paise");
  assert(fromPaise(toPaise(0.1) + toPaise(0.2)) === 0.3, "fromPaise(30) === 0.3");
  assert(sumPaise([1000.1, 2000.2, 0.01]) === 300031, "sumPaise handles ₹0.01 precision");
  assert(!isValidPositiveMoney(0) && !isValidPositiveMoney(-5) && !isValidPositiveMoney(NaN), "Rejects 0, negative, NaN");
  assert(isValidPositiveMoney(0.01), "Accepts ₹0.01 as minimum positive money");

  // Locate existing isolated_test.db actors & cohorts
  const principal = await prisma.userAccount.findFirstOrThrow({ where: { role: "SYSTEM_ADMIN" } });
  const facultyUser = await prisma.userAccount.findFirstOrThrow({ where: { role: "FACULTY_MEMBER" } });
  const studentUser = await prisma.userAccount.findFirstOrThrow({ where: { role: "STUDENT_VIEWER" } });
  const currentYear =
    (await prisma.academicYear.findFirst({ where: { isCurrent: true } })) ??
    (await prisma.academicYear.findFirstOrThrow());
  const programme =
    (await prisma.programme.findFirst({ where: { status: "ACTIVE" } })) ??
    (await prisma.programme.findFirstOrThrow());
  const semester =
    (await prisma.semester.findFirst({ where: { programmeId: programme.id, status: "ACTIVE" } })) ??
    (await prisma.semester.findFirstOrThrow({ where: { programmeId: programme.id } }));
  const division =
    (await prisma.division.findFirst({ where: { semesterId: semester.id, status: "ACTIVE" } })) ??
    (await prisma.division.findFirstOrThrow({ where: { semesterId: semester.id } }));

  const { token: principalToken } = await createSession(principal.id);
  const { token: facultyToken } = await createSession(facultyUser.id);
  const { token: studentToken } = await createSession(studentUser.id);

  // Create isolated synthetic students for D.2 tests so we never collide with existing invoices
  const ts = Date.now();
  const createdStudentIds: string[] = [];
  const createdEnrolmentIds: string[] = [];
  const createdStructureIds: string[] = [];
  const createdInvoiceIds: string[] = [];
  const createdReceiptIds: string[] = [];

  for (let i = 0; i < 4; i++) {
    const stu = await prisma.student.create({
      data: {
        prn: `SYNTH-D2-${ts}-${i}`,
        rollNumber: `D2R-${ts}-${i}`,
        fullName: `Synthetic D2 Student ${i}`,
        email: `synth.d2.${ts}.${i}@example.invalid`,
        phone: `999900000${i}`,
        dob: new Date("2005-01-01"),
        status: "ACTIVE",
      },
    });
    createdStudentIds.push(stu.id);
    const enr = await prisma.enrolment.create({
      data: {
        studentId: stu.id,
        academicYearId: currentYear.id,
        programmeId: programme.id,
        semesterId: semester.id,
        divisionId: division.id,
        status: "ENROLLED",
      },
    });
    createdEnrolmentIds.push(enr.id);
  }

  try {
    setTestSessionToken(principalToken);

    // 2. Fee Structure Creation & Lock After Invoice Generation
    console.log("\n2. Testing FeeStructure creation & lock after invoice generation...");
    const structRes = await createFeeStructureAction({
      academicYearId: currentYear.id,
      programmeId: programme.id,
      semesterNumber: semester.semesterNumber,
      name: `D2 Synthetic Structure ${ts}`,
      feeHeads: [
        { headName: "Tuition", amount: 2500.55 },
        { headName: "Lab", amount: 500.0 },
      ],
    });
    assert(structRes.success && !!structRes.data, "Principal creates synthetic FeeStructure (₹3000.55)");
    const structureId = structRes.data!.id;
    createdStructureIds.push(structureId);

    // Generate invoice for student 0
    const inv1Res = await generateStudentInvoiceAction({
      studentId: createdStudentIds[0],
      enrolmentId: createdEnrolmentIds[0],
      feeStructureId: structureId,
      dueDate: new Date(Date.now() + 7 * 86400000),
    });
    assert(inv1Res.success && !!inv1Res.data, `Generated Invoice 1: ${inv1Res.data?.invoiceNumber}`);
    const inv1 = inv1Res.data!;
    createdInvoiceIds.push(inv1.id);
    assert(inv1.invoiceNumber.startsWith(`INV-${currentYear.code}-`), "Invoice number follows sequential INV-<AY>-<NNNN> format");

    // Attempt unsafe edit of feeHeads after invoice exists
    const lockedEditRes = await updateFeeStructureAction(structureId, {
      feeHeads: [{ headName: "Tuition", amount: 9999 }],
    });
    assert(!lockedEditRes.success && lockedEditRes.code === "FEE_STRUCTURE_LOCKED", "Blocks FeeStructure head/amount edit after invoice generation");

    // Metadata-only edit should succeed
    const metaEditRes = await updateFeeStructureAction(structureId, {
      name: `D2 Synthetic Structure ${ts} (Updated Label)`,
    });
    assert(metaEditRes.success, "Allows metadata-only FeeStructure label edit");

    // 3. Payment Lifecycle, Paise Precision, Cancelled & Paid Protection
    console.log("\n3. Testing Payment lifecycle, ₹0.01 precision, CANCELLED & PAID guards...");

    // Invalid amounts
    const zeroPay = await recordFeePaymentAction({
      invoiceId: inv1.id,
      amountPaid: 0,
      paymentMethod: "UPI",
      transactionReference: `UTR-ZERO-${ts}`,
    });
    assert(!zeroPay.success && zeroPay.code === "INVALID_AMOUNT", "Rejects zero payment amount");

    const negPay = await recordFeePaymentAction({
      invoiceId: inv1.id,
      amountPaid: -50,
      paymentMethod: "CASH",
      transactionReference: `UTR-NEG-${ts}`,
    });
    assert(!negPay.success && negPay.code === "INVALID_AMOUNT", "Rejects negative payment amount");

    const overPay = await recordFeePaymentAction({
      invoiceId: inv1.id,
      amountPaid: 3000.56,
      paymentMethod: "UPI",
      transactionReference: `UTR-OVER-${ts}`,
    });
    assert(!overPay.success && overPay.code === "OVERPAYMENT_REJECTED", "Rejects overpayment by ₹0.01");

    // Partial payment
    const partPay = await recordFeePaymentAction({
      invoiceId: inv1.id,
      amountPaid: 1000.25,
      paymentMethod: "UPI",
      transactionReference: `UTR-PART-${ts}`,
    });
    assert(partPay.success && partPay.data?.invoiceStatus === "PARTIALLY_PAID", "Partial payment sets status PARTIALLY_PAID");
    assert(partPay.data?.newOutstanding === 2000.3, `Remaining balance exact: ₹${partPay.data?.newOutstanding}`);
    if (partPay.data?.receipt.id) createdReceiptIds.push(partPay.data.receipt.id);

    // Duplicate UTR rejected
    const dupUtr = await recordFeePaymentAction({
      invoiceId: inv1.id,
      amountPaid: 100,
      paymentMethod: "UPI",
      transactionReference: `UTR-PART-${ts}`,
    });
    assert(!dupUtr.success && dupUtr.code === "DUPLICATE_TRANSACTION_REF", "Rejects duplicate transactionReference");

    // Exact final payment
    const finalPay = await recordFeePaymentAction({
      invoiceId: inv1.id,
      amountPaid: 2000.3,
      paymentMethod: "NEFT_RTGS",
      transactionReference: `UTR-FINAL-${ts}`,
    });
    assert(finalPay.success && finalPay.data?.invoiceStatus === "PAID", "Exact final payment sets status PAID");
    assert(finalPay.data?.newOutstanding === 0, "Final remaining balance === 0");
    if (finalPay.data?.receipt.id) createdReceiptIds.push(finalPay.data.receipt.id);

    // Payment against PAID invoice rejected
    const paidPay = await recordFeePaymentAction({
      invoiceId: inv1.id,
      amountPaid: 1,
      paymentMethod: "CASH",
      transactionReference: `UTR-PAID-${ts}`,
    });
    assert(!paidPay.success && paidPay.code === "INVOICE_ALREADY_PAID", "Rejects payment against PAID invoice");

    // Cannot cancel invoice that has receipts
    const cancelPaidRes = await cancelStudentInvoiceAction(inv1.id, "Attempt cancel paid");
    assert(!cancelPaidRes.success && cancelPaidRes.code === "CANNOT_CANCEL_PAID_INVOICE", "Rejects cancelling invoice with receipts");

    // Generate Invoice 2 for student 1, cancel it, then attempt payment
    const inv2Res = await generateStudentInvoiceAction({
      studentId: createdStudentIds[1],
      enrolmentId: createdEnrolmentIds[1],
      feeStructureId: structureId,
      dueDate: new Date(Date.now() + 7 * 86400000),
    });
    assert(inv2Res.success && !!inv2Res.data, "Generated Invoice 2 for cancellation test");
    const inv2 = inv2Res.data!;
    createdInvoiceIds.push(inv2.id);

    const cancelRes = await cancelStudentInvoiceAction(inv2.id, "Synthetic duplicate waiver test");
    assert(cancelRes.success && cancelRes.data?.status === "CANCELLED", "cancelStudentInvoiceAction marks invoice CANCELLED");

    const cancelPayRes = await recordFeePaymentAction({
      invoiceId: inv2.id,
      amountPaid: 500,
      paymentMethod: "UPI",
      transactionReference: `UTR-CANC-${ts}`,
    });
    assert(!cancelPayRes.success && cancelPayRes.code === "INVOICE_CANCELLED", "Rejects payment against CANCELLED invoice");

    const cancelReceipts = await prisma.feeReceipt.count({ where: { invoiceId: inv2.id } });
    assert(cancelReceipts === 0, "Zero receipts created for CANCELLED invoice");

    // 4. Concurrency Tests (Promise.all)
    console.log("\n4. Testing concurrent invoice generation & concurrent payments (Promise.all)...");
    const parallelInvResults = await Promise.all([
      generateStudentInvoiceAction({
        studentId: createdStudentIds[2],
        enrolmentId: createdEnrolmentIds[2],
        feeStructureId: structureId,
        dueDate: new Date(Date.now() + 7 * 86400000),
      }),
      generateStudentInvoiceAction({
        studentId: createdStudentIds[3],
        enrolmentId: createdEnrolmentIds[3],
        feeStructureId: structureId,
        dueDate: new Date(Date.now() + 7 * 86400000),
      }),
    ]);
    assert(parallelInvResults.every((r) => r.success && r.data), "Parallel invoice generation succeeded for both students");
    const inv3 = parallelInvResults[0].data!;
    const inv4 = parallelInvResults[1].data!;
    createdInvoiceIds.push(inv3.id, inv4.id);
    assert(inv3.invoiceNumber !== inv4.invoiceNumber, `Parallel invoices got distinct sequential numbers (${inv3.invoiceNumber}, ${inv4.invoiceNumber})`);

    // Parallel over-limit payments on inv3 (2 x ₹2000 on ₹3000.55 invoice -> at most 1 succeeds!)
    const parallelPayResults = await Promise.all([
      recordFeePaymentAction({
        invoiceId: inv3.id,
        amountPaid: 2000,
        paymentMethod: "UPI",
        transactionReference: `UTR-PAR1-${ts}`,
      }),
      recordFeePaymentAction({
        invoiceId: inv3.id,
        amountPaid: 2000,
        paymentMethod: "UPI",
        transactionReference: `UTR-PAR2-${ts}`,
      }),
    ]);
    const paySuccesses = parallelPayResults.filter((r) => r.success);
    const payFailures = parallelPayResults.filter((r) => !r.success);
    for (const r of paySuccesses) {
      if (r.data?.receipt.id) createdReceiptIds.push(r.data.receipt.id);
    }
    assert(paySuccesses.length === 1 && payFailures.length === 1, "Concurrent 2x ₹2000 on ₹3000.55: exactly 1 succeeds, 1 rejected (no overpayment)");

    // Parallel valid partial payments on inv4 (2 x ₹1000 on ₹3000.55 -> both succeed with distinct receipt numbers)
    const parallelValidPay = await Promise.all([
      recordFeePaymentAction({
        invoiceId: inv4.id,
        amountPaid: 1000,
        paymentMethod: "CARD",
        transactionReference: `UTR-PAR3-${ts}`,
      }),
      recordFeePaymentAction({
        invoiceId: inv4.id,
        amountPaid: 1000,
        paymentMethod: "CASH",
        transactionReference: `UTR-PAR4-${ts}`,
      }),
    ]);
    assert(parallelValidPay.every((r) => r.success && r.data), "Concurrent valid partial payments both succeeded");
    for (const r of parallelValidPay) {
      if (r.data?.receipt.id) createdReceiptIds.push(r.data.receipt.id);
    }
    assert(
      parallelValidPay[0].data!.receipt.receiptNumber !== parallelValidPay[1].data!.receipt.receiptNumber,
      `Concurrent receipts got distinct sequential numbers (${parallelValidPay[0].data!.receipt.receiptNumber}, ${parallelValidPay[1].data!.receipt.receiptNumber})`
    );

    // 5. Dashboard & Reports Reconciliation (CANCELLED excluded, PARTIALLY_PAID included)
    console.log("\n5. Testing Dashboard, Overview & Reports reconciliation...");
    const overviewRes = await getFinanceOverviewAction();
    const reportRes = await ReportsRepository.getFinanceCollectionReport();
    assert(overviewRes.success && !!overviewRes.data, "getFinanceOverviewAction succeeds");
    assert(reportRes.success && !!reportRes.data, "ReportsRepository.getFinanceCollectionReport succeeds");

    const allInvoices = await prisma.studentFeeInvoice.findMany({ include: { receipts: true } });
    const allReceipts = await prisma.feeReceipt.findMany();
    const expectedDemandPaise = sumPaise(
      allInvoices.filter((i) => i.status !== "CANCELLED").map((i) => i.totalDemand)
    );
    const expectedCollectedPaise = sumPaise(allReceipts.map((r) => r.amountPaid));
    const expectedOutstandingPaise = allInvoices
      .filter((i) => i.status !== "CANCELLED")
      .reduce((acc, i) => {
        const paid = sumPaise(i.receipts.map((r) => r.amountPaid));
        return acc + Math.max(0, toPaise(i.totalDemand) - paid);
      }, 0);

    assert(
      toPaise(overviewRes.data!.totalDemand) === expectedDemandPaise,
      `Overview totalDemand matches active demand excluding CANCELLED (₹${overviewRes.data!.totalDemand})`
    );
    assert(
      toPaise(overviewRes.data!.totalCollected) === expectedCollectedPaise,
      `Overview totalCollected matches all receipts (₹${overviewRes.data!.totalCollected})`
    );
    assert(
      toPaise(overviewRes.data!.totalOutstanding) === expectedOutstandingPaise,
      `Overview totalOutstanding matches active outstanding (₹${overviewRes.data!.totalOutstanding})`
    );
    assert(
      toPaise(reportRes.data!.summary.totalDemand) === expectedDemandPaise &&
        toPaise(reportRes.data!.summary.totalPaid) === expectedCollectedPaise &&
        toPaise(reportRes.data!.summary.outstanding) === expectedOutstandingPaise,
      "ReportsRepository collection totals match FeeRepository overview to the paise"
    );

    const inv2ReportRow = reportRes.data!.items.find((i) => i.invoiceId === inv2.id);
    assert(inv2ReportRow?.status === "CANCELLED" && inv2ReportRow.outstandingBalance === 0, "CANCELLED invoice shows 0 outstanding in collection report");

    const defaultersRes = await ReportsRepository.getDefaultersReport();
    assert(
      defaultersRes.success &&
        !defaultersRes.data!.some((d) => d.studentId === createdStudentIds[1]),
      "CANCELLED invoice student excluded from Defaulters report"
    );

    // 6. Immutable FinanceAuditLog & SQLite Trigger Enforcement
    console.log("\n6. Testing FinanceAuditLog creation and SQLite append-only triggers...");
    const auditLogs = await prisma.financeAuditLog.findMany({
      where: { entityId: { in: [structureId, inv1.id, inv2.id] } },
    });
    assert(auditLogs.length >= 5, `Recorded ${auditLogs.length} FinanceAuditLog entries for structure, invoices, payments, cancellation`);
    const sampleAudit = auditLogs[0];
    let updateBlocked = false;
    try {
      await prisma.$executeRawUnsafe(
        `UPDATE FinanceAuditLog SET action = 'TAMPERED' WHERE id = '${sampleAudit.id}'`
      );
    } catch {
      updateBlocked = true;
    }
    assert(updateBlocked, "SQLite trigger blocks UPDATE on FinanceAuditLog");

    let deleteBlocked = false;
    try {
      await prisma.$executeRawUnsafe(
        `DELETE FROM FinanceAuditLog WHERE id = '${sampleAudit.id}'`
      );
    } catch {
      deleteBlocked = true;
    }
    assert(deleteBlocked, "SQLite trigger blocks DELETE on FinanceAuditLog");

    // 7. RBAC Denial Tests
    console.log("\n7. Testing RBAC denials for Faculty and Student...");
    setTestSessionToken(facultyToken);
    const facOverview = await getFinanceOverviewAction();
    const facCancel = await cancelStudentInvoiceAction(inv3.id, "Unauthorized");
    assert(!facOverview.success && !facCancel.success, "FACULTY_MEMBER denied Finance overview and invoice cancellation");

    setTestSessionToken(studentToken);
    const stuPay = await recordFeePaymentAction({
      invoiceId: inv3.id,
      amountPaid: 100,
      paymentMethod: "UPI",
      transactionReference: `UTR-STU-${ts}`,
    });
    const stuStruct = await createFeeStructureAction({
      academicYearId: currentYear.id,
      programmeId: programme.id,
      semesterNumber: semester.semesterNumber,
      name: "Unauthorized",
      feeHeads: [{ headName: "Hack", amount: 1 }],
    });
    assert(!stuPay.success && !stuStruct.success, "STUDENT_VIEWER denied fee collection and fee structure creation");

    // Student portal own ledger check (non-CANCELLED demand)
    const stuLedger = await FeeRepository.getStudentFeeLedger(createdStudentIds[1]);
    assert(
      stuLedger.success && stuLedger.data?.totalDemand === 0 && stuLedger.data?.outstandingBalance === 0,
      "Student ledger excludes CANCELLED invoice from totalDemand and outstandingBalance"
    );
  } finally {
    // Cleanup mutable synthetic records in isolated_test.db (FinanceAuditLog stays append-only)
    setTestSessionToken(null);
    if (createdReceiptIds.length > 0) {
      await prisma.feeReceipt.deleteMany({ where: { id: { in: createdReceiptIds } } });
    }
    if (createdInvoiceIds.length > 0) {
      await prisma.studentFeeInvoice.deleteMany({ where: { id: { in: createdInvoiceIds } } });
    }
    if (createdStructureIds.length > 0) {
      await prisma.feeHead.deleteMany({ where: { feeStructureId: { in: createdStructureIds } } });
      await prisma.feeStructure.deleteMany({ where: { id: { in: createdStructureIds } } });
    }
    if (createdEnrolmentIds.length > 0) {
      await prisma.enrolment.deleteMany({ where: { id: { in: createdEnrolmentIds } } });
    }
    if (createdStudentIds.length > 0) {
      await prisma.student.deleteMany({ where: { id: { in: createdStudentIds } } });
    }
  }

  // 8. Migration Readiness on Disposable Copies
  console.log("\n8. Testing Prisma migrations on disposable fresh & dev-copy databases...");
  const tmpDir = path.resolve("G:/rpihm-campusos/prisma");
  const freshDb = path.join(tmpDir, "disposable_d2_fresh.db");
  const copyDb = path.join(tmpDir, "disposable_d2_copy.db");
  try {
    if (fs.existsSync(freshDb)) fs.unlinkSync(freshDb);
    if (fs.existsSync(copyDb)) fs.unlinkSync(copyDb);

    execSync("npx prisma migrate deploy", {
      cwd: "G:/rpihm-campusos",
      env: { ...process.env, DATABASE_URL: `file:${freshDb.replace(/\\/g, "/")}` },
      stdio: "pipe",
    });
    const freshClient = new PrismaClient({ datasources: { db: { url: `file:${freshDb.replace(/\\/g, "/")}` } } });
    const freshTables = await freshClient.$queryRawUnsafe<Array<{ name: string }>>(
      `SELECT name FROM sqlite_master WHERE type='table' AND name IN ('FinanceSequence', 'FinanceAuditLog')`
    );
    await freshClient.$disconnect();
    assert(freshTables.length === 2, "Fresh DB migrate deploy created FinanceSequence and FinanceAuditLog");

    fs.copyFileSync(devDbPath, copyDb);
    execSync("npx prisma migrate deploy", {
      cwd: "G:/rpihm-campusos",
      env: { ...process.env, DATABASE_URL: `file:${copyDb.replace(/\\/g, "/")}` },
      stdio: "pipe",
    });
    const copyClient = new PrismaClient({ datasources: { db: { url: `file:${copyDb.replace(/\\/g, "/")}` } } });
    const copyInvCount = await copyClient.studentFeeInvoice.count();
    const copyRecCount = await copyClient.feeReceipt.count();
    await copyClient.$disconnect();
    assert(copyInvCount >= 0 && copyRecCount >= 0, `Disposable dev.db copy migrated cleanly (invoices=${copyInvCount}, receipts=${copyRecCount})`);
  } finally {
    if (fs.existsSync(freshDb)) fs.unlinkSync(freshDb);
    if (fs.existsSync(copyDb)) fs.unlinkSync(copyDb);
  }

  // 9. Operational DB & Backup Invariance
  console.log("\n9. Verifying operational database & backup invariance...");
  assert(sha256(devDbPath) === devHashBefore && fs.statSync(devDbPath).size === devSizeBefore, "prisma/dev.db unchanged");
  assert(sha256(bakDbPath) === bakHashBefore && fs.statSync(bakDbPath).size === bakSizeBefore, "prisma/dev.db.pre_notices_migration.bak unchanged");

  console.log(`\n=================================================================`);
  console.log(`MILESTONE D.2 SUMMARY: ${passed} passed, ${failed} failed`);
  console.log(`=================================================================`);
  if (failed > 0) process.exit(1);
}

runTests()
  .catch((err) => {
    console.error("Test runner fatal error:", err);
    process.exit(1);
  })
  .finally(async () => {
    if (prismaRef) await prismaRef.$disconnect();
  });
