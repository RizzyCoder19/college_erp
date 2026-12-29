import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const target = process.env.G182_TEST_DATABASE_PATH;
assert.ok(target && process.env.APP_ENV === "test");
const dbPath = fs.realpathSync(target);
assert.equal(path.dirname(path.dirname(dbPath)), fs.realpathSync(os.tmpdir()));
assert.match(path.basename(path.dirname(dbPath)), /^campusos-g63-[a-f0-9]{32}$/);
assert.equal(path.basename(dbPath), "g63_fixture.db");
assert.equal(process.env.DATABASE_URL?.replaceAll("\\", "/"), `file:${dbPath.replaceAll("\\", "/")}`);

async function main() {
  const { default: db } = await import("../src/lib/db");
  const { createSession } = await import("../src/lib/auth/session");
  const { setTestSessionToken } = await import("../src/lib/auth/guards");
  const exams = await import("../src/lib/actions/examinations");
  const documents = await import("../src/lib/actions/studentDocuments");
  const support = await import("../src/lib/actions/supportTickets");
  const leave = await import("../src/lib/actions/leave");
  const notices = await import("../src/lib/actions/notices");
  const search = await import("../src/lib/actions/search");
  const auth = await import("../src/lib/actions/auth");

  const sessions: Record<string, string> = {};
  for (const id of ["admin", "hod", "faculty", "student", "peer"]) {
    sessions[id] = (await createSession(id)).token;
  }

  // Seed an out-of-scope exam session (p5 / s5-1 / sub5-1) if not present
  const existingSub5 = await db.subject.findFirst({ where: { semester: { programmeId: "p5" } } });
  if (existingSub5) {
    await db.examSession.upsert({
      where: { id: "es-out-of-scope" },
      update: {},
      create: {
        id: "es-out-of-scope",
        academicYearId: "ay0",
        name: "Excluded Programme Exam",
        sessionCode: "ES-P5-2026",
        startDate: new Date("2026-11-01"),
        endDate: new Date("2026-11-10"),
        status: "ACTIVE",
      },
    });
    await db.assessmentComponent.upsert({
      where: { id: "ac-out-of-scope" },
      update: {},
      create: {
        id: "ac-out-of-scope",
        examSessionId: "es-out-of-scope",
        subjectId: existingSub5.id,
        name: "Excluded Paper",
        componentType: "THEORY",
        maxMarks: 100,
      },
    });
  }

  const failures: string[] = [];
  async function check(name: string, role: string | null, fn: () => Promise<void>) {
    setTestSessionToken(role ? sessions[role] : null);
    try {
      await fn();
      console.log(`PASS: ${name}`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      failures.push(`${name}: ${msg}`);
      console.log(`FAIL: ${name} -> ${msg}`);
    }
  }

  try {
    // 1. dev-login & verify-actions removed
    await check("dev-login-removed", null, async () => {
      assert.equal(fs.existsSync(path.resolve(process.cwd(), "src/app/api/dev-login/route.ts")), false);
      assert.equal(fs.existsSync(path.resolve(process.cwd(), "src/app/api/verify-actions/route.ts")), false);
    });

    // 2. getDocumentStorageStatusAction requires login and authorized role
    await check("storage-status-anonymous-denied", null, async () => {
      const r = await documents.getDocumentStorageStatusAction();
      assert.equal(r.success, false);
    });
    await check("storage-status-faculty-denied", "faculty", async () => {
      const r = await documents.getDocumentStorageStatusAction();
      assert.equal(r.success, false);
    });
    await check("storage-status-admin-allowed", "admin", async () => {
      const r = await documents.getDocumentStorageStatusAction();
      assert.equal(r.success, true);
    });
    await check("storage-status-student-allowed", "student", async () => {
      const r = await documents.getDocumentStorageStatusAction();
      assert.equal(r.success, true);
    });

    // 3. getExamSessionsAction scoped for HOD and Faculty, denied for Student
    await check("exam-sessions-student-denied", "student", async () => {
      const r = await exams.getExamSessionsAction();
      assert.equal(r.success, false);
    });
    await check("exam-sessions-hod-scoped", "hod", async () => {
      const r = await exams.getExamSessionsAction();
      assert.ok(r.success && r.data);
      assert.equal(r.data.some((s) => s.id === "es-out-of-scope"), false, "HOD should not see p5 session");
    });
    await check("exam-sessions-faculty-scoped", "faculty", async () => {
      const r = await exams.getExamSessionsAction();
      assert.ok(r.success && r.data);
      assert.equal(r.data.some((s) => s.id === "es-out-of-scope"), false, "Faculty should not see unassigned session");
    });
    await check("exam-sessions-admin-sees-all", "admin", async () => {
      const r = await exams.getExamSessionsAction();
      assert.ok(r.success && r.data);
      assert.equal(r.data.some((s) => s.id === "es-out-of-scope"), true);
    });

    // 4. Support, Leave, Notice, Search cross-user isolation
    setTestSessionToken(sessions["student"]);
    const tkt = await support.createSupportTicketAction({
      subject: "Student private ticket",
      category: "ACADEMIC",
      message: "Private student issue",
      programmeId: "p5",
    });
    assert.ok(tkt.success);

    const tktGeneral = await support.createSupportTicketAction({
      subject: "General ticket without programme",
      category: "PORTAL_ACCESS",
      message: "Need portal help",
    });
    assert.ok(tktGeneral.success);

    await check("support-admin-sees-null-programme", "admin", async () => {
      const r = await support.listSupportTicketsAction();
      assert.ok(r.success && r.data);
      assert.equal(r.data.some((t) => t.id === tktGeneral.data.id), true);
    });
    await check("support-hod-no-null-programme-leak", "hod", async () => {
      const r = await support.listSupportTicketsAction();
      assert.ok(r.success && r.data);
      assert.equal(r.data.some((t) => t.id === tktGeneral.data.id), false);
    });
    await check("support-peer-denied-detail", "peer", async () => {
      const r = await support.getSupportTicketDetailAction(tkt.data.id);
      assert.equal(r.success, false);
    });
    await check("support-faculty-denied-list", "faculty", async () => {
      const r = await support.listSupportTicketsAction();
      assert.ok(r.success && r.data);
      assert.equal(r.data.some((t) => t.id === tkt.data.id), false);
    });
    await check("support-hod-excluded-programme-denied", "hod", async () => {
      const r = await support.getSupportTicketDetailAction(tkt.data.id);
      assert.equal(r.success, false);
    });

    setTestSessionToken(sessions["student"]);
    const lve = await leave.submitLeaveRequestAction({
      applicantType: "STUDENT",
      leaveCategory: "MEDICAL",
      startDateIso: "2027-03-01",
      endDateIso: "2027-03-02",
      reason: "Medical appointment",
    });
    assert.ok(lve.success);

    await check("leave-peer-denied", "peer", async () => {
      const r = await leave.listLeaveRequestsAction();
      assert.ok(r.success && r.data);
      assert.equal(r.data.some((l) => l.id === lve.data.id), false);
    });
    await check("leave-faculty-cannot-see-other-student", "faculty", async () => {
      const r = await leave.listLeaveRequestsAction();
      assert.ok(r.success && r.data);
      assert.equal(r.data.some((l) => l.id === lve.data.id), false, "Faculty must not see another user's leave");
    });
    await check("leave-faculty-cannot-approve-student", "faculty", async () => {
      const r = await leave.reviewOrCancelLeaveAction({ leaveRequestId: lve.data.id, decision: "APPROVED" });
      assert.equal(r.success, false);
    });

    // 4b. Leave workflow & scoping (HOD faculty approval, shared-department isolation, no self-approval, admin approves HOD)
    await check("leave-hod-approves-in-scope-faculty", "faculty", async () => {
      const sub = await leave.submitLeaveRequestAction({
        applicantType: "FACULTY",
        leaveCategory: "PERSONAL",
        startDateIso: "2027-04-01",
        endDateIso: "2027-04-02",
        reason: "Stage 1 in-scope faculty leave",
      });
      assert.ok(sub.success && sub.data);
      setTestSessionToken(sessions["hod"]);
      const listed = await leave.listLeaveRequestsAction({ applicantType: "FACULTY" });
      assert.ok(listed.success && listed.data);
      assert.equal(listed.data.some((l) => l.id === sub.data.id), true, "HOD must see in-scope faculty leave");
      const approved = await leave.reviewOrCancelLeaveAction({ leaveRequestId: sub.data.id, decision: "APPROVED" });
      assert.equal(approved.success, true, "HOD must be able to approve in-scope faculty leave");
    });

    await check("leave-hod-blocked-out-of-scope-shared-dept-faculty", "hod", async () => {
      const ay = await db.academicYear.findFirstOrThrow({ where: { isCurrent: true } });
      await db.staff.upsert({
        where: { id: "staff-p5" },
        update: {},
        create: {
          id: "staff-p5",
          employeeId: "TEST-F-P5",
          fullName: "Out of Scope Shared Dept Faculty",
          email: "faculty.p5@example.test",
          phone: "0000000005",
          designation: "Faculty",
          category: "TEACHING",
          departmentId: "dep",
          dateOfJoining: new Date("2025-01-01"),
        },
      });
      await db.teachingAssignment.upsert({
        where: { id: "ta-p5-only" },
        update: {},
        create: {
          id: "ta-p5-only",
          academicYearId: ay.id,
          staffId: "staff-p5",
          subjectId: "sub5-1",
          divisionId: "d5-1",
          weeklyHours: 4,
        },
      });
      await db.userAccount.upsert({
        where: { id: "faculty-p5" },
        update: {},
        create: {
          id: "faculty-p5",
          email: "faculty.p5@example.test",
          passwordHash: "00".repeat(64),
          salt: "synthetic-fac-p5",
          fullName: "Out of Scope Shared Dept Faculty",
          role: "FACULTY_MEMBER",
          staffId: "staff-p5",
        },
      });
      const facP5Session = (await createSession("faculty-p5")).token;
      setTestSessionToken(facP5Session);
      const subP5 = await leave.submitLeaveRequestAction({
        applicantType: "FACULTY",
        leaveCategory: "MEDICAL",
        startDateIso: "2027-04-05",
        endDateIso: "2027-04-06",
        reason: "Out-of-scope shared dept faculty leave",
      });
      assert.ok(subP5.success && subP5.data);

      setTestSessionToken(sessions["hod"]);
      const hodList = await leave.listLeaveRequestsAction();
      assert.ok(hodList.success && hodList.data);
      assert.equal(hodList.data.some((l) => l.id === subP5.data.id), false, "HOD must not see shared-dept out-of-scope faculty leave");
      const hodAct = await leave.reviewOrCancelLeaveAction({ leaveRequestId: subP5.data.id, decision: "APPROVED" });
      assert.equal(hodAct.success, false, "HOD must not approve shared-dept out-of-scope faculty leave");
    });

    await check("leave-nobody-approves-own-leave-and-admin-approves-hod", "admin", async () => {
      const admSub = await leave.submitLeaveRequestAction({
        applicantType: "FACULTY",
        leaveCategory: "PERSONAL",
        startDateIso: "2027-05-01",
        endDateIso: "2027-05-02",
        reason: "Admin self-approval block test",
      });
      assert.ok(admSub.success && admSub.data);
      assert.equal((await leave.reviewOrCancelLeaveAction({ leaveRequestId: admSub.data.id, decision: "APPROVED" })).success, false, "SYSTEM_ADMIN must not self-approve");
      assert.equal((await leave.reviewOrCancelLeaveAction({ leaveRequestId: admSub.data.id, decision: "REJECTED" })).success, false, "SYSTEM_ADMIN must not self-reject");

      setTestSessionToken(sessions["faculty"]);
      const facSub = await leave.submitLeaveRequestAction({
        applicantType: "FACULTY",
        leaveCategory: "PERSONAL",
        startDateIso: "2027-05-10",
        endDateIso: "2027-05-11",
        reason: "Faculty self-approval block test",
      });
      assert.ok(facSub.success && facSub.data);
      assert.equal((await leave.reviewOrCancelLeaveAction({ leaveRequestId: facSub.data.id, decision: "APPROVED" })).success, false, "FACULTY_MEMBER must not self-approve");

      setTestSessionToken(sessions["student"]);
      assert.equal((await leave.reviewOrCancelLeaveAction({ leaveRequestId: lve.data.id, decision: "APPROVED" })).success, false, "STUDENT_VIEWER must not self-approve");

      setTestSessionToken(sessions["hod"]);
      const hodSub = await leave.submitLeaveRequestAction({
        applicantType: "FACULTY",
        leaveCategory: "ACADEMIC_DUTY",
        startDateIso: "2027-05-15",
        endDateIso: "2027-05-16",
        reason: "HOD leave for admin approval test",
      });
      assert.ok(hodSub.success && hodSub.data);
      assert.equal((await leave.reviewOrCancelLeaveAction({ leaveRequestId: hodSub.data.id, decision: "APPROVED" })).success, false, "ACADEMIC_ADMIN must not self-approve");

      setTestSessionToken(sessions["admin"]);
      const admList = await leave.listLeaveRequestsAction({ applicantType: "FACULTY" });
      assert.ok(admList.success && admList.data);
      assert.equal(admList.data.some((l) => l.id === hodSub.data.id), true, "Admin must see HOD leave");
      const admApprove = await leave.reviewOrCancelLeaveAction({ leaveRequestId: hodSub.data.id, decision: "APPROVED" });
      assert.equal(admApprove.success, true, "Admin must be able to approve HOD leave");
    });

    // Seed an out-of-scope notice targeted only to programme p5
    const ay0 = await db.academicYear.findFirstOrThrow();
    await db.institutionalNotice.upsert({
      where: { id: "notice-p5-only" },
      update: {},
      create: {
        id: "notice-p5-only",
        noticeNumber: "NTC-2026-P501",
        academicYearCode: ay0.code,
        title: "Confidential P5 Notice",
        content: "Private notice for BSC-HS only",
        category: "ACADEMIC",
        priority: "NORMAL",
        targetAudience: "PROGRAMME",
        programmeId: "p5",
        status: "PUBLISHED",
        publishedAt: new Date(),
        authorUserId: "admin",
        authorNameSnapshot: "Admin User",
      },
    });

    await check("notice-student-admin-endpoints-denied", "student", async () => {
      const r = await notices.listAdministrativeNoticesAction();
      assert.equal(r.success, false);
    });
    await check("notice-student-other-programme-denied", "student", async () => {
      const listRes = await notices.getRecipientNoticesAction();
      assert.ok(listRes.success && listRes.data);
      assert.equal(listRes.data.some((n) => n.id === "notice-p5-only"), false);
      const detRes = await notices.getRecipientNoticeDetailAction("notice-p5-only");
      assert.equal(detRes.success, false);
    });
    await check("search-student-peer-query-returns-no-peer", "student", async () => {
      const peerMatch = await search.unifiedGlobalSearchAction("TEST-R4");
      assert.ok(peerMatch.success && peerMatch.data);
      assert.equal(peerMatch.data.students.length, 0, "Peer rollNumber TEST-R4 must not match");

      const r = await search.unifiedGlobalSearchAction("Synthetic");
      assert.ok(r.success && r.data);
      assert.equal(r.data.students.some((s) => s.id === "stu4"), false);
      for (const f of r.data.faculty) {
        assert.equal("employeeId" in f, false);
      }
    });
    await check("exam-components-faculty-scoped-in-shared-session", "faculty", async () => {
      // Seed an unassigned subject component into the faculty's active exam session
      const firstSess = await db.examSession.findFirstOrThrow({ where: { id: { not: "es-out-of-scope" } } });
      const sub4 = await db.subject.findFirst({ where: { semester: { programmeId: "p4" } } });
      if (sub4) {
        await db.assessmentComponent.upsert({
          where: { id: "ac-p4-in-shared" },
          update: {},
          create: {
            id: "ac-p4-in-shared",
            examSessionId: firstSess.id,
            subjectId: sub4.id,
            name: "Unassigned P4 Paper",
            componentType: "THEORY",
            maxMarks: 100,
          },
        });
        const comps = await exams.getComponentsForSessionAction(firstSess.id);
        assert.ok(comps.success && comps.data);
        assert.equal(comps.data.some((c) => c.id === "ac-p4-in-shared"), false);
      }
    });

    // 5. Login rate limit enforcement (5 failures -> 6th blocked)
    await check("login-rate-limit-works", null, async () => {
      const testEmail = "ratelimit.stage1@example.test";
      for (let i = 0; i < 5; i++) {
        await auth.loginAction({ email: testEmail, password: "WrongPassword1!" });
      }
      const blocked = await auth.loginAction({ email: testEmail, password: "WrongPassword1!" });
      assert.equal(blocked.success, false);
      assert.equal(blocked.code, "RATE_LIMITED");
    });
  } finally {
    setTestSessionToken(null);
    await db.$disconnect();
  }

  if (failures.length > 0) {
    console.error(`\nSTAGE 1 TEST FAILURES (${failures.length}):\n- ${failures.join("\n- ")}`);
    process.exitCode = 1;
  } else {
    console.log("\nALL STAGE 1 ACCESS REGRESSION CHECKS PASSED");
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
