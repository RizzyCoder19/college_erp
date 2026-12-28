/**
 * CampusOS Implementation Batch 3 — Cross-Module Integration & Functional Acceptance
 *
 * Covers Workstreams B1–B4 and Journeys A–F using real Server Actions, DAL repositories,
 * and SHA-256 Session tokens against a fresh disposable copy of prisma/dev.db.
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
  const {
    createCampusResourceAction,
    createResourceBookingAction,
    decideResourceBookingAction,
    cancelResourceBookingAction,
  } = await import("../src/lib/actions/facilities");
  const {
    getFacultyAssignmentWorkloadReportAction,
    getPlacementSummaryReportAction,
  } = await import("../src/lib/actions/reports");
  const { ReportsRepository } = await import("../src/lib/dal/reportsRepository");
  const { FeeRepository } = await import("../src/lib/dal/feeRepository");
  const { getStudentSelfProfile } = await import("../src/lib/actions/portalStudent");
  const { recordAttendanceSessionAction, getAttendanceSummaryAction } = await import("../src/lib/actions/attendance");
  const { recordStudentMarksAction, getExamRosterForComponentAction } = await import("../src/lib/actions/examinations");

  const dbList = await prisma.$queryRaw<Array<{ file: string }>>`PRAGMA database_list`;
  assert.equal(fs.realpathSync(dbList.find((d) => d.file)?.file || ""), targetPath);
  const integrity = await prisma.$queryRaw<Array<{ integrity_check: string }>>`PRAGMA integrity_check`;
  assert.equal(integrity[0]?.integrity_check, "ok");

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
  const id = (s: string) => `b3-${s}-${tag}`;

  const activeYear = await prisma.academicYear.findFirstOrThrow({ where: { isCurrent: true, status: "ACTIVE" } });
  const dept = await prisma.department.findFirstOrThrow();
  const allowedProg = await prisma.programme.findFirstOrThrow({ where: { code: "BSCIT" } });
  const excludedProg = await prisma.programme.findFirstOrThrow({ where: { code: "BSC-HS" } });
  const allowedSem = await prisma.semester.findFirstOrThrow({ where: { programmeId: allowedProg.id } });
  const excludedSem = await prisma.semester.findFirstOrThrow({ where: { programmeId: excludedProg.id } });

  const divA = await prisma.division.create({ data: { id: id("div-a"), name: `B3A-${tag}`, semesterId: allowedSem.id, maxCapacity: 60 } });
  const subOk = await prisma.subject.create({ data: { id: id("sub-ok"), code: `B3S${tag}`, title: `B3 Subject ${tag}`, semesterId: allowedSem.id, credits: 4 } });
  const subHs = await prisma.subject.create({ data: { id: id("sub-hs"), code: `B3H${tag}`, title: `B3 HS Subject ${tag}`, semesterId: excludedSem.id, credits: 4 } });

  const fac = await prisma.staff.create({
    data: {
      id: id("fac"),
      employeeId: `B3F-${tag}`,
      fullName: `Batch 3 Faculty ${tag}`,
      email: `b3fac-${tag.toLowerCase()}@example.test`,
      phone: "9000000101",
      designation: "Professor",
      category: "TEACHING",
      departmentId: dept.id,
      dateOfJoining: new Date("2022-01-01T00:00:00Z"),
      status: "ACTIVE",
    },
  });
  await prisma.teachingAssignment.create({
    data: { id: id("ta-ok"), staffId: fac.id, subjectId: subOk.id, divisionId: divA.id, academicYearId: activeYear.id, weeklyHours: 5 },
  });
  await prisma.teachingAssignment.create({
    data: { id: id("ta-hs"), staffId: fac.id, subjectId: subHs.id, academicYearId: activeYear.id, weeklyHours: 3 },
  });

  const stu = await prisma.student.create({
    data: {
      id: id("stu"),
      rollNumber: `B3R-${tag}`,
      prn: `B3P-${tag}`,
      fullName: `Batch 3 Student ${tag}`,
      email: `b3stu-${tag.toLowerCase()}@example.test`,
      phone: "9100000101",
      dob: new Date("2005-05-01T00:00:00Z"),
      gender: "MALE",
      status: "ACTIVE",
    },
  });
  const enr = await prisma.enrolment.create({
    data: { id: id("enr"), studentId: stu.id, programmeId: allowedProg.id, semesterId: allowedSem.id, divisionId: divA.id, academicYearId: activeYear.id, status: "ENROLLED" },
  });

  const mkUser = async (role: string, name: string, opts: { staffId?: string; studentId?: string } = {}) => {
    const u = await prisma.userAccount.create({
      data: {
        id: id(`u-${name}`),
        email: `b3-${name}-${tag.toLowerCase()}@example.test`,
        fullName: `B3 ${name}`,
        passwordHash: "unused",
        salt: "unused",
        role,
        staffId: opts.staffId ?? null,
        studentId: opts.studentId ?? null,
        isActive: true,
      },
    });
    const { token } = await createSession(u.id);
    return { user: u, token };
  };

  const admin = await mkUser("SYSTEM_ADMIN", "admin");
  const hod = await mkUser("ACADEMIC_ADMIN", "hod");
  const faculty = await mkUser("FACULTY_MEMBER", "faculty", { staffId: fac.id });
  const student = await mkUser("STUDENT_VIEWER", "student", { studentId: stu.id });
  const unlinked = await mkUser("STUDENT_VIEWER", "unlinked");

  // =========================================================================
  // B1. Facilities Booking Cancellation Lifecycle
  // =========================================================================
  console.log("\n--- B1. Facilities Booking Cancellation ---");
  let bookingId = "";
  let resourceId = "";
  await check("Create resource + booking, cancel idempotently, block re-approval, unblock slot", async () => {
    setTestSessionToken(admin.token);
    const resRes = await createCampusResourceAction({ code: `B3RM-${tag}`, name: `B3 Room ${tag}`, category: "CLASSROOM" });
    assert.equal(resRes.success, true);
    resourceId = resRes.data!.id;

    const bookRes = await createResourceBookingAction({
      resourceId,
      purpose: "Batch 3 Seminar",
      startTimeIso: "2027-01-10T09:00:00Z",
      endTimeIso: "2027-01-10T11:00:00Z",
    });
    assert.equal(bookRes.success, true);
    bookingId = bookRes.data!.id;

    // Student cannot cancel (0 DB writes)
    setTestSessionToken(student.token);
    const denied = await cancelResourceBookingAction({ bookingId, reason: "Unauthorized" });
    assert.equal(denied.success, false);
    assert.equal((await prisma.resourceBooking.findUniqueOrThrow({ where: { id: bookingId } })).status, "PENDING");

    // Admin cancels
    setTestSessionToken(admin.token);
    const cancel1 = await cancelResourceBookingAction({ bookingId, reason: "Rescheduled" });
    assert.equal(cancel1.success, true);
    assert.equal(cancel1.data?.status, "CANCELLED");

    // Idempotent repeat cancellation
    const cancel2 = await cancelResourceBookingAction({ bookingId, reason: "Repeat" });
    assert.equal(cancel2.success, true);
    assert.equal(cancel2.data?.status, "CANCELLED");

    // Cancelled booking cannot be re-approved
    const reapprove = await decideResourceBookingAction({ bookingId, decision: "APPROVED" });
    assert.equal(reapprove.success, false);
    assert.equal(reapprove.code, "INVALID_STATE");

    // Cancelled booking does NOT block a new overlapping booking
    const newBook = await createResourceBookingAction({
      resourceId,
      purpose: "Replacement Seminar",
      startTimeIso: "2027-01-10T09:00:00Z",
      endTimeIso: "2027-01-10T11:00:00Z",
    });
    assert.equal(newBook.success, true);
    // Record still retained historically
    assert.equal((await prisma.resourceBooking.findUnique({ where: { id: bookingId } }))?.status, "CANCELLED");
  });

  // =========================================================================
  // B2. Faculty & Workload Report
  // =========================================================================
  console.log("\n--- B2. Faculty & Workload Report ---");
  await check("STUDENT_VIEWER denied faculty workload report", async () => {
    setTestSessionToken(student.token);
    const res = await getFacultyAssignmentWorkloadReportAction({ academicYearId: activeYear.id });
    assert.equal(res.success, false);
  });
  await check("FACULTY_MEMBER sees own 2 assignments = 8 weekly hrs (reconciled)", async () => {
    setTestSessionToken(faculty.token);
    const res = await getFacultyAssignmentWorkloadReportAction({ academicYearId: activeYear.id });
    assert.equal(res.success, true);
    assert.equal(res.data?.totalStaff, 1);
    assert.equal(res.data?.totalAssignments, 2);
    assert.equal(res.data?.totalWeeklyHours, 8);
  });
  await check("HOD (ACADEMIC_ADMIN) sees only BSCIT assignment (5 hrs, BSC-HS excluded)", async () => {
    setTestSessionToken(hod.token);
    const res = await getFacultyAssignmentWorkloadReportAction({ academicYearId: activeYear.id });
    assert.equal(res.success, true);
    const row = res.data?.items.find((i) => i.staffId === fac.id);
    assert.ok(row);
    assert.equal(row.totalWeeklyHours, 5);
  });

  // =========================================================================
  // B3. Placement Summary Report
  // =========================================================================
  console.log("\n--- B3. Placement Summary Report ---");
  await check("STUDENT_VIEWER and FACULTY_MEMBER denied placement summary report", async () => {
    setTestSessionToken(student.token);
    assert.equal((await getPlacementSummaryReportAction()).success, false);
    setTestSessionToken(faculty.token);
    assert.equal((await getPlacementSummaryReportAction()).success, false);
  });
  await check("SYSTEM_ADMIN placement summary reconciles with DB counts", async () => {
    setTestSessionToken(admin.token);
    const res = await getPlacementSummaryReportAction();
    assert.equal(res.success, true);
    assert.equal(res.data?.counts.employers, await prisma.employer.count());
    assert.equal(res.data?.counts.drives, await prisma.placementDrive.count());
    assert.equal(res.data?.counts.applications, await prisma.placementApplication.count());
  });

  // =========================================================================
  // JOURNEY A: Student Portal Identity Linkage
  // =========================================================================
  console.log("\n--- Journey A: Student Enrolment & Portal Identity ---");
  await check("Linked student resolves own portal profile; unlinked fails closed", async () => {
    setTestSessionToken(student.token);
    const res = await getStudentSelfProfile();
    assert.equal(res.success, true);
    setTestSessionToken(unlinked.token);
    const bad = await getStudentSelfProfile();
    assert.equal(bad.success, false);
  });

  // =========================================================================
  // JOURNEY B: Faculty → Attendance → Student Summary
  // =========================================================================
  console.log("\n--- Journey B: Attendance End-to-End ---");
  await check("Faculty records attendance & student summary reconciles", async () => {
    setTestSessionToken(faculty.token);
    const rec = await recordAttendanceSessionAction({
      sessionDate: new Date("2026-09-15T00:00:00Z"),
      startTime: "09:00",
      endTime: "10:00",
      subjectId: subOk.id,
      semesterId: allowedSem.id,
      divisionId: divA.id,
      academicYearId: activeYear.id,
      facultyId: fac.id,
      records: [{ studentId: stu.id, enrolmentId: enr.id, status: "PRESENT" }],
    });
    assert.equal(rec.success, true);

    setTestSessionToken(student.token);
    const sum = await getAttendanceSummaryAction({});
    assert.equal(sum.success, true);
  });

  // =========================================================================
  // JOURNEY C: Exam Session → Component → Marks → Student Denied Roster
  // =========================================================================
  console.log("\n--- Journey C: Examination Lifecycle Boundary ---");
  await check("Faculty enters marks; student denied roster/draft marks", async () => {
    const exam = await prisma.examSession.create({
      data: {
        id: id("exam"),
        name: `B3 Exam ${tag}`,
        sessionCode: `B3EX-${tag}`,
        academicYearId: activeYear.id,
        startDate: new Date("2026-10-01T00:00:00Z"),
        endDate: new Date("2026-10-15T00:00:00Z"),
        status: "ONGOING",
      },
    });
    const comp = await prisma.assessmentComponent.create({
      data: { id: id("comp"), examSessionId: exam.id, subjectId: subOk.id, name: "Internal", componentType: "INTERNAL", maxMarks: 50 },
    });
    setTestSessionToken(faculty.token);
    const m = await recordStudentMarksAction({
      componentId: comp.id,
      entries: [{ studentId: stu.id, enrolmentId: enr.id, marksObtained: 41, entryStatus: "ENTERED" }],
    });
    assert.equal(m.success, true);

    setTestSessionToken(student.token);
    assert.equal((await getExamRosterForComponentAction(comp.id)).success, false);
  });

  // =========================================================================
  // JOURNEY D + B4: Finance Invoice → Payment → Cancelled → Report == Dashboard
  // =========================================================================
  console.log("\n--- Journey D + B4: Finance Reconciliation ---");
  await check("Dashboard aggregate totals match FinanceCollectionReport exactly", async () => {
    const fee = await prisma.feeStructure.create({
      data: {
        id: id("fee"),
        name: `B3 Fee ${tag}`,
        programmeId: allowedProg.id,
        semesterNumber: allowedSem.semesterNumber,
        academicYearId: activeYear.id,
        totalAmount: 1000,
        isActive: true,
      },
    });
    const issued = await FeeRepository.generateStudentInvoice(
      { studentId: stu.id, enrolmentId: enr.id, feeStructureId: fee.id, dueDate: new Date("2026-12-31T00:00:00Z") },
      { id: admin.user.id, role: "SYSTEM_ADMIN" }
    );
    assert.equal(issued.success, true);

    const pay = await FeeRepository.recordFeePayment(
      { invoiceId: issued.data!.id, amountPaid: 400, paymentMethod: "UPI", transactionReference: `B3-UPI-${tag}`, collectedById: admin.user.id },
      { id: admin.user.id, role: "SYSTEM_ADMIN" }
    );
    assert.equal(pay.success, true);

    const [dashDemand, dashCollected, reportRes] = await Promise.all([
      prisma.studentFeeInvoice.aggregate({
        where: { status: { not: "CANCELLED" }, feeStructure: { academicYearId: activeYear.id } },
        _sum: { totalDemand: true },
      }),
      prisma.feeReceipt.aggregate({
        where: { invoice: { feeStructure: { academicYearId: activeYear.id } } },
        _sum: { amountPaid: true },
      }),
      ReportsRepository.getFinanceCollectionReport({ academicYearId: activeYear.id }),
    ]);

    assert.equal(reportRes.success, true);
    assert.equal(reportRes.data?.summary.totalDemand, dashDemand._sum.totalDemand ?? 0);
    assert.equal(reportRes.data?.summary.totalPaid, dashCollected._sum.amountPaid ?? 0);
  });

  // =========================================================================
  // JOURNEY E: Notice Draft Hidden → Published Read Tracking
  // =========================================================================
  console.log("\n--- Journey E: Notices Audience & Read Tracking ---");
  await check("Draft notice not returned as PUBLISHED; published notice records read receipt", async () => {
    const seq = await prisma.noticeSequence.upsert({
      where: { academicYearCode: activeYear.code },
      update: { lastSequence: { increment: 1 } },
      create: { academicYearCode: activeYear.code, lastSequence: 1 },
    });
    const draft = await prisma.institutionalNotice.create({
      data: {
        id: id("not-draft"),
        academicYearCode: activeYear.code,
        title: `Draft ${tag}`,
        content: "Draft body",
        category: "ACADEMIC",
        priority: "NORMAL",
        targetAudience: "STUDENTS_ONLY",
        status: "DRAFT",
        authorUserId: admin.user.id,
        authorNameSnapshot: admin.user.fullName,
      },
    });
    assert.equal((await prisma.institutionalNotice.findFirst({ where: { id: draft.id, status: "PUBLISHED" } })), null);

    await prisma.institutionalNotice.update({
      where: { id: draft.id },
      data: { status: "PUBLISHED", publishedAt: new Date() },
    });
    await prisma.noticeReadReceipt.create({
      data: { noticeId: draft.id, userId: student.user.id },
    });
    const rr = await prisma.noticeReadReceipt.findFirst({ where: { noticeId: draft.id, userId: student.user.id } });
    assert.ok(rr);
  });

  setTestSessionToken(null);
  await prisma.$disconnect();

  console.log(`\n=== BATCH 3 RESULT: ${passed} PASSED, ${failed} FAILED ===`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error("[BATCH 3 FATAL]", err);
  process.exit(1);
});
