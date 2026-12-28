/**
 * CampusOS Functional Completion Batch FC-3
 * Verifies Finance (FC-3A) and Calendar, Facilities & Placements (FC-3B) integrity
 * on a fresh disposable OS-temp copy of prisma/dev.db.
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
  const { FeeRepository } = await import("../src/lib/dal/feeRepository");
  const {
    getFinanceOverviewAction,
    getPrintableReceiptAction,
    getDefaulterListAction,
  } = await import("../src/lib/actions/fees");
  const { CalendarService } = await import("../src/lib/services/calendarService");
  const { FacilitiesRepository } = await import("../src/lib/dal/facilitiesRepository");
  const { PlacementsRepository } = await import("../src/lib/dal/placementsRepository");
  const { createPlacementApplicationAction } = await import("../src/lib/actions/placements");
  const { toPaise } = await import("../src/lib/utils/money");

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
  const id = (s: string) => `fc3-${s}-${tag}`;

  const activeYear = await prisma.academicYear.findFirstOrThrow({ where: { isCurrent: true, status: "ACTIVE" } });
  const progA = await prisma.programme.findFirstOrThrow({ where: { code: "BSCIT" } });
  const progB = await prisma.programme.findFirstOrThrow({ where: { code: "BSC-HS" } });
  const semA = await prisma.semester.findFirstOrThrow({ where: { programmeId: progA.id } });
  const semB = await prisma.semester.findFirstOrThrow({ where: { programmeId: progB.id } });
  const divA = await prisma.division.create({ data: { id: id("div-a"), name: `FC3A-${tag}`, semesterId: semA.id, maxCapacity: 40 } });
  const divB = await prisma.division.create({ data: { id: id("div-b"), name: `FC3B-${tag}`, semesterId: semB.id, maxCapacity: 40 } });

  const stuA = await prisma.student.create({
    data: { id: id("stu-a"), rollNumber: `FC3A-${tag}`, prn: `FC3PA${tag}`, fullName: `FC3 StuA ${tag}`, email: `fc3a-${tag.toLowerCase()}@example.test`, phone: "9000000801", dob: new Date("2005-01-01T00:00:00Z"), status: "ACTIVE" },
  });
  const stuB = await prisma.student.create({
    data: { id: id("stu-b"), rollNumber: `FC3B-${tag}`, prn: `FC3PB${tag}`, fullName: `FC3 StuB ${tag}`, email: `fc3b-${tag.toLowerCase()}@example.test`, phone: "9000000802", dob: new Date("2005-02-01T00:00:00Z"), status: "ACTIVE" },
  });
  const enrA = await prisma.enrolment.create({
    data: { id: id("enr-a"), studentId: stuA.id, academicYearId: activeYear.id, programmeId: progA.id, semesterId: semA.id, divisionId: divA.id, status: "ENROLLED" },
  });
  const enrB = await prisma.enrolment.create({
    data: { id: id("enr-b"), studentId: stuB.id, academicYearId: activeYear.id, programmeId: progB.id, semesterId: semB.id, divisionId: divB.id, status: "ENROLLED" },
  });

  const uAdm = await prisma.userAccount.create({
    data: { id: id("u-adm"), email: `fc3adm-${tag.toLowerCase()}@example.test`, fullName: `FC3 Admin ${tag}`, passwordHash: "unused", salt: "unused", role: "SYSTEM_ADMIN", isActive: true },
  });
  const uHod = await prisma.userAccount.create({
    data: { id: id("u-hod"), email: `fc3hod-${tag.toLowerCase()}@example.test`, fullName: `FC3 HOD ${tag}`, passwordHash: "unused", salt: "unused", role: "ACADEMIC_ADMIN", isActive: true },
  });
  const uStuA = await prisma.userAccount.create({
    data: { id: id("u-stua"), email: `fc3ustua-${tag.toLowerCase()}@example.test`, fullName: `FC3 UStuA ${tag}`, passwordHash: "unused", salt: "unused", role: "STUDENT_VIEWER", studentId: stuA.id, isActive: true },
  });
  const uStuB = await prisma.userAccount.create({
    data: { id: id("u-stub"), email: `fc3ustub-${tag.toLowerCase()}@example.test`, fullName: `FC3 UStuB ${tag}`, passwordHash: "unused", salt: "unused", role: "STUDENT_VIEWER", studentId: stuB.id, isActive: true },
  });

  const tokHod = (await createSession(uHod.id)).token;
  const tokStuA = (await createSession(uStuA.id)).token;

  console.log("\n--- FC-3A: Finance Integrity ---");

  const tempYear = await prisma.academicYear.create({
    data: { id: id("ay-fin"), code: `FC3F-${tag}`, name: `FC3 Fin AY ${tag}`, startDate: new Date("2028-06-01T00:00:00Z"), endDate: new Date("2029-05-31T00:00:00Z"), isCurrent: false, status: "ACTIVE" },
  });
  const enrAF = await prisma.enrolment.create({
    data: { id: id("enr-af"), studentId: stuA.id, academicYearId: tempYear.id, programmeId: progA.id, semesterId: semA.id, divisionId: divA.id, status: "ENROLLED" },
  });
  const enrBF = await prisma.enrolment.create({
    data: { id: id("enr-bf"), studentId: stuB.id, academicYearId: tempYear.id, programmeId: progB.id, semesterId: semB.id, divisionId: divB.id, status: "ENROLLED" },
  });

  const structA = await FeeRepository.createFeeStructure({
    academicYearId: tempYear.id, programmeId: progA.id, semesterNumber: semA.semesterNumber, name: `FC3 Struct A ${tag}`,
    feeHeads: [{ headName: "Tuition", amount: 1000 }],
  });
  const structB = await FeeRepository.createFeeStructure({
    academicYearId: tempYear.id, programmeId: progB.id, semesterNumber: semB.semesterNumber, name: `FC3 Struct B ${tag}`,
    feeHeads: [{ headName: "Tuition", amount: 1500 }],
  });
  assert.equal(structA.success && structB.success, true);

  const invA = await FeeRepository.generateStudentInvoice({ studentId: stuA.id, enrolmentId: enrAF.id, feeStructureId: structA.data!.id, dueDate: new Date("2028-07-01T00:00:00Z"), generatedById: uAdm.id });
  const invB = await FeeRepository.generateStudentInvoice({ studentId: stuB.id, enrolmentId: enrBF.id, feeStructureId: structB.data!.id, dueDate: new Date("2028-07-01T00:00:00Z"), generatedById: uAdm.id });
  assert.equal(invA.success && invB.success, true);
  void enrA;
  void enrB;

  let receiptAId = "";
  let receiptBId = "";

  await check("1. Overpayment, zero, negative, and NaN payments rejected", async () => {
    for (const bad of [0, -100, Number.NaN, 1000.01]) {
      const r = await FeeRepository.recordFeePayment({
        invoiceId: invA.data!.id, amountPaid: bad, paymentMethod: "UPI", transactionReference: `FC3BAD-${tag}-${String(bad)}`, collectedById: uAdm.id,
      });
      assert.equal(r.success, false, `Expected failure for amount ${bad}`);
    }
  });

  await check("2. Concurrent payments prevent overpayment and preserve exact balance", async () => {
    const [p1, p2] = await Promise.all([
      FeeRepository.recordFeePayment({ invoiceId: invA.data!.id, amountPaid: 700, paymentMethod: "UPI", transactionReference: `FC3CON1-${tag}`, collectedById: uAdm.id }),
      FeeRepository.recordFeePayment({ invoiceId: invA.data!.id, amountPaid: 700, paymentMethod: "UPI", transactionReference: `FC3CON2-${tag}`, collectedById: uAdm.id }),
    ]);
    const ok = [p1, p2].filter((r) => r.success);
    const bad = [p1, p2].filter((r) => !r.success);
    assert.equal(ok.length, 1, "Only one 700 payment may succeed on a 1000 invoice");
    assert.equal(bad.length, 1, "Second concurrent 700 payment must be rejected");
    receiptAId = ok[0].data!.receipt.id;
    assert.equal(ok[0].data!.newOutstanding, 300);

    // Record a payment on B for ownership isolation test
    const payB = await FeeRepository.recordFeePayment({ invoiceId: invB.data!.id, amountPaid: 500, paymentMethod: "NEFT_RTGS", transactionReference: `FC3B-${tag}`, collectedById: uAdm.id });
    assert.equal(payB.success, true);
    receiptBId = payB.data!.receipt.id;
  });

  await check("3. Cancelled invoice rejects new payment and repeat cancel", async () => {
    const invToCancel = await prisma.studentFeeInvoice.create({
      data: { id: id("inv-c2"), invoiceNumber: `FC3-C2-${tag}`, studentId: stuA.id, enrolmentId: enrAF.id, feeStructureId: structB.data!.id, totalDemand: 500, status: "PENDING", dueDate: new Date("2028-07-01T00:00:00Z"), generatedById: uAdm.id },
    });
    const c1 = await FeeRepository.cancelStudentInvoice(invToCancel.id, "Duplicate synthetic invoice", { id: uAdm.id, role: "SYSTEM_ADMIN" });
    assert.equal(c1.success, true, c1.error);
    const c2 = await FeeRepository.cancelStudentInvoice(invToCancel.id, "Second cancel attempt", { id: uAdm.id, role: "SYSTEM_ADMIN" });
    assert.equal(c2.success, false);
    const pCanc = await FeeRepository.recordFeePayment({ invoiceId: invToCancel.id, amountPaid: 100, paymentMethod: "CASH", transactionReference: `FC3CANC-${tag}`, collectedById: uAdm.id });
    assert.equal(pCanc.success, false);
    assert.equal(pCanc.code, "INVOICE_CANCELLED");
  });

  await check("4. Receipt & FinanceOverview scoping: HOD sees only scoped counts; student denied peer receipt", async () => {
    setTestSessionToken(tokStuA);
    const ownRec = await getPrintableReceiptAction(receiptAId);
    assert.equal(ownRec.success, true, ownRec.error);
    const peerRec = await getPrintableReceiptAction(receiptBId);
    assert.equal(peerRec.success, false);
    assert.equal(peerRec.code, "FORBIDDEN");
    void uStuB;

    setTestSessionToken(tokHod);
    const hodOverview = await getFinanceOverviewAction();
    assert.equal(hodOverview.success, true, hodOverview.error);
    const adminOverview = await FeeRepository.getFinanceOverview();
    assert.equal(adminOverview.success, true);
    assert.ok(hodOverview.data!.totalStructures < adminOverview.data!.totalStructures, "HOD totalStructures must exclude BSC-HS");
    assert.ok(hodOverview.data!.totalReceipts < adminOverview.data!.totalReceipts, "HOD totalReceipts must exclude BSC-HS receipt");

    const hodDef = await getDefaulterListAction({ programmeId: progB.id });
    assert.equal(hodDef.success, true);
    assert.equal(hodDef.data!.length, 0, "HOD must not receive BSC-HS defaulters");
  });

  await check("5. FinanceOverview totals reconcile exactly in integer paise", async () => {
    const ov = await FeeRepository.getFinanceOverview();
    assert.equal(ov.success, true);
    assert.equal(toPaise(ov.data!.totalDemand) - toPaise(ov.data!.totalCollected), toPaise(ov.data!.totalOutstanding));
  });

  console.log("\n--- FC-3B: Calendar, Facilities & Placements Integrity ---");

  await check("6. Calendar blocks cancelling ARCHIVED events and invalid eventType updates", async () => {
    const created = await CalendarService.createEvent(
      { id: uAdm.id, role: "SYSTEM_ADMIN" },
      {
        title: `FC3 Archived Test ${tag}`,
        eventType: "ACADEMIC_TERM",
        targetAudience: "CAMPUS_WIDE",
        startDate: new Date("2027-01-10T09:00:00Z"),
        endDate: new Date("2027-01-10T11:00:00Z"),
        status: "ARCHIVED",
      }
    );
    assert.equal(created.success, true, created.error);

    const cancelArch = await CalendarService.cancelEvent({ id: uAdm.id, role: "SYSTEM_ADMIN" }, created.data!.id, "Try cancelling archived event");
    assert.equal(cancelArch.success, false);
    assert.equal(cancelArch.code, "EVENT_ARCHIVED");

    const live = await CalendarService.createEvent(
      { id: uAdm.id, role: "SYSTEM_ADMIN" },
      { title: `FC3 Live Test ${tag}`, eventType: "ACADEMIC_TERM", targetAudience: "CAMPUS_WIDE", startDate: new Date("2027-02-10T09:00:00Z"), endDate: new Date("2027-02-10T11:00:00Z") }
    );
    assert.equal(live.success, true);
    const badType = await CalendarService.updateEvent(
      { id: uAdm.id, role: "SYSTEM_ADMIN" }, live.data!.id, { eventType: "FAKE_TYPE" as never }
    );
    assert.equal(badType.success, false);
    assert.equal(badType.code, "INVALID_EVENT_TYPE");

    const stuMut = await CalendarService.cancelEvent({ id: uStuA.id, role: "STUDENT_VIEWER", studentId: stuA.id }, live.data!.id, "Unauthorized attempt");
    assert.equal(stuMut.success, false);
    assert.equal(stuMut.code, "FORBIDDEN");
  });

  await check("7. Facilities blocks maintenance on RETIRED/missing resources and reopening RESOLVED records", async () => {
    const missing = await FacilitiesRepository.createMaintenanceRecord({ resourceId: "nonexistent-res", reportedByUserId: uAdm.id, title: "Fix" });
    assert.equal(missing.success, false);
    assert.equal(missing.code, "NOT_FOUND");

    const res = await FacilitiesRepository.createResource({ code: `FC3R-${tag}`, name: `FC3 Room ${tag}`, category: "CLASSROOM" });
    assert.equal(res.success, true, res.error);
    const m = await FacilitiesRepository.createMaintenanceRecord({ resourceId: res.data!.id, reportedByUserId: uAdm.id, title: "AC repair" });
    assert.equal(m.success, true, m.error);
    const resolved = await FacilitiesRepository.updateMaintenanceStatus({ maintenanceId: m.data!.id, status: "RESOLVED" });
    assert.equal(resolved.success, true);
    const reopen = await FacilitiesRepository.updateMaintenanceStatus({ maintenanceId: m.data!.id, status: "OPEN" });
    assert.equal(reopen.success, false);
    assert.equal(reopen.code, "INVALID_STATE");

    await FacilitiesRepository.updateResourceStatus({ resourceId: res.data!.id, status: "RETIRED" });
    const retiredMaint = await FacilitiesRepository.createMaintenanceRecord({ resourceId: res.data!.id, reportedByUserId: uAdm.id, title: "Should fail" });
    assert.equal(retiredMaint.success, false);
    assert.equal(retiredMaint.code, "INVALID_STATE");
  });

  await check("8. Placements blocks DRAFT drive applications, duplicates, terminal transitions, and HOD cross-scope", async () => {
    const emp = await PlacementsRepository.createEmployer({ name: `FC3 Employer ${tag}` });
    assert.equal(emp.success, true, emp.error);

    const draftDrive = await PlacementsRepository.createDrive({ employerId: emp.data!.id, academicYearCode: activeYear.code, title: `FC3 Draft Drive ${tag}`, roleTitle: "Trainee", status: "DRAFT" });
    assert.equal(draftDrive.success, true, draftDrive.error);
    const appDraft = await PlacementsRepository.createApplication({ driveId: draftDrive.data!.id, studentId: stuA.id });
    assert.equal(appDraft.success, false);
    assert.equal(appDraft.code, "INVALID_STATE");

    await PlacementsRepository.updateDriveStatus({ driveId: draftDrive.data!.id, status: "OPEN" });
    const app1 = await PlacementsRepository.createApplication({ driveId: draftDrive.data!.id, studentId: stuA.id });
    assert.equal(app1.success, true, app1.error);
    const dup = await PlacementsRepository.createApplication({ driveId: draftDrive.data!.id, studentId: stuA.id });
    assert.equal(dup.success, false);
    assert.equal(dup.code, "DUPLICATE");

    // HOD cannot apply out-of-scope BSC-HS student
    setTestSessionToken(tokHod);
    const hodCross = await createPlacementApplicationAction({ driveId: draftDrive.data!.id, studentId: stuB.id });
    assert.equal(hodCross.success, false);
    assert.equal(hodCross.code, "FORBIDDEN");

    // Terminal application status lock
    await PlacementsRepository.updateApplicationStatus({ applicationId: app1.data!.id, status: "REJECTED" });
    const reviveApp = await PlacementsRepository.updateApplicationStatus({ applicationId: app1.data!.id, status: "SELECTED" });
    assert.equal(reviveApp.success, false);
    assert.equal(reviveApp.code, "INVALID_STATE");

    // Terminal drive status lock
    await PlacementsRepository.updateDriveStatus({ driveId: draftDrive.data!.id, status: "CANCELLED" });
    const reviveDrive = await PlacementsRepository.updateDriveStatus({ driveId: draftDrive.data!.id, status: "OPEN" });
    assert.equal(reviveDrive.success, false);
    assert.equal(reviveDrive.code, "INVALID_STATE");
  });

  console.log(`\n=== FC-3 RESULT: ${passed} PASSED, ${failed} FAILED ===`);
  await prisma.$disconnect();
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error("FC-3 Fatal Error:", err);
  process.exit(1);
});
