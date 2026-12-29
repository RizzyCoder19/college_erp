import assert from "node:assert/strict";
import crypto from "node:crypto";
import path from "node:path";
import prisma from "../src/lib/db";
import { createSession } from "../src/lib/auth/session";
import { setTestSessionToken } from "../src/lib/auth/guards";
import {
  acknowledgeLeaveDecisionAction,
  getApprovablePendingLeaveAction,
  getUnacknowledgedLeaveDecisionsAction,
  reviewOrCancelLeaveAction,
  submitLeaveRequestAction,
} from "../src/lib/actions/leave";
import {
  createSupportTicketAction,
  getSupportTicketDetailAction,
  replySupportTicketAction,
} from "../src/lib/actions/supportTickets";

async function main() {
  const dbPath = process.env.LEAVE_ALERTS_TEST_DB;
  assert.ok(dbPath && process.env.APP_ENV === "test");
  const actual = (await prisma.$queryRaw<Array<{ file: string }>>`PRAGMA database_list`).find((x) => x.file)?.file;
  assert.equal(path.resolve(actual ?? ""), path.resolve(dbPath));

  const uid = (p: string) => `la_${p}_${crypto.randomUUID().replaceAll("-", "")}`;

  // Seed academic hierarchy (BSCIT in HOD scope + BSC-HS out of HOD scope)
  const ayId = uid("ay");
  const deptId = uid("dept");
  const progInId = uid("progIn");
  const progOutId = uid("progOut");
  const semInId = uid("semIn");
  const semOutId = uid("semOut");
  const divInId = uid("divIn");
  const divOutId = uid("divOut");
  const subInId = uid("subIn");
  const subOutId = uid("subOut");

  await prisma.academicYear.create({
    data: {
      id: ayId,
      code: "LA-2026",
      name: "Leave Alert Year 2026",
      startDate: new Date("2026-06-01Z"),
      endDate: new Date("2027-05-31Z"),
      isCurrent: true,
      status: "ACTIVE",
    },
  });
  await prisma.department.create({ data: { id: deptId, code: "LA-DEPT", name: "LA Department" } });
  await prisma.programme.create({
    data: { id: progInId, code: "BSCIT", name: "BSc IT", degreeLevel: "UNDERGRADUATE", departmentId: deptId },
  });
  await prisma.programme.create({
    data: { id: progOutId, code: "BSC-HS", name: "BSc HS", degreeLevel: "UNDERGRADUATE", departmentId: deptId },
  });
  await prisma.semester.create({ data: { id: semInId, programmeId: progInId, semesterNumber: 1, termType: "ODD" } });
  await prisma.semester.create({ data: { id: semOutId, programmeId: progOutId, semesterNumber: 1, termType: "ODD" } });
  await prisma.division.create({ data: { id: divInId, semesterId: semInId, name: "A", maxCapacity: 30 } });
  await prisma.division.create({ data: { id: divOutId, semesterId: semOutId, name: "A", maxCapacity: 30 } });
  await prisma.subject.create({ data: { id: subInId, semesterId: semInId, code: "LA101", title: "In Scope" } });
  await prisma.subject.create({ data: { id: subOutId, semesterId: semOutId, code: "LA201", title: "Out Scope" } });

  const stu1Id = uid("stu1");
  const stu2Id = uid("stu2");
  await prisma.student.create({
    data: { id: stu1Id, rollNumber: "LA-R1", prn: "LA-P1", fullName: "Student One", email: "la.s1@example.test", phone: "9000000001", dob: new Date("2005-01-01Z") },
  });
  await prisma.student.create({
    data: { id: stu2Id, rollNumber: "LA-R2", prn: "LA-P2", fullName: "Student Two", email: "la.s2@example.test", phone: "9000000002", dob: new Date("2005-01-01Z") },
  });
  await prisma.enrolment.create({
    data: { id: uid("enr1"), studentId: stu1Id, academicYearId: ayId, programmeId: progInId, semesterId: semInId, divisionId: divInId, status: "ENROLLED" },
  });
  await prisma.enrolment.create({
    data: { id: uid("enr2"), studentId: stu2Id, academicYearId: ayId, programmeId: progOutId, semesterId: semOutId, divisionId: divOutId, status: "ENROLLED" },
  });

  const staffInId = uid("staffIn");
  await prisma.staff.create({
    data: { id: staffInId, employeeId: "LA-F1", fullName: "Faculty One", email: "la.f1@example.test", phone: "9000000003", designation: "Lecturer", category: "TEACHING", departmentId: deptId, dateOfJoining: new Date("2025-01-01Z") },
  });
  await prisma.teachingAssignment.create({
    data: { id: uid("taIn"), academicYearId: ayId, staffId: staffInId, subjectId: subInId, divisionId: divInId, weeklyHours: 4 },
  });

  const adminId = uid("admin");
  const hodId = uid("hod");
  const facId = uid("fac");
  const s1UserId = uid("uStu1");
  const s2UserId = uid("uStu2");

  await prisma.userAccount.createMany({
    data: [
      { id: adminId, email: "la.admin@example.test", passwordHash: "x", salt: "x", fullName: "LA Admin", role: "SYSTEM_ADMIN" },
      { id: hodId, email: "la.hod@example.test", passwordHash: "x", salt: "x", fullName: "LA HOD", role: "ACADEMIC_ADMIN" },
      { id: facId, email: "la.fac@example.test", passwordHash: "x", salt: "x", fullName: "LA Faculty", role: "FACULTY_MEMBER", staffId: staffInId },
      { id: s1UserId, email: "la.stu1@example.test", passwordHash: "x", salt: "x", fullName: "LA Student 1", role: "STUDENT_VIEWER", studentId: stu1Id },
      { id: s2UserId, email: "la.stu2@example.test", passwordHash: "x", salt: "x", fullName: "LA Student 2", role: "STUDENT_VIEWER", studentId: stu2Id },
    ],
  });

  const tokAdmin = (await createSession(adminId)).token;
  const tokHod = (await createSession(hodId)).token;
  const tokFac = (await createSession(facId)).token;
  const tokStu1 = (await createSession(s1UserId)).token;
  const tokStu2 = (await createSession(s2UserId)).token;

  try {
    // 1. Submit pending leaves: Student 1 (in-scope), Student 2 (out-of-scope), Faculty (in-scope), HOD, Admin
    setTestSessionToken(tokStu1);
    const lvS1 = await submitLeaveRequestAction({ applicantType: "STUDENT", leaveCategory: "MEDICAL", startDateIso: "2027-07-01", endDateIso: "2027-07-02", reason: "Stu1 medical leave" });
    assert.ok(lvS1.success);

    setTestSessionToken(tokStu2);
    const lvS2 = await submitLeaveRequestAction({ applicantType: "STUDENT", leaveCategory: "PERSONAL", startDateIso: "2027-07-03", endDateIso: "2027-07-04", reason: "Stu2 out of scope leave" });
    assert.ok(lvS2.success);

    setTestSessionToken(tokFac);
    const lvFac = await submitLeaveRequestAction({ applicantType: "FACULTY", leaveCategory: "PERSONAL", startDateIso: "2027-07-05", endDateIso: "2027-07-06", reason: "Faculty leave" });
    assert.ok(lvFac.success);

    setTestSessionToken(tokHod);
    const lvHod = await submitLeaveRequestAction({ applicantType: "FACULTY", leaveCategory: "ACADEMIC_DUTY", startDateIso: "2027-07-07", endDateIso: "2027-07-08", reason: "HOD leave" });
    assert.ok(lvHod.success);

    setTestSessionToken(tokAdmin);
    const lvAdm = await submitLeaveRequestAction({ applicantType: "FACULTY", leaveCategory: "PERSONAL", startDateIso: "2027-07-09", endDateIso: "2027-07-10", reason: "Admin own leave" });
    assert.ok(lvAdm.success);

    // 2. TopBar bell approvable pending leave per role (no own leaves, no out-of-scope, none for faculty/student)
    setTestSessionToken(tokAdmin);
    const bellAdm = await getApprovablePendingLeaveAction();
    assert.ok(bellAdm.success);
    assert.equal(bellAdm.data.some((l) => l.id === lvAdm.data.id), false, "Admin bell must exclude own leave");
    assert.equal(bellAdm.data.some((l) => l.id === lvHod.data.id), true, "Admin bell must include HOD leave");
    assert.equal(bellAdm.data.some((l) => l.id === lvS2.data.id), true, "Admin bell must include all pending leaves");

    setTestSessionToken(tokHod);
    const bellHod = await getApprovablePendingLeaveAction();
    assert.ok(bellHod.success);
    assert.equal(bellHod.data.some((l) => l.id === lvHod.data.id), false, "HOD bell must exclude own leave");
    assert.equal(bellHod.data.some((l) => l.id === lvS2.data.id), false, "HOD bell must exclude out-of-scope leave");
    assert.equal(bellHod.data.some((l) => l.id === lvS1.data.id), true, "HOD bell must include in-scope student leave");
    assert.equal(bellHod.data.some((l) => l.id === lvFac.data.id), true, "HOD bell must include in-scope faculty leave");

    setTestSessionToken(tokFac);
    const bellFac = await getApprovablePendingLeaveAction();
    assert.ok(bellFac.success);
    assert.equal(bellFac.data.length, 0, "Faculty cannot approve leave so bell must show 0");

    setTestSessionToken(tokStu1);
    const bellStu = await getApprovablePendingLeaveAction();
    assert.ok(bellStu.success);
    assert.equal(bellStu.data.length, 0, "Student cannot approve leave so bell must show 0");

    // 3. Approve Stu1 leave (by HOD) & Reject Faculty leave (by Admin) -> verify requester popup & permanent dismissal
    setTestSessionToken(tokHod);
    assert.equal((await reviewOrCancelLeaveAction({ leaveRequestId: lvS1.data.id, decision: "APPROVED", remarks: "Approved by HOD" })).success, true);

    setTestSessionToken(tokAdmin);
    assert.equal((await reviewOrCancelLeaveAction({ leaveRequestId: lvFac.data.id, decision: "REJECTED", remarks: "Exam duty conflict" })).success, true);

    // Nobody can dismiss another person's alert (peer, faculty, hod, admin all blocked)
    for (const otherToken of [tokStu2, tokFac, tokHod, tokAdmin]) {
      setTestSessionToken(otherToken);
      const hijack = await acknowledgeLeaveDecisionAction(lvS1.data.id);
      assert.equal(hijack.success, false, "Nobody may dismiss another person's leave decision alert");
      assert.equal(hijack.code, "FORBIDDEN");
    }

    // Student 1 sees their approved alert, dismisses permanently, and it stays gone
    setTestSessionToken(tokStu1);
    const stu1AlertsBefore = await getUnacknowledgedLeaveDecisionsAction();
    assert.ok(stu1AlertsBefore.success);
    assert.equal(stu1AlertsBefore.data.length, 1);
    assert.equal(stu1AlertsBefore.data[0].id, lvS1.data.id);
    assert.equal(stu1AlertsBefore.data[0].status, "APPROVED");

    const ackStu1 = await acknowledgeLeaveDecisionAction(lvS1.data.id);
    assert.equal(ackStu1.success, true);
    const stu1AlertsAfter = await getUnacknowledgedLeaveDecisionsAction();
    assert.ok(stu1AlertsAfter.success);
    assert.equal(stu1AlertsAfter.data.length, 0, "Dismissed alert must stay gone permanently");

    // Faculty sees their rejected alert
    setTestSessionToken(tokFac);
    const facAlerts = await getUnacknowledgedLeaveDecisionsAction();
    assert.ok(facAlerts.success);
    assert.equal(facAlerts.data.length, 1);
    assert.equal(facAlerts.data[0].status, "REJECTED");

    // 4. Support ticketing: students never see internal notes
    setTestSessionToken(tokStu1);
    const createdTkt = await createSupportTicketAction({
      subject: "Need timetable clarification",
      category: "TIMETABLE",
      priority: "NORMAL",
      message: "When is lab scheduled?",
    });
    assert.ok(createdTkt.success);

    setTestSessionToken(tokAdmin);
    assert.equal(
      (await replySupportTicketAction({ ticketId: createdTkt.data.id, body: "Public reply: Lab is at 2 PM.", isInternalNote: false })).success,
      true
    );
    assert.equal(
      (await replySupportTicketAction({ ticketId: createdTkt.data.id, body: "INTERNAL-STAFF-ONLY-MARKER: Check faculty allocation.", isInternalNote: true })).success,
      true
    );

    const adminView = await getSupportTicketDetailAction(createdTkt.data.id);
    assert.ok(adminView.success);
    assert.equal(adminView.data.messages.some((m) => m.body.includes("INTERNAL-STAFF-ONLY-MARKER")), true);

    setTestSessionToken(tokStu1);
    const stuView = await getSupportTicketDetailAction(createdTkt.data.id);
    assert.ok(stuView.success);
    assert.equal(stuView.data.messages.some((m) => m.body.includes("Public reply: Lab is at 2 PM.")), true);
    assert.equal(stuView.data.messages.some((m) => m.isInternalNote), false, "Student must never see internal notes");
    assert.equal(JSON.stringify(stuView.data).includes("INTERNAL-STAFF-ONLY-MARKER"), false, "Internal note text must never leak to student");

    console.log("LEAVE_ALERTS_AND_HELP_SUPPORT_TESTS=PASS");
  } finally {
    setTestSessionToken(null);
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
