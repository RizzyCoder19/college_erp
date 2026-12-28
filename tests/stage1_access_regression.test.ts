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

    await check("notice-student-admin-endpoints-denied", "student", async () => {
      const r = await notices.listAdministrativeNoticesAction();
      assert.equal(r.success, false);
    });
    await check("search-student-no-peer-no-employeeId", "student", async () => {
      const r = await search.unifiedGlobalSearchAction("Synthetic");
      assert.ok(r.success && r.data);
      assert.equal(r.data.students.some((s) => s.id === "stu4"), false);
      for (const f of r.data.faculty) {
        assert.equal("employeeId" in f, false);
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
