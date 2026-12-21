import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execSync } from "child_process";

const disposableDbPath = path.resolve("G:/rpihm-campusos/prisma/disposable_d3_workspace.db");
if (fs.existsSync(disposableDbPath)) fs.unlinkSync(disposableDbPath);
process.env.DATABASE_URL = `file:${disposableDbPath.replace(/\\/g, "/")}`;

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

  const { createSession } = await import("../src/lib/auth/session");
  const { setTestSessionToken } = await import("../src/lib/auth/guards");
  const { formatInr, amountToWordsInr } = await import("../src/lib/utils/money");
  const { FeeRepository } = await import("../src/lib/dal/feeRepository");
  const { ReportsRepository } = await import("../src/lib/dal/reportsRepository");
  const {
    getFinanceOverviewAction,
    getFinanceInvoicesAction,
    getFinanceReceiptsAction,
    getPrintableReceiptAction,
  } = await import("../src/lib/actions/fees");

  const devDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db");
  const bakDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db.pre_notices_migration.bak");
  const devHashBefore = sha256(devDbPath);
  const bakHashBefore = sha256(bakDbPath);

  console.log("=================================================================");
  console.log("CAMPUSOS — MILESTONE D.3: FINANCE WORKSPACE & RECEIPTS SUITE");
  console.log("Target Database: prisma/disposable_d3_workspace.db");
  console.log("=================================================================\n");

  // 1. Money Formatting & Amount in Words
  console.log("1. Testing formatInr and amountToWordsInr...");
  assert(amountToWordsInr(0) === "Rupees Zero Only", "amountToWordsInr(0)");
  assert(amountToWordsInr(0.01) === "Paise One Only", "amountToWordsInr(0.01)");
  assert(
    amountToWordsInr(12500.5) === "Rupees Twelve Thousand Five Hundred and Paise Fifty Only",
    "amountToWordsInr(12500.5)"
  );
  assert(amountToWordsInr(100000) === "Rupees One Lakh Only", "amountToWordsInr(100000)");
  assert(amountToWordsInr(10000000) === "Rupees One Crore Only", "amountToWordsInr(10000000)");
  assert(amountToWordsInr(-5) === "", "amountToWordsInr rejects negative");
  assert(formatInr(12500.5).includes("12,500.50"), `formatInr formats Indian currency: ${formatInr(12500.5)}`);

  // Seed isolated synthetic records
  const ay26 = await prisma.academicYear.create({
    data: { code: "2026-27", name: "AY 2026-27", startDate: new Date("2026-07-01"), endDate: new Date("2027-05-31"), isCurrent: true, status: "ACTIVE" },
  });
  const ay25 = await prisma.academicYear.create({
    data: { code: "2025-26", name: "AY 2025-26", startDate: new Date("2025-07-01"), endDate: new Date("2026-05-31"), isCurrent: false, status: "ACTIVE" },
  });
  const dept = await prisma.department.create({ data: { code: "HM", name: "Hospitality", status: "ACTIVE" } });
  const prog = await prisma.programme.create({ data: { code: "BHM", name: "B.Sc. Hospitality", departmentId: dept.id, durationYears: 3, degreeLevel: "UG", status: "ACTIVE" } });
  const sem = await prisma.semester.create({ data: { programmeId: prog.id, semesterNumber: 1, termType: "ODD", status: "ACTIVE" } });
  const div = await prisma.division.create({ data: { name: "Div A", semesterId: sem.id, maxCapacity: 60, status: "ACTIVE" } });

  const stuA = await prisma.student.create({ data: { rollNumber: "D3-R-A", prn: "D3-PRN-A", fullName: "Student Alpha", email: "alpha@example.invalid", phone: "9000000001", dob: new Date("2005-01-01"), status: "ACTIVE" } });
  const stuB = await prisma.student.create({ data: { rollNumber: "D3-R-B", prn: "D3-PRN-B", fullName: "Student Beta", email: "beta@example.invalid", phone: "9000000002", dob: new Date("2005-01-02"), status: "ACTIVE" } });
  const stuC = await prisma.student.create({ data: { rollNumber: "D3-R-C", prn: "D3-PRN-C", fullName: "Student Gamma", email: "gamma@example.invalid", phone: "9000000003", dob: new Date("2005-01-03"), status: "ACTIVE" } });

  const enrA = await prisma.enrolment.create({ data: { studentId: stuA.id, academicYearId: ay26.id, programmeId: prog.id, semesterId: sem.id, divisionId: div.id, status: "ENROLLED" } });
  const enrB = await prisma.enrolment.create({ data: { studentId: stuB.id, academicYearId: ay26.id, programmeId: prog.id, semesterId: sem.id, divisionId: div.id, status: "ENROLLED" } });
  const enrC = await prisma.enrolment.create({ data: { studentId: stuC.id, academicYearId: ay25.id, programmeId: prog.id, semesterId: sem.id, divisionId: div.id, status: "ENROLLED" } });

  const principal = await prisma.userAccount.create({ data: { email: "p@example.invalid", passwordHash: "h", salt: "s", fullName: "Principal", role: "SYSTEM_ADMIN", isActive: true } });
  const hod = await prisma.userAccount.create({ data: { email: "h@example.invalid", passwordHash: "h", salt: "s", fullName: "HOD", role: "ACADEMIC_ADMIN", isActive: true } });
  const faculty = await prisma.userAccount.create({ data: { email: "f@example.invalid", passwordHash: "h", salt: "s", fullName: "Faculty", role: "FACULTY_MEMBER", isActive: true } });
  const userStuA = await prisma.userAccount.create({ data: { email: "sa@example.invalid", passwordHash: "h", salt: "s", fullName: "Student Alpha", role: "STUDENT_VIEWER", studentId: stuA.id, isActive: true } });
  const actor = { id: principal.id, role: principal.role };

  const fs26 = (await FeeRepository.createFeeStructure({ academicYearId: ay26.id, programmeId: prog.id, semesterNumber: 1, name: "BHM Sem 1 2026-27", feeHeads: [{ headName: "Tuition", amount: 10000 }, { headName: "Lab", amount: 2500.5 }] }, actor)).data!;
  const fs25 = (await FeeRepository.createFeeStructure({ academicYearId: ay25.id, programmeId: prog.id, semesterNumber: 1, name: "BHM Sem 1 2025-26", feeHeads: [{ headName: "Tuition", amount: 8000 }] }, actor)).data!;

  // A: Partially paid (12500.50 demand, 5000.50 paid -> 7500 out)
  const invA = (await FeeRepository.generateStudentInvoice({ studentId: stuA.id, enrolmentId: enrA.id, feeStructureId: fs26.id, dueDate: new Date("2026-09-01"), generatedById: principal.id }, actor)).data!;
  const recA = (await FeeRepository.recordFeePayment({ invoiceId: invA.id, amountPaid: 5000.5, paymentMethod: "UPI", transactionReference: "D3-UTR-A1", collectedById: principal.id }, actor)).data!.receipt;

  // B: Paid (12500.50 demand, 12500.50 paid -> 0 out)
  const invB = (await FeeRepository.generateStudentInvoice({ studentId: stuB.id, enrolmentId: enrB.id, feeStructureId: fs26.id, dueDate: new Date("2026-09-01"), generatedById: principal.id }, actor)).data!;
  const recB = (await FeeRepository.recordFeePayment({ invoiceId: invB.id, amountPaid: 12500.5, paymentMethod: "NEFT_RTGS", transactionReference: "D3-UTR-B1", collectedById: principal.id }, actor)).data!.receipt;

  // C: Cancelled (8000 demand) with preserved historical receipt? Also one unpaid!
  const invC = (await FeeRepository.generateStudentInvoice({ studentId: stuC.id, enrolmentId: enrC.id, feeStructureId: fs25.id, dueDate: new Date("2025-09-01"), generatedById: principal.id }, actor)).data!;
  await FeeRepository.cancelStudentInvoice(invC.id, "D3 cancelled invoice test", actor);

  const principalTok = (await createSession(principal.id)).token;
  const hodTok = (await createSession(hod.id)).token;
  const facultyTok = (await createSession(faculty.id)).token;
  const stuATok = (await createSession(userStuA.id)).token;

  // 2. Overview status counts & active demand consistency
  console.log("\n2. Testing Finance Overview status counts & totals...");
  setTestSessionToken(principalTok);
  const ovRes = await getFinanceOverviewAction();
  assert(ovRes.success && !!ovRes.data, "getFinanceOverviewAction succeeds for SYSTEM_ADMIN");
  assert(
    ovRes.data?.totalDemand === 25001 &&
      ovRes.data?.totalCollected === 17501 &&
      ovRes.data?.totalOutstanding === 7500,
    `Overview active totals exact: demand=${ovRes.data?.totalDemand}, collected=${ovRes.data?.totalCollected}, out=${ovRes.data?.totalOutstanding}`
  );
  assert(
    ovRes.data?.partiallyPaidInvoices === 1 &&
      ovRes.data?.paidInvoices === 1 &&
      ovRes.data?.cancelledInvoices === 1 &&
      ovRes.data?.pendingInvoices === 0 &&
      ovRes.data?.totalInvoices === 2 &&
      ovRes.data?.totalInvoicesAll === 3,
    "Overview invoice lifecycle counts exact (partial=1, paid=1, cancelled=1, active=2, all=3)"
  );

  // 3. Invoice Directory Search & Filtering
  console.log("\n3. Testing Student Invoices directory search & filtering...");
  const allInvs = await getFinanceInvoicesAction();
  assert(allInvs.success && allInvs.data?.length === 3, "Directory returns all 3 persisted invoices");
  const searchAlpha = await getFinanceInvoicesAction({ search: "Alpha" });
  assert(searchAlpha.success && searchAlpha.data?.length === 1 && searchAlpha.data[0].invoiceNumber === invA.invoiceNumber, "Search by student name finds Invoice A");
  const filterAy25 = await getFinanceInvoicesAction({ academicYearId: ay25.id });
  assert(filterAy25.success && filterAy25.data?.length === 1 && filterAy25.data[0].id === invC.id, "Filter by AY 2025-26 finds Invoice C");
  const filterCancelled = await getFinanceInvoicesAction({ status: "CANCELLED" });
  assert(
    filterCancelled.success &&
      filterCancelled.data?.length === 1 &&
      filterCancelled.data[0].outstandingBalance === 0,
    "Filter by CANCELLED returns Invoice C with ₹0 outstanding"
  );

  // 4. Receipts Directory & Printable Receipt Lookup (Zero Mutation)
  console.log("\n4. Testing Receipts directory & read-only Printable Receipt lookup...");
  const upiRecs = await getFinanceReceiptsAction({ paymentMethod: "UPI" });
  assert(upiRecs.success && upiRecs.data?.length === 1 && upiRecs.data[0].id === recA.id, "Filter receipts by UPI returns Receipt A");

  const receiptCountBefore = await prisma.feeReceipt.count();
  const auditCountBefore = await prisma.financeAuditLog.count();

  const printById = await getPrintableReceiptAction(recA.id);
  const printByNo = await getPrintableReceiptAction(recA.receiptNumber);
  assert(
    printById.success &&
      printById.data?.receiptNumber === recA.receiptNumber &&
      printById.data?.amountPaid === 5000.5 &&
      printById.data?.invoice.remainingBalance === 7500 &&
      printById.data?.invoice.feeHeads.length === 2,
    "Printable receipt by ID matches DB record with exact remaining balance (₹7,500) and fee heads"
  );
  assert(printByNo.success && printByNo.data?.id === recA.id, "Printable receipt lookup works by receiptNumber too");

  assert(
    (await prisma.feeReceipt.count()) === receiptCountBefore &&
      (await prisma.financeAuditLog.count()) === auditCountBefore,
    "Opening printable receipt causes zero database mutations"
  );

  // 5. Reports Consistency
  console.log("\n5. Testing Finance Collection Report consistency...");
  const repRes = await ReportsRepository.getFinanceCollectionReport();
  assert(
    repRes.success &&
      repRes.data?.summary.totalDemand === 25001 &&
      repRes.data?.summary.totalPaid === 17501 &&
      repRes.data?.summary.outstanding === 7500,
    "ReportsRepository collection totals match Finance Overview to the paise"
  );

  // 6. RBAC & Student Self-Scope
  console.log("\n6. Testing RBAC & student self-scope...");
  setTestSessionToken(hodTok);
  assert((await getFinanceInvoicesAction()).success && (await getPrintableReceiptAction(recB.id)).success, "ACADEMIC_ADMIN (HOD) retains Finance read & receipt access");

  setTestSessionToken(facultyTok);
  assert(
    !(await getFinanceInvoicesAction()).success &&
      !(await getFinanceReceiptsAction()).success &&
      !(await getPrintableReceiptAction(recA.id)).success,
    "FACULTY_MEMBER denied invoices, receipts directory, and printable receipt"
  );

  setTestSessionToken(stuATok);
  assert(
    !(await getFinanceInvoicesAction()).success && !(await getFinanceReceiptsAction()).success,
    "STUDENT_VIEWER denied institutional invoices and receipts directories"
  );
  assert((await getPrintableReceiptAction(recA.id)).success, "STUDENT_VIEWER allowed own printable receipt (recA)");
  const crossStu = await getPrintableReceiptAction(recB.id);
  assert(!crossStu.success && crossStu.code === "FORBIDDEN", "STUDENT_VIEWER denied another student's receipt (recB)");

  // 7. Operational DB Invariance
  console.log("\n7. Verifying operational DB & backup invariance...");
  assert(sha256(devDbPath) === devHashBefore, "prisma/dev.db unchanged");
  assert(sha256(bakDbPath) === bakHashBefore, "prisma/dev.db.pre_notices_migration.bak unchanged");

  console.log(`\n=================================================================`);
  console.log(`MILESTONE D.3 SUMMARY: ${passed} passed, ${failed} failed`);
  console.log(`=================================================================`);
  if (failed > 0) process.exit(1);
}

runTests()
  .catch((err) => {
    console.error("D.3 test fatal error:", err);
    process.exit(1);
  })
  .finally(async () => {
    if (prismaRef) await prismaRef.$disconnect();
    try {
      if (fs.existsSync(disposableDbPath)) fs.unlinkSync(disposableDbPath);
    } catch { /* Windows SQLite lock release */ }
  });
