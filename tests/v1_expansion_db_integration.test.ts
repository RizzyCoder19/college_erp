import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Copy canonical dev.db to an isolated OS temp database BEFORE importing Prisma
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "campusos_v1_e2e_"));
const dispDb = path.join(tmpDir, "disposable_v1_e2e.db");
fs.copyFileSync(path.resolve(process.cwd(), "prisma", "dev.db"), dispDb);
process.env.DATABASE_URL = `file:${dispDb.replace(/\\/g, "/")}`;

async function main() {
  const { default: prisma } = await import("../src/lib/db");
  const { SupportTicketRepository } = await import("../src/lib/dal/supportTicketRepository");
  const { AdmissionsRepository } = await import("../src/lib/dal/admissionsRepository");
  const { LeaveRepository } = await import("../src/lib/dal/leaveRepository");
  const { loadV1OperationalSummaryForActor } = await import("../src/lib/actions/v1Operations");

  const adminUser = await prisma.userAccount.findFirstOrThrow({ where: { role: "SYSTEM_ADMIN" } });
  const facultyUser = await prisma.userAccount.findFirstOrThrow({ where: { role: "FACULTY_MEMBER" } });
  const studentUser = await prisma.userAccount.findFirstOrThrow({ where: { role: "STUDENT_VIEWER" } });
  const bscitProg = await prisma.programme.findFirstOrThrow({
    where: { code: "BSCIT" },
    include: { semesters: { include: { divisions: true } } },
  });
  const currentYear = await prisma.academicYear.findFirstOrThrow({ where: { isCurrent: true } });

  const adminActor = { id: adminUser.id, role: "SYSTEM_ADMIN" as const, name: adminUser.fullName };
  const facultyActor = {
    id: facultyUser.id,
    role: "FACULTY_MEMBER" as const,
    name: facultyUser.fullName,
    staffId: facultyUser.staffId,
  };
  const studentActor = {
    id: studentUser.id,
    role: "STUDENT_VIEWER" as const,
    name: studentUser.fullName,
    studentId: studentUser.studentId,
  };

  let passed = 0;

  // 1. Help & Support E2E (Create -> View -> Assign -> Internal Note -> Public Reply -> Resolve -> Reopen)
  const createdTkt = await SupportTicketRepository.createTicket(studentActor, {
    subject: "Portal timetable display query",
    category: "TIMETABLE",
    priority: "NORMAL",
    message: "Unable to see lab slot on Wednesday.",
  });
  assert.equal(createdTkt.success, true);
  if (!createdTkt.success) throw new Error("Failed to create ticket");

  const studentList = await SupportTicketRepository.listTickets(studentActor);
  assert.equal(studentList.data.some((t) => t.id === createdTkt.data.id), true);

  const assignedTkt = await SupportTicketRepository.assignTicket(adminActor, createdTkt.data.id, adminUser.id);
  assert.equal(assignedTkt.success, true);

  const internalNoteForbidden = await SupportTicketRepository.addReply(studentActor, createdTkt.data.id, {
    body: "Trying internal note",
    isInternalNote: true,
  });
  assert.equal(internalNoteForbidden.success, false);

  const internalNoteOk = await SupportTicketRepository.addReply(adminActor, createdTkt.data.id, {
    body: "SECRET_INTERNAL_STAFF_NOTE",
    isInternalNote: true,
  });
  assert.equal(internalNoteOk.success, true);

  const publicReplyOk = await SupportTicketRepository.addReply(adminActor, createdTkt.data.id, {
    body: "PUBLIC_STAFF_REPLY_VISIBLE",
    isInternalNote: false,
  });
  assert.equal(publicReplyOk.success, true);

  const studentView = await SupportTicketRepository.getTicketById(studentActor, createdTkt.data.id);
  assert.equal(studentView.success, true);
  if (studentView.success) {
    assert.equal(studentView.data.messages.some((m) => m.isInternalNote), false);
    assert.equal(studentView.data.messages.some((m) => m.body.includes("SECRET_INTERNAL_STAFF_NOTE")), false);
    assert.equal(studentView.data.messages.some((m) => m.body.includes("PUBLIC_STAFF_REPLY_VISIBLE")), true);
  }

  const facultyUnauthorized = await SupportTicketRepository.getTicketById(facultyActor, createdTkt.data.id);
  assert.equal(facultyUnauthorized.success, false);

  const resolved = await SupportTicketRepository.transitionStatus(adminActor, createdTkt.data.id, "RESOLVED");
  assert.equal(resolved.success, true);

  const reopened = await SupportTicketRepository.transitionStatus(studentActor, createdTkt.data.id, "OPEN");
  assert.equal(reopened.success, true);
  if (reopened.success) assert.equal(reopened.data.reopenedCount, 1);
  passed += 1;
  console.log("PASS: Help & Support E2E workflow & internal-note isolation");

  // 2. Admissions Funnel E2E (Register -> Duplicate Guard -> Stage Lifecycle -> Conversion -> Idempotency)
  const reg = await AdmissionsRepository.registerProspectAndApplication(adminActor, {
    fullName: "Aarav Test Prospect",
    email: "aarav.v1test@example.com",
    phone: "9898989898",
    programmeId: bscitProg.id,
    academicYearId: currentYear.id,
  });
  assert.equal(reg.success, true);
  if (!reg.success) throw new Error("Failed to register prospect");

  const studentBlockedAdmissions = await AdmissionsRepository.listApplications(studentActor);
  assert.equal(studentBlockedAdmissions.success, false);

  const dupReg = await AdmissionsRepository.registerProspectAndApplication(adminActor, {
    fullName: "Aarav Duplicate",
    email: "AARAV.V1TEST@example.com",
    programmeId: bscitProg.id,
    academicYearId: currentYear.id,
  });
  assert.equal(dupReg.success, false);
  assert.equal(dupReg.code, "DUPLICATE_APPLICANT");

  const appId = reg.data.application.id;
  // Invalid jump rejected
  const invalidStage = await AdmissionsRepository.transitionStage(adminActor, appId, "OFFERED");
  assert.equal(invalidStage.success, false);

  for (const stg of ["CONTACTED", "APPLICATION_STARTED", "SUBMITTED", "UNDER_REVIEW", "OFFERED"] as const) {
    const tr = await AdmissionsRepository.transitionStage(adminActor, appId, stg);
    assert.equal(tr.success, true);
  }

  const sem1 = bscitProg.semesters[0];
  const div1 = sem1.divisions[0];
  await AdmissionsRepository.updateDocumentsAndFollowUp(adminActor, appId, { documentsVerified: true });
  const convOk = await AdmissionsRepository.convertToStudentAndEnrolment(adminActor, appId, {
    semesterId: sem1.id,
    divisionId: div1.id,
    dobIso: "2007-05-10",
  });
  assert.equal(convOk.success, true);

  // Confirm no automatic invoice was issued for the newly converted student
  if (convOk.success) {
    const invCount = await prisma.studentFeeInvoice.count({ where: { studentId: convOk.data.student.id } });
    assert.equal(invCount, 0);
  }

  const convAgain = await AdmissionsRepository.convertToStudentAndEnrolment(adminActor, appId, {
    semesterId: sem1.id,
    divisionId: div1.id,
    dobIso: "2007-05-10",
  });
  assert.equal(convAgain.success, false);
  passed += 1;
  console.log("PASS: Admissions Funnel E2E workflow, conversion & idempotency");

  // 3. Student Leave E2E
  const stuLve = await LeaveRepository.submitLeaveRequest(studentActor, {
    applicantType: "STUDENT",
    leaveCategory: "MEDICAL",
    startDateIso: "2027-01-10",
    endDateIso: "2027-01-12",
    reason: "Medical recovery rest",
    academicYearId: currentYear.id,
  });
  assert.equal(stuLve.success, true);
  if (!stuLve.success) throw new Error("Failed to submit student leave");

  const stuOverlap = await LeaveRepository.submitLeaveRequest(studentActor, {
    applicantType: "STUDENT",
    leaveCategory: "PERSONAL",
    startDateIso: "2027-01-11",
    endDateIso: "2027-01-13",
    reason: "Overlapping family travel",
    academicYearId: currentYear.id,
  });
  assert.equal(stuOverlap.success, false);
  assert.equal(stuOverlap.code, "DATE_OVERLAP");

  const stuSelfApprove = await LeaveRepository.reviewOrCancelLeave(studentActor, stuLve.data.id, "APPROVED");
  assert.equal(stuSelfApprove.success, false);

  const adminApproveStu = await LeaveRepository.reviewOrCancelLeave(
    adminActor,
    stuLve.data.id,
    "APPROVED",
    "Approved with medical note"
  );
  assert.equal(adminApproveStu.success, true);
  passed += 1;
  console.log("PASS: Student Leave E2E workflow, overlap check, & authorization");

  // 4. Faculty Leave E2E
  const facLve = await LeaveRepository.submitLeaveRequest(facultyActor, {
    applicantType: "FACULTY",
    leaveCategory: "ACADEMIC_DUTY",
    startDateIso: "2027-02-02",
    endDateIso: "2027-02-03",
    reason: "University syllabus workshop attendance",
    academicYearId: currentYear.id,
  });
  assert.equal(facLve.success, true);
  if (!facLve.success) throw new Error("Failed to submit faculty leave");

  const facOverlap = await LeaveRepository.submitLeaveRequest(facultyActor, {
    applicantType: "FACULTY",
    leaveCategory: "PERSONAL",
    startDateIso: "2027-02-03",
    endDateIso: "2027-02-04",
    reason: "Overlapping personal leave",
    academicYearId: currentYear.id,
  });
  assert.equal(facOverlap.success, false);
  assert.equal(facOverlap.code, "DATE_OVERLAP");

  const facSelfApprove = await LeaveRepository.reviewOrCancelLeave(facultyActor, facLve.data.id, "APPROVED");
  assert.equal(facSelfApprove.success, false);

  const adminApproveFac = await LeaveRepository.reviewOrCancelLeave(
    adminActor,
    facLve.data.id,
    "APPROVED",
    "Approved for workshop"
  );
  assert.equal(adminApproveFac.success, true);
  passed += 1;
  console.log("PASS: Faculty Leave E2E workflow, overlap check, & authorization");

  // 5. Cross-module Operational Summary scoping
  const adminSummary = await loadV1OperationalSummaryForActor(adminActor);
  const studentSummary = await loadV1OperationalSummaryForActor(studentActor);
  assert.notEqual(adminSummary.admissions, null);
  assert.equal(studentSummary.admissions, null);
  assert.equal(studentSummary.tickets.total >= 1, true);
  passed += 1;
  console.log("PASS: Cross-module Operational Summary scoping");

  await prisma.$disconnect();
  fs.rmSync(tmpDir, { recursive: true, force: true });
  console.log(`ALL V1 E2E WORKFLOW TESTS PASSED: ${passed}/${passed}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
