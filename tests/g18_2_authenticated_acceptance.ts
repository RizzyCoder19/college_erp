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
  const list = await db.$queryRaw<Array<{ file: string }>>`PRAGMA database_list`;
  assert.equal(fs.realpathSync(list.find(x => x.file)?.file ?? ""), dbPath);
  const { createSession } = await import("../src/lib/auth/session");
  const { setTestSessionToken } = await import("../src/lib/auth/guards");
  const students = await import("../src/lib/actions/students");
  const faculty = await import("../src/lib/actions/faculty");
  const academics = await import("../src/lib/actions/academics");
  const admissions = await import("../src/lib/actions/admissions");
  const fees = await import("../src/lib/actions/fees");
  const attendance = await import("../src/lib/actions/attendance");
  const timetable = await import("../src/lib/actions/timetable");
  const exams = await import("../src/lib/actions/examinations");
  const portalStudent = await import("../src/lib/actions/portalStudent");
  const portalFaculty = await import("../src/lib/actions/portalFaculty");
  const documents = await import("../src/lib/actions/studentDocuments");
  const notices = await import("../src/lib/actions/notices");
  const leave = await import("../src/lib/actions/leave");
  const support = await import("../src/lib/actions/supportTickets");
  const reports = await import("../src/lib/actions/reports");
  const results: Array<{ id: string; role: string; pass: boolean; detail?: string }> = [];
  const sessions: Record<string, string> = {};
  for (const id of ["admin", "hod", "faculty", "student", "peer"]) sessions[id] = (await createSession(id)).token;
  async function check(id: string, role: string, fn: () => Promise<void>) {
    setTestSessionToken(sessions[role] ?? null);
    try { await fn(); results.push({ id, role, pass: true }); }
    catch (e) { results.push({ id, role, pass: false, detail: e instanceof Error ? e.message : String(e) }); }
  }
  const counts = async () => ({ students: await db.student.count(), enrolments: await db.enrolment.count(),
    applications: await db.admissionApplication.count(), invoices: await db.studentFeeInvoice.count(),
    receipts: await db.feeReceipt.count(), entries: await db.studentAssessmentEntry.count(),
    attendance: await db.attendanceSession.count(), leave: await db.leaveRequest.count(),
    leaveAudit: await db.leaveDecisionAudit.count(), tickets: await db.supportTicket.count() });
  async function denied(fn: () => Promise<{ success: boolean }>) {
    const before = await counts();
    assert.equal((await fn()).success, false);
    assert.deepEqual(await counts(), before);
  }
  try {
    await check("anonymous-students", "anonymous", () => denied(() => students.getStudentsAction()));
    for (const [p, sid] of [[2,"stu2"],[3,"stu3"],[4,"stu4"],[5,"stu5"],[6,"stu6"],[8,"stu8"],[9,"stu9"]] as const) {
      await check(`admin-student-${p}`, "admin", async () => { const r = await students.getStudentDossierAction(sid); assert.ok(r.success && r.data); assert.equal(r.data.student.id, sid); });
      await check(`hod-student-${p}`, "hod", async () => {
        const r = await students.getStudentDossierAction(sid);
        assert.equal(r.success, p >= 2 && p <= 4);
      });
      await check(`hod-programme-${p}`, "hod", async () => {
        const r = await academics.getProgrammeDetailsAction(`p${p}`); assert.equal(r.success, p >= 2 && p <= 4);
      });
    }
    await check("admin-admissions", "admin", async () => { assert.ok((await admissions.getAdmissionsFormOptionsAction()).success); });
    await check("admin-faculty", "admin", async () => { assert.ok((await faculty.getStaffByIdAction("staff")).success); });
    await check("admin-finance", "admin", async () => { assert.ok((await fees.getFinanceOverviewAction()).success); });
    await check("admin-report", "admin", async () => { assert.ok((await reports.getReportFilterOptionsAction()).success); });
    await check("admin-notices", "admin", async () => { assert.ok((await notices.listAdministrativeNoticesAction()).success); });
    await check("hod-excluded-filter", "hod", async () => { await denied(() => admissions.listAdmissionsAction({ programmeId: "p5" })); });
    await check("hod-excluded-update", "hod", async () => {
      const before = await db.student.findUniqueOrThrow({ where: { id: "stu5" } });
      await denied(() => students.updateStudentAction("stu5", { phone: "1111111111" }));
      assert.deepEqual(await db.student.findUniqueOrThrow({ where: { id: "stu5" } }), before);
    });
    await check("hod-delete", "hod", () => denied(() => students.deleteStudentAction("stu3")));
    await check("hod-invalid-programme", "hod", () => denied(() => academics.getProgrammeDetailsAction("missing")));
    await check("hod-finance", "hod", async () => { assert.ok((await fees.getFinanceOverviewAction()).success); });
    await check("hod-report", "hod", async () => { assert.ok((await reports.getReportFilterOptionsAction()).success); });
    await check("hod-timetable", "hod", async () => { const r=await timetable.getTimetableAction({programmeId:"p5"}); assert.ok(!r.success || r.data?.length === 0); });
    await check("hod-attendance", "hod", async () => { const r=await attendance.getAttendanceSessionsAction({semesterId:"s5-1"}); assert.ok(!r.success || r.data?.length === 0); });
    await check("hod-exam", "hod", () => denied(() => exams.getStudentResultSummariesAction({ studentId:"stu5" })));
    await check("faculty-profile", "faculty", async () => { assert.ok((await portalFaculty.getFacultySelfProfile()).success); });
    await check("faculty-assigned-roster", "faculty", async () => { assert.ok((await portalFaculty.getFacultyClassRoster("assignment")).success); });
    await check("faculty-unassigned-student", "faculty", () => denied(() => students.getStudentDossierAction("stu4")));
    await check("faculty-unassigned-roster", "faculty", () => denied(() => portalFaculty.getFacultyClassRoster("missing")));
    await check("faculty-timetable", "faculty", async () => { assert.ok((await portalFaculty.getFacultySelfTimetable()).success); });
    await check("faculty-admin-action", "faculty", () => denied(() => students.deleteStudentAction("stu3")));
    await check("student-profile", "student", async () => { const r=await portalStudent.getStudentSelfProfile(); assert.ok(r.success && r.data); assert.equal(r.data.student.id,"stu3"); });
    await check("student-documents", "student", async () => { assert.ok((await documents.getStudentDocumentsAction("stu3")).success); });
    await check("student-peer-documents", "student", () => denied(() => documents.getStudentDocumentsAction("stu4")));
    await check("student-peer-dossier", "student", () => denied(() => students.getStudentDossierAction("stu4")));
    await check("student-own-results", "student", async () => { const r=await portalStudent.getStudentSelfExamResults(); assert.ok(r.success); const s=JSON.stringify(r.data); assert.ok(s.includes("result3")); assert.ok(!s.includes("draft-result")); });
    await check("student-fees", "student", async () => { assert.ok((await portalStudent.getStudentSelfFeeLedger()).success); });
    await check("student-peer-ledger", "student", () => denied(() => fees.getStudentFeeLedgerAction("stu4")));
    await check("student-peer-receipt", "student", () => denied(() => portalStudent.getStudentSelfReceipt("missing")));
    await check("student-attendance", "student", async () => { assert.ok((await portalStudent.getStudentSelfAttendance()).success); });
    await check("student-admin-attendance", "student", () => denied(() => attendance.getAttendanceSessionsAction({})));
    await check("student-timetable", "student", async () => { assert.ok((await timetable.getTimetableAction()).success); });
    await check("student-peer-timetable", "student", () => denied(() => timetable.getTimetableAction({ semesterId:"s4-1" })));
    await check("student-notices", "student", async () => { assert.ok((await notices.getRecipientNoticesAction()).success); });
    await check("student-leave", "student", async () => { assert.ok((await leave.listLeaveRequestsAction()).success); });
    await check("student-support", "student", async () => { assert.ok((await support.listSupportTicketsAction()).success); });
    await check("student-admin-action", "student", () => denied(() => students.updateStudentAction("stu3", {phone:"1111111111"})));
    await check("student-client-scope", "student", async () => {
      const r=await students.getStudentsAction({} as never); assert.ok(r.success && r.data); assert.deepEqual(r.data.items.map(x=>x.id),["stu3"]);
      const forged=await students.getStudentsAction({ scopedStudentIds:["stu4"], allowedStudentIds:["stu4"] });
      assert.ok(forged.success && forged.data); assert.deepEqual(forged.data.items.map(x=>x.id),["stu3"]);
    });
    await check("integrity", "admin", async () => { const i=await db.$queryRaw<Array<{integrity_check:string}>>`PRAGMA integrity_check`; assert.equal(i[0].integrity_check,"ok"); assert.deepEqual(await db.$queryRaw`PRAGMA foreign_key_check`,[]); });
  } finally { setTestSessionToken(null); await db.$disconnect(); }
  const out=process.env.G182_EVIDENCE_PATH;
  if (out) { assert.equal(path.dirname(path.resolve(out)),path.dirname(dbPath)); fs.writeFileSync(out,JSON.stringify(results,null,2)); }
  console.log(JSON.stringify(results,null,2));
  console.log(`PASS=${results.filter(r=>r.pass).length} FAIL=${results.filter(r=>!r.pass).length}`);
  if (results.some(r=>!r.pass)) process.exitCode=1;
}
main().catch(e=>{ console.error(e); process.exitCode=1; });
