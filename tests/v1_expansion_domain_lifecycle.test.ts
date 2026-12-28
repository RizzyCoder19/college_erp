import assert from "node:assert/strict";
import {
  canPerformTicketAction,
  stripInternalNotesForRequester,
  validateSupportTicketTransition,
} from "../src/lib/utils/supportTicketing";
import {
  PRIORITY_PROGRAMME_CODES,
  detectDuplicateAdmissionApplicant,
  validateAdmissionConversionReadiness,
  validateAdmissionStageTransition,
} from "../src/lib/utils/admissionsFunnel";
import {
  calculateInclusiveLeaveDays,
  canReviewLeaveRequest,
  detectLeaveDateOverlap,
  validateLeaveTransition,
} from "../src/lib/utils/leaveManagement";

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

// A. Support Ticketing
test("Support ticket lifecycle permits staff progression and requester reopen", () => {
  assert.equal(validateSupportTicketTransition("OPEN", "ASSIGNED", "SYSTEM_ADMIN", false).allowed, true);
  assert.equal(validateSupportTicketTransition("ASSIGNED", "IN_PROGRESS", "ACADEMIC_ADMIN", false).allowed, true);
  assert.equal(validateSupportTicketTransition("IN_PROGRESS", "RESOLVED", "ACADEMIC_ADMIN", false).allowed, true);
  assert.equal(validateSupportTicketTransition("RESOLVED", "OPEN", "STUDENT_VIEWER", true).allowed, true);
  assert.equal(validateSupportTicketTransition("OPEN", "RESOLVED", "STUDENT_VIEWER", true).allowed, false);
});

test("Support ticket internal notes are stripped for non-admin requesters", () => {
  const msgs = [
    { id: "1", isInternalNote: false, body: "Public reply" },
    { id: "2", isInternalNote: true, body: "Staff internal triage note" },
  ];
  assert.equal(stripInternalNotesForRequester(msgs, "STUDENT_VIEWER").length, 1);
  assert.equal(stripInternalNotesForRequester(msgs, "FACULTY_MEMBER").length, 1);
  assert.equal(stripInternalNotesForRequester(msgs, "ACADEMIC_ADMIN").length, 2);
  assert.equal(canPerformTicketAction("STUDENT_VIEWER", "ADD_INTERNAL_NOTE", { isRequester: true, isAssignee: false }), false);
  assert.equal(canPerformTicketAction("SYSTEM_ADMIN", "ASSIGN", { isRequester: false, isAssignee: false }), true);
});

// B. Admissions Funnel
test("Admissions priorities do not exclude other persisted programmes", () => {
  assert.deepEqual([...PRIORITY_PROGRAMME_CODES], ["BSCIT", "BSCDS-AI", "BSCCS"]);
  const input = { stage: "OFFERED" as const, documentsVerified: true };
  assert.equal(validateAdmissionConversionReadiness({ ...input, programmeCode: "BSC-HS" }).ready, true);
  assert.equal(validateAdmissionConversionReadiness({ ...input, programmeCode: " " }).ready, false);
});

test("Admissions funnel validates stage transitions, duplicates, and conversion readiness", () => {
  assert.equal(validateAdmissionStageTransition("ENQUIRY", "CONTACTED").allowed, true);
  assert.equal(validateAdmissionStageTransition("ENQUIRY", "OFFERED").allowed, false);
  assert.equal(validateAdmissionStageTransition("REJECTED", "OFFERED").allowed, false);

  const dup = detectDuplicateAdmissionApplicant(
    { email: " Student@Example.com ", phone: "+91 98765-43210" },
    [{ id: "app-1", fullName: "Test", normalizedEmail: "student@example.com", normalizedPhone: "9876543210" }]
  );
  assert.equal(dup.duplicate, true);
  assert.equal(dup.matchedApplicantId, "app-1");

  const ready = validateAdmissionConversionReadiness({
    stage: "OFFERED",
    programmeCode: "BSCDS-AI",
    documentsVerified: true,
    existingConvertedStudentId: null,
    matchingActiveStudentId: null,
  });
  assert.equal(ready.ready, true);
  assert.equal(ready.autoCreateFeeInvoice, false);

  const blocked = validateAdmissionConversionReadiness({
    stage: "SUBMITTED",
    programmeCode: "BSCIT",
    documentsVerified: true,
  });
  assert.equal(blocked.ready, false);
});

// C. Leave Management
test("Leave management validates date ranges, overlaps, and non-destructive review guards", () => {
  const validDays = calculateInclusiveLeaveDays(new Date("2026-12-28"), new Date("2026-12-30"));
  assert.equal(validDays.valid, true);
  assert.equal(validDays.days, 3);

  const invalidDays = calculateInclusiveLeaveDays(new Date("2026-12-30"), new Date("2026-12-28"));
  assert.equal(invalidDays.valid, false);

  const overlap = detectLeaveDateOverlap(new Date("2026-12-29"), new Date("2026-12-31"), [
    { id: "l-1", startDate: new Date("2026-12-28"), endDate: new Date("2026-12-30"), status: "APPROVED" },
  ]);
  assert.equal(overlap.overlaps, true);
  assert.equal(overlap.conflictingLeaveId, "l-1");

  assert.equal(canReviewLeaveRequest("FACULTY_MEMBER", "FACULTY"), false);
  assert.equal(canReviewLeaveRequest("FACULTY_MEMBER", "STUDENT"), true);
  assert.equal(canReviewLeaveRequest("ACADEMIC_ADMIN", "FACULTY"), true);

  const transition = validateLeaveTransition("PENDING", "APPROVED", "SYSTEM_ADMIN", "FACULTY", false);
  assert.equal(transition.allowed, true);
  assert.equal(transition.modifiesFinalizedAttendance, false);
  assert.equal(transition.modifiesExamEligibility, false);
  assert.equal(transition.modifiesPayroll, false);
});

console.log(`ALL V1 EXPANSION DOMAIN TESTS PASSED: ${passed}/${passed}`);
