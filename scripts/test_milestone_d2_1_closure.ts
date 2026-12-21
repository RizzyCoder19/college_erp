import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execSync } from "child_process";

const disposableDbPath = path.resolve("G:/rpihm-campusos/prisma/disposable_d2_1_closure.db");
if (fs.existsSync(disposableDbPath)) fs.unlinkSync(disposableDbPath);
process.env.DATABASE_URL = `file:${disposableDbPath.replace(/\\/g, "/")}`;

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
  execSync("npx prisma migrate deploy", {
    cwd: "G:/rpihm-campusos",
    env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL },
    stdio: "pipe",
  });

  const { default: prisma } = await import("../src/lib/db");
  prismaRef = prisma;

  // Apply FinanceAuditLog append-only triggers to disposable DB
  await prisma.$executeRawUnsafe(`
    CREATE TRIGGER IF NOT EXISTS trig_prevent_update_finance_audit_log
    BEFORE UPDATE ON FinanceAuditLog
    BEGIN
      SELECT RAISE(ABORT, 'FinanceAuditLog records are immutable and cannot be updated.');
    END;
  `);
  await prisma.$executeRawUnsafe(`
    CREATE TRIGGER IF NOT EXISTS trig_prevent_delete_finance_audit_log
    BEFORE DELETE ON FinanceAuditLog
    BEGIN
      SELECT RAISE(ABORT, 'FinanceAuditLog records are immutable and cannot be deleted.');
    END;
  `);

  const {
    isFiniteMoneyNumber,
    toPaise,
    fromPaise,
    sumPaise,
    isValidPositiveMoney,
    isValidNonNegativeMoney,
  } = await import("../src/lib/utils/money");
  const { FeeRepository } = await import("../src/lib/dal/feeRepository");
  const { ReportsRepository } = await import("../src/lib/dal/reportsRepository");

  const devDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db");
  const bakDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db.pre_notices_migration.bak");
  const devHashBefore = sha256(devDbPath);
  const bakHashBefore = sha256(bakDbPath);

  console.log("=================================================================");
  console.log("CAMPUSOS — MILESTONE D.2.1: FINANCE INTEGRITY CLOSURE SUITE");
  console.log("Target Database: prisma/disposable_d2_1_closure.db");
  console.log("=================================================================\n");

  // Seed minimal clean cohorts
  const admin = await prisma.userAccount.create({
    data: {
      email: "d21.principal@example.invalid",
      passwordHash: "synthetic-hash",
      salt: "synthetic-salt",
      fullName: "D2.1 Principal",
      role: "SYSTEM_ADMIN",
      isActive: true,
    },
  });
  const actor = { id: admin.id, role: admin.role };

  const ay26 = await prisma.academicYear.create({
    data: {
      code: "2026-27",
      name: "AY 2026-27",
      startDate: new Date("2026-07-01"),
      endDate: new Date("2027-05-31"),
      isCurrent: true,
      status: "ACTIVE",
    },
  });
  const ay25 = await prisma.academicYear.create({
    data: {
      code: "2025-26",
      name: "AY 2025-26",
      startDate: new Date("2025-07-01"),
      endDate: new Date("2026-05-31"),
      isCurrent: false,
      status: "ACTIVE",
    },
  });
  const ay27 = await prisma.academicYear.create({
    data: {
      code: "2027-28",
      name: "AY 2027-28",
      startDate: new Date("2027-07-01"),
      endDate: new Date("2028-05-31"),
      isCurrent: false,
      status: "ACTIVE",
    },
  });

  const dept = await prisma.department.create({
    data: { code: "HM", name: "Hospitality Management", status: "ACTIVE" },
  });
  const prog = await prisma.programme.create({
    data: {
      code: "BHM",
      name: "B.Sc. Hospitality",
      departmentId: dept.id,
      durationYears: 3,
      degreeLevel: "UG",
      status: "ACTIVE",
    },
  });
  const sem = await prisma.semester.create({
    data: { programmeId: prog.id, semesterNumber: 1, termType: "ODD", status: "ACTIVE" },
  });
  const div = await prisma.division.create({
    data: { name: "Div A", semesterId: sem.id, maxCapacity: 60, status: "ACTIVE" },
  });

  const students: Array<{ id: string; enrolment26Id: string; enrolment25Id: string; enrolment27Id: string }> = [];
  for (let i = 0; i < 8; i++) {
    const s = await prisma.student.create({
      data: {
        rollNumber: `D21-R-${i}`,
        prn: `D21-PRN-${i}`,
        fullName: `D2.1 Student ${i}`,
        email: `d21.s${i}@example.invalid`,
        phone: `999911000${i}`,
        dob: new Date("2005-01-01"),
        status: "ACTIVE",
      },
    });
    const e26 = await prisma.enrolment.create({
      data: {
        studentId: s.id,
        academicYearId: ay26.id,
        programmeId: prog.id,
        semesterId: sem.id,
        divisionId: div.id,
        status: "ENROLLED",
      },
    });
    const e25 = await prisma.enrolment.create({
      data: {
        studentId: s.id,
        academicYearId: ay25.id,
        programmeId: prog.id,
        semesterId: sem.id,
        divisionId: div.id,
        status: "ENROLLED",
      },
    });
    const e27 = await prisma.enrolment.create({
      data: {
        studentId: s.id,
        academicYearId: ay27.id,
        programmeId: prog.id,
        semesterId: sem.id,
        divisionId: div.id,
        status: "ENROLLED",
      },
    });
    students.push({ id: s.id, enrolment26Id: e26.id, enrolment25Id: e25.id, enrolment27Id: e27.id });
  }

  // -------------------------------------------------------------------------
  // SECTION 1: Integer-Paise Boundary Tests
  // -------------------------------------------------------------------------
  console.log("1. Testing integer-paise boundaries...");
  assert(isValidNonNegativeMoney(0) && !isValidPositiveMoney(0), "₹0 is non-negative but not positive");
  assert(isValidPositiveMoney(0.01) && isValidPositiveMoney(12345.67), "Accepts ₹0.01 and ₹12345.67");
  assert(!isValidNonNegativeMoney(-0.01) && !isValidPositiveMoney(-100), "Rejects negative values (-0.01, -100)");
  assert(!isFiniteMoneyNumber(NaN) && !isFiniteMoneyNumber(Infinity) && !isFiniteMoneyNumber(-Infinity), "Rejects NaN, Infinity, -Infinity");
  assert(!isFiniteMoneyNumber("100" as unknown) && !isValidPositiveMoney("100" as unknown), "Rejects string inputs");
  assert(toPaise(0.1) + toPaise(0.2) === 30 && fromPaise(30) === 0.3, "1-decimal 0.1 + 0.2 === 0.3");
  assert(toPaise(10.004) === 1000 && toPaise(10.005) === 1001 && fromPaise(1001) === 10.01, ">2 decimals rounds consistently to nearest paise");
  let repeatedPaise = 0;
  for (let i = 0; i < 100; i++) repeatedPaise += toPaise(0.01);
  for (let i = 0; i < 100; i++) repeatedPaise -= toPaise(0.01);
  assert(repeatedPaise === 0 && fromPaise(repeatedPaise) === 0, "100x +0.01 and -0.01 returns exact 0");
  assert(fromPaise(sumPaise([19.99, 0.01, 100.5])).toFixed(2) === "120.50", "Display/CSV toFixed(2) matches paise sum (120.50)");

  // -------------------------------------------------------------------------
  // SECTION 2: Sequence Collision Safety Against Pre-Existing Records
  // -------------------------------------------------------------------------
  console.log("\n2. Testing sequence collision safety against existing records...");
  const fs26Res = await FeeRepository.createFeeStructure(
    {
      academicYearId: ay26.id,
      programmeId: prog.id,
      semesterNumber: 1,
      name: "D2.1 Structure 2026-27",
      feeHeads: [{ headName: "Tuition", amount: 10000 }],
    },
    actor
  );
  assert(fs26Res.success && !!fs26Res.data, "Created 2026-27 FeeStructure");
  const fs26Id = fs26Res.data!.id;

  // Insert legacy invoice INV-2026-27-0007 and legacy receipt REC-2026-27-000012 with NO FinanceSequence rows yet
  const legacyInv = await prisma.studentFeeInvoice.create({
    data: {
      invoiceNumber: "INV-2026-27-0007",
      studentId: students[0].id,
      enrolmentId: students[0].enrolment26Id,
      feeStructureId: fs26Id,
      totalDemand: 5000,
      status: "PAID",
      dueDate: new Date("2026-08-01"),
    },
  });
  await prisma.feeReceipt.create({
    data: {
      receiptNumber: "REC-2026-27-000012",
      invoiceId: legacyInv.id,
      studentId: students[0].id,
      amountPaid: 5000,
      paymentMethod: "CASH",
      transactionReference: "LEGACY-REF-0012",
      collectedById: admin.id,
    },
  });

  // Next generated invoice must be INV-2026-27-0008 (NOT 0001!)
  const nextInvRes = await FeeRepository.generateStudentInvoice(
    {
      studentId: students[1].id,
      enrolmentId: students[1].enrolment26Id,
      feeStructureId: fs26Id,
      dueDate: new Date("2026-08-15"),
      generatedById: admin.id,
    },
    actor
  );
  assert(nextInvRes.success && nextInvRes.data?.invoiceNumber === "INV-2026-27-0008", `Next invoice after 0007 is ${nextInvRes.data?.invoiceNumber} (no collision)`);

  // Next generated receipt must be REC-2026-27-000013 (NOT 000001!)
  const nextRecRes = await FeeRepository.recordFeePayment(
    {
      invoiceId: nextInvRes.data!.id,
      amountPaid: 4000.5,
      paymentMethod: "UPI",
      transactionReference: "D21-UTR-0013",
      collectedById: admin.id,
    },
    actor
  );
  assert(nextRecRes.success && nextRecRes.data?.receipt.receiptNumber === "REC-2026-27-000013", `Next receipt after 000012 is ${nextRecRes.data?.receipt.receiptNumber} (no collision)`);

  // Failed transaction must NOT consume sequence
  const seqBeforeFail = await prisma.financeSequence.findUnique({
    where: { docType_academicYearCode: { docType: "RECEIPT", academicYearCode: "2026-27" } },
  });
  const failedOverpay = await FeeRepository.recordFeePayment(
    {
      invoiceId: nextInvRes.data!.id,
      amountPaid: 99999,
      paymentMethod: "UPI",
      transactionReference: "D21-UTR-FAIL",
      collectedById: admin.id,
    },
    actor
  );
  const seqAfterFail = await prisma.financeSequence.findUnique({
    where: { docType_academicYearCode: { docType: "RECEIPT", academicYearCode: "2026-27" } },
  });
  assert(!failedOverpay.success && seqBeforeFail?.lastSequence === seqAfterFail?.lastSequence, "Failed transaction does not consume or advance FinanceSequence");

  // Concurrent invoice generation (3 students)
  const parInvs = await Promise.all([
    FeeRepository.generateStudentInvoice({ studentId: students[2].id, enrolmentId: students[2].enrolment26Id, feeStructureId: fs26Id, dueDate: new Date("2026-08-15"), generatedById: admin.id }, actor),
    FeeRepository.generateStudentInvoice({ studentId: students[3].id, enrolmentId: students[3].enrolment26Id, feeStructureId: fs26Id, dueDate: new Date("2026-08-15"), generatedById: admin.id }, actor),
    FeeRepository.generateStudentInvoice({ studentId: students[4].id, enrolmentId: students[4].enrolment26Id, feeStructureId: fs26Id, dueDate: new Date("2026-08-15"), generatedById: admin.id }, actor),
  ]);
  const parInvNums = new Set(parInvs.map((r) => r.data?.invoiceNumber).filter(Boolean));
  assert(parInvs.every((r) => r.success) && parInvNums.size === 3, `Concurrent 3x invoice generation produced 3 unique numbers: ${Array.from(parInvNums).join(", ")}`);

  // Concurrent receipt generation (3 receipts on student[2]'s invoice)
  const parRecs = await Promise.all([
    FeeRepository.recordFeePayment({ invoiceId: parInvs[0].data!.id, amountPaid: 1000, paymentMethod: "UPI", transactionReference: "D21-PAR-R1", collectedById: admin.id }, actor),
    FeeRepository.recordFeePayment({ invoiceId: parInvs[0].data!.id, amountPaid: 1000, paymentMethod: "CASH", transactionReference: "D21-PAR-R2", collectedById: admin.id }, actor),
    FeeRepository.recordFeePayment({ invoiceId: parInvs[0].data!.id, amountPaid: 1000, paymentMethod: "CARD", transactionReference: "D21-PAR-R3", collectedById: admin.id }, actor),
  ]);
  const parRecNums = new Set(parRecs.map((r) => r.data?.receipt.receiptNumber).filter(Boolean));
  assert(parRecs.every((r) => r.success) && parRecNums.size === 3, `Concurrent 3x receipt generation produced 3 unique numbers: ${Array.from(parRecNums).join(", ")}`);

  // Separate AY (2025-26) maintains independent sequence starting at 0001 / 000001
  const fs25Res = await FeeRepository.createFeeStructure(
    { academicYearId: ay25.id, programmeId: prog.id, semesterNumber: 1, name: "D2.1 Structure 2025-26", feeHeads: [{ headName: "Tuition", amount: 5000 }] },
    actor
  );
  const inv25Res = await FeeRepository.generateStudentInvoice(
    { studentId: students[5].id, enrolmentId: students[5].enrolment25Id, feeStructureId: fs25Res.data!.id, dueDate: new Date("2025-08-15"), generatedById: admin.id },
    actor
  );
  const rec25Res = await FeeRepository.recordFeePayment(
    { invoiceId: inv25Res.data!.id, amountPaid: 5000, paymentMethod: "NEFT_RTGS", transactionReference: "D21-AY25-R1", collectedById: admin.id },
    actor
  );
  assert(
    inv25Res.data?.invoiceNumber === "INV-2025-26-0001" && rec25Res.data?.receipt.receiptNumber === "REC-2025-26-000001",
    `Independent AY 2025-26 sequence starts at INV-2025-26-0001 & REC-2025-26-000001`
  );

  // Concurrent first-time sequence init on AY 2027-28 (tests P2002 init-race retry)
  const fs27Res = await FeeRepository.createFeeStructure(
    { academicYearId: ay27.id, programmeId: prog.id, semesterNumber: 1, name: "D2.1 Structure 2027-28", feeHeads: [{ headName: "Tuition", amount: 6000 }] },
    actor
  );
  const raceInvs = await Promise.all([
    FeeRepository.generateStudentInvoice({ studentId: students[6].id, enrolmentId: students[6].enrolment27Id, feeStructureId: fs27Res.data!.id, dueDate: new Date("2027-08-15"), generatedById: admin.id }, actor),
    FeeRepository.generateStudentInvoice({ studentId: students[7].id, enrolmentId: students[7].enrolment27Id, feeStructureId: fs27Res.data!.id, dueDate: new Date("2027-08-15"), generatedById: admin.id }, actor),
  ]);
  const raceNums = new Set(raceInvs.map((r) => r.data?.invoiceNumber).filter(Boolean));
  assert(raceInvs.every((r) => r.success) && raceNums.size === 2, `Concurrent first-time AY 2027-28 init succeeded with 2 unique numbers: ${Array.from(raceNums).join(", ")}`);

  // -------------------------------------------------------------------------
  // SECTION 3: Historical Financial Totals (Coexisting Active, Paid, Cancelled + Historical Receipts)
  // -------------------------------------------------------------------------
  console.log("\n3. Testing historical financial totals with cancelled invoices & preserved receipts...");
  // Cancel parInvs[1] (unpaid, ₹10,000) cleanly via cancelStudentInvoice
  const cancelUnpaid = await FeeRepository.cancelStudentInvoice(parInvs[1].data!.id, "Student withdrew", actor);
  assert(cancelUnpaid.success, "Cancelled unpaid invoice cleanly");

  // Also create a historical CANCELLED invoice that already had a historical receipt (₹2,500.25)
  const histCancelledInv = await prisma.studentFeeInvoice.create({
    data: {
      invoiceNumber: "INV-2025-26-HIST-CANC",
      studentId: students[6].id,
      enrolmentId: students[6].enrolment25Id,
      feeStructureId: fs25Res.data!.id,
      totalDemand: 6000,
      status: "CANCELLED",
      dueDate: new Date("2025-09-01"),
    },
  });
  await prisma.feeReceipt.create({
    data: {
      receiptNumber: "REC-2025-26-HIST-001",
      invoiceId: histCancelledInv.id,
      studentId: students[6].id,
      amountPaid: 2500.25,
      paymentMethod: "CHEQUE",
      transactionReference: "HIST-CHQ-001",
      collectedById: admin.id,
    },
  });

  // Compute exact expected totals from DB state
  // Active invoices:
  // - legacyInv: 5000 (PAID, 5000 paid)
  // - nextInvRes: 10000 (PARTIALLY_PAID, 4000.50 paid -> 5999.50 out)
  // - parInvs[0]: 10000 (PARTIALLY_PAID, 3000 paid -> 7000 out)
  // - parInvs[2]: 10000 (PENDING, 0 paid -> 10000 out)
  // - inv25Res: 5000 (PAID, 5000 paid)
  // - raceInvs[0]: 6000 (PENDING, 0 paid -> 6000 out)
  // - raceInvs[1]: 6000 (PENDING, 0 paid -> 6000 out)
  // Cancelled (excluded from demand & outstanding):
  // - parInvs[1]: 10000 (CANCELLED, 0 paid)
  // - histCancelledInv: 6000 (CANCELLED, 2500.25 historical receipt preserved!)
  // Expected Total Demand = 5000 + 10000 + 10000 + 10000 + 5000 + 6000 + 6000 = 52000.00
  // Expected Total Collected = 5000 + 4000.50 + 3000 + 5000 + 2500.25 = 19500.75
  // Expected Total Outstanding = 5999.50 + 7000 + 10000 + 6000 + 6000 = 34999.50

  const overview = await FeeRepository.getFinanceOverview();
  const overviewData = overview.data as
    | { totalDemand: number; totalCollected: number; totalOutstanding: number }
    | undefined;
  const report = await ReportsRepository.getFinanceCollectionReport();
  const defaulters = await ReportsRepository.getDefaultersReport();
  const feeDefaulters = await FeeRepository.getDefaulterList();
  const cancelledStudentLedger = await FeeRepository.getStudentFeeLedger(students[6].id);

  assert(
    overview.success &&
      overviewData?.totalDemand === 52000 &&
      overviewData?.totalCollected === 19500.75 &&
      overviewData?.totalOutstanding === 34999.5,
    `Overview totals exact: demand=₹${overviewData?.totalDemand}, collected=₹${overviewData?.totalCollected}, outstanding=₹${overviewData?.totalOutstanding}`
  );
  assert(
    report.success &&
      report.data?.summary.totalDemand === 52000 &&
      report.data?.summary.totalPaid === 19500.75 &&
      report.data?.summary.outstanding === 34999.5,
    `Collection report matches overview exact: demand=₹${report.data?.summary.totalDemand}, paid=₹${report.data?.summary.totalPaid}, out=₹${report.data?.summary.outstanding}`
  );
  assert(
    defaulters.success &&
      !defaulters.data!.some((d) => d.studentId === students[3].id) &&
      feeDefaulters.success &&
      !feeDefaulters.data!.some((d) => d.studentId === students[3].id),
    "Cancelled unpaid student[3] excluded from both Defaulters reports"
  );
  // student[6] has active raceInvs[0] (6000) + cancelled histCancelledInv (6000, 2500.25 paid)
  assert(
    cancelledStudentLedger.success &&
      cancelledStudentLedger.data?.totalDemand === 6000 &&
      cancelledStudentLedger.data?.totalPaid === 2500.25 &&
      cancelledStudentLedger.data?.outstandingBalance === 6000,
    `Student[6] ledger excludes cancelled demand (6000), preserves historical receipt (2500.25), active outstanding=6000`
  );

  // -------------------------------------------------------------------------
  // SECTION 4: Audit Completeness & Atomicity
  // -------------------------------------------------------------------------
  console.log("\n4. Testing FinanceAuditLog completeness & rollback atomicity...");
  const audits = await prisma.financeAuditLog.findMany();
  const actionsPresent = new Set(audits.map((a) => a.action));
  assert(
    actionsPresent.has("CREATE") &&
      actionsPresent.has("GENERATE_INVOICE") &&
      actionsPresent.has("RECORD_PAYMENT") &&
      actionsPresent.has("ISSUE_RECEIPT") &&
      actionsPresent.has("CANCEL_INVOICE"),
    `All Finance mutation actions audited: ${Array.from(actionsPresent).join(", ")}`
  );

  // Audit failure must roll back parent mutation (invalid actorId triggers FK failure in FinanceAuditLog)
  const invoiceCountBeforeRollback = await prisma.studentFeeInvoice.count();
  const badActorRes = await FeeRepository.generateStudentInvoice(
    {
      studentId: students[5].id,
      enrolmentId: students[5].enrolment26Id,
      feeStructureId: fs26Id,
      dueDate: new Date("2026-09-01"),
      generatedById: admin.id,
    },
    { id: "non-existent-actor-id", role: "SYSTEM_ADMIN" }
  );
  const invoiceCountAfterRollback = await prisma.studentFeeInvoice.count();
  assert(
    !badActorRes.success && invoiceCountAfterRollback === invoiceCountBeforeRollback,
    "Audit FK failure rolls back parent StudentFeeInvoice creation atomically"
  );

  // -------------------------------------------------------------------------
  // SECTION 5: Operational DB Invariance
  // -------------------------------------------------------------------------
  console.log("\n5. Verifying operational database & backup invariance...");
  assert(sha256(devDbPath) === devHashBefore, "prisma/dev.db SHA-256 unchanged");
  assert(sha256(bakDbPath) === bakHashBefore, "prisma/dev.db.pre_notices_migration.bak SHA-256 unchanged");

  console.log(`\n=================================================================`);
  console.log(`MILESTONE D.2.1 SUMMARY: ${passed} passed, ${failed} failed`);
  console.log(`=================================================================`);
  if (failed > 0) process.exit(1);
}

runTests()
  .catch((err) => {
    console.error("D.2.1 fatal error:", err);
    process.exit(1);
  })
  .finally(async () => {
    if (prismaRef) await prismaRef.$disconnect();
    try {
      if (fs.existsSync(disposableDbPath)) fs.unlinkSync(disposableDbPath);
    } catch { /* Windows SQLite lock release */ }
  });
