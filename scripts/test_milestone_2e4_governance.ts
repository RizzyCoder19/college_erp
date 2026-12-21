process.env.DATABASE_URL = "file:G:/rpihm-campusos/prisma/isolated_test.db";

import fs from "fs";
import crypto from "crypto";
import path from "path";

let passedAssertions = 0;
let failedAssertions = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    passedAssertions += 1;
    console.log(`  ✓ PASS: ${message}`);
  } else {
    failedAssertions += 1;
    console.error(`  ✗ FAIL: ${message}`);
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let prismaClientRef: any = null;

async function runGovernanceTests() {
  const { default: prisma } = await import("../src/lib/db");
  prismaClientRef = prisma;

  const { createSession } = await import("../src/lib/auth/session");
  const { setTestSessionToken } = await import("../src/lib/auth/guards");
  const {
    getGovernanceWorkspaceAction,
    updateCouncilConfigAction,
    addCouncilMemberAction,
    scheduleGovernanceMeetingAction,
    addGovernanceAgendaItemAction,
    recordMeetingAttendanceAndMinutesAction,
    recordGovernanceDecisionAction,
  } = await import("../src/lib/actions/governance");
  const {
    createAcademicPolicyAction,
    transitionAcademicPolicyStatusAction,
  } = await import("../src/lib/actions/policies");
  const { compileSessionResultsAction } = await import("../src/lib/actions/examinations");
  const { DEFAULT_COMPILATION_POLICY } = await import("../src/lib/services/resultCompilationService");

  console.log("=================================================================");
  console.log("CAMPUSOS — MILESTONE 2E.4: INSTITUTIONAL GOVERNANCE & COUNCIL TESTS");
  console.log("Target Database: prisma/isolated_test.db");
  console.log("=================================================================\n");

  const devDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db");
  const bakDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db.pre_notices_migration.bak");
  const initialDevHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const initialBakHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");

  const ts = Date.now();
  const testAy = await prisma.academicYear.create({
    data: {
      code: `SYN-GOV-AY-${ts}`,
      name: `Synthetic Gov AY ${ts}`,
      startDate: new Date("2026-06-01"),
      endDate: new Date("2027-05-31"),
      isCurrent: false,
    },
  });

  const [principal, hod, faculty, student] = await Promise.all([
    prisma.userAccount.create({
      data: {
        email: `syn.gov.principal.${ts}@sample.rpihm.ac.in`,
        passwordHash: "h",
        salt: "s",
        fullName: "Synthetic Gov Principal",
        role: "SYSTEM_ADMIN",
        isActive: true,
      },
    }),
    prisma.userAccount.create({
      data: {
        email: `syn.gov.hod.${ts}@sample.rpihm.ac.in`,
        passwordHash: "h",
        salt: "s",
        fullName: "Synthetic Gov HOD",
        role: "ACADEMIC_ADMIN",
        isActive: true,
      },
    }),
    prisma.userAccount.create({
      data: {
        email: `syn.gov.faculty.${ts}@sample.rpihm.ac.in`,
        passwordHash: "h",
        salt: "s",
        fullName: "Synthetic Gov Faculty",
        role: "FACULTY_MEMBER",
        isActive: true,
      },
    }),
    prisma.userAccount.create({
      data: {
        email: `syn.gov.student.${ts}@sample.rpihm.ac.in`,
        passwordHash: "h",
        salt: "s",
        fullName: "Synthetic Gov Student",
        role: "STUDENT_VIEWER",
        isActive: true,
      },
    }),
  ]);

  const [principalTok, hodTok, facultyTok, studentTok] = await Promise.all([
    createSession(principal.id),
    createSession(hod.id),
    createSession(faculty.id),
    createSession(student.id),
  ]);

  // 1. RBAC & Confidentiality
  console.log("--- 1. Governance Confidentiality & RBAC ---");
  setTestSessionToken(studentTok.token);
  const stuGov = await getGovernanceWorkspaceAction();
  assert(!stuGov.success && stuGov.code === "FORBIDDEN", "STUDENT_VIEWER blocked from governance workspace");

  setTestSessionToken(facultyTok.token);
  const facGov = await getGovernanceWorkspaceAction();
  assert(!facGov.success && facGov.code === "FORBIDDEN", "Non-member FACULTY_MEMBER blocked from governance workspace");

  // Principal initializes council & appoints a member
  setTestSessionToken(principalTok.token);
  const prinGov = await getGovernanceWorkspaceAction();
  assert(prinGov.success && (prinGov.data?.councils.length ?? 0) >= 1, "Principal loads/initializes prototype council");
  const councilId = prinGov.data!.councils[0].id;
  assert(
    prinGov.data!.councils[0].isVerifiedCharter === false,
    "Prototype council explicitly marked isVerifiedCharter = false"
  );

  // HOD cannot modify council charter or appoint members
  setTestSessionToken(hodTok.token);
  const hodCharterAttempt = await updateCouncilConfigAction(councilId, {
    quorumRequired: 3,
    justification: "HOD attempting charter edit",
  });
  assert(!hodCharterAttempt.success && hodCharterAttempt.code === "FORBIDDEN", "HOD blocked from editing council charter");

  const hodMemberAttempt = await addCouncilMemberAction({
    councilId,
    memberName: "Unauthorized Appointee",
    designation: "Professor",
    councilRole: "MEMBER",
    justification: "HOD attempting appointment",
  });
  assert(!hodMemberAttempt.success && hodMemberAttempt.code === "FORBIDDEN", "HOD blocked from appointing council members");

  // Principal appoints a member
  setTestSessionToken(principalTok.token);
  const memRes = await addCouncilMemberAction({
    councilId,
    memberName: `Test Member ${ts}`,
    designation: "Senior Academic Member",
    councilRole: "MEMBER",
    canVote: true,
    justification: "Appointed for Milestone 2E.4 governance test.",
  });
  assert(memRes.success && !!memRes.data, "Principal can appoint council member");

  // 2. Full Policy Review Lifecycle + Council Decision Gate
  console.log("\n--- 2. Policy Review Lifecycle (DRAFT -> SUBMITTED -> UNDER_REVIEW -> DECISION_RECORDED -> APPROVED) ---");
  setTestSessionToken(hodTok.token);
  const draftRes = await createAcademicPolicyAction({
    code: `SYN-GOV-POL-${ts}`,
    title: "Synthetic Governance-Backed Exam Policy",
    category: "EXAMINATION_COMPILATION",
    academicYearId: testAy.id,
    isPrototype: true,
    initialStatus: "DRAFT",
    config: { atktMaxFailedSubjects: 2, separatePassingHeads: true },
  });
  assert(draftRes.success && draftRes.data?.status === "DRAFT", "HOD creates policy in DRAFT status");
  const policyId = draftRes.data!.id;

  const submitRes = await transitionAcademicPolicyStatusAction(
    policyId,
    "SUBMITTED",
    "Submitted by HOD for Academic Council review."
  );
  assert(submitRes.success && submitRes.data?.status === "SUBMITTED", "HOD submits DRAFT -> SUBMITTED");

  // Schedule meeting & attach policy -> auto-transitions to UNDER_REVIEW
  const mtgCode = `AC-MTG-${ts}`;
  const mtgRes = await scheduleGovernanceMeetingAction({
    councilId,
    meetingCode: mtgCode,
    title: `Academic Council Review ${ts}`,
    academicYearId: testAy.id,
    scheduledAt: new Date("2026-12-01T11:00:00Z"),
    location: "Boardroom A",
  });
  assert(mtgRes.success && !!mtgRes.data, "HOD can schedule council meeting");
  const meetingId = mtgRes.data!;

  const agendaRes = await addGovernanceAgendaItemAction({
    meetingId,
    title: "Review Examination Compilation Policy",
    paperReference: `PAPER-AC-${ts}`,
    policyId,
  });
  assert(agendaRes.success && !!agendaRes.data, "Adding policy to meeting agenda succeeds");

  // Record attendance & minutes
  const minRes = await recordMeetingAttendanceAndMinutesAction({
    meetingId,
    attendances: [{ memberId: memRes.data!, status: "PRESENT" }],
    minutesSummary: "Reviewed examination policy proposal and verified ATKT bounds.",
    status: "MINUTES_RECORDED",
  });
  assert(minRes.success, "Meeting attendance and minutes recorded");

  // HOD (non-officer) cannot record formal GovernanceDecision
  const hodDecisionAttempt = await recordGovernanceDecisionAction({
    meetingId,
    agendaItemId: agendaRes.data!,
    policyId,
    resolutionNumber: `AC-RES-HOD-${ts}`,
    title: "Unauthorized HOD Decision",
    decisionSummary: "Attempting decision without officer role",
    outcome: "APPROVED",
  });
  assert(
    !hodDecisionAttempt.success && hodDecisionAttempt.code === "FORBIDDEN",
    "Non-officer HOD blocked from recording formal GovernanceDecision"
  );

  // Principal cannot ratify policy directly without GovernanceDecision
  setTestSessionToken(principalTok.token);
  const prematureRatify = await transitionAcademicPolicyStatusAction(
    policyId,
    "APPROVED",
    "Attempting ratification without decision",
    { ratifyAsOfficial: true, effectiveFrom: "2026-06-01" }
  );
  assert(!prematureRatify.success, "Policy cannot be ratified to APPROVED without GovernanceDecision");

  // Principal records formal GovernanceDecision
  const resNo = `AC-RES-${ts}`;
  const decRes = await recordGovernanceDecisionAction({
    meetingId,
    agendaItemId: agendaRes.data!,
    policyId,
    resolutionNumber: resNo,
    title: "Approve CBCS Exam Compilation Regulation",
    decisionSummary: "Council approved CBCS compilation regulation effective 2026-06-01.",
    outcome: "APPROVED",
    effectiveDate: "2026-06-01",
    votesFor: 5,
    votesAgainst: 0,
    votesAbstain: 0,
  });
  assert(decRes.success && decRes.data?.isLocked === true, "Principal records locked GovernanceDecision");

  // Ratify policy (missing effectiveFrom still blocked if decision didn't have one, here decision has effectiveDate)
  const ratifyRes = await transitionAcademicPolicyStatusAction(
    policyId,
    "APPROVED",
    "Final institutional ratification following Academic Council Resolution.",
    { ratifyAsOfficial: true }
  );
  assert(
    ratifyRes.success &&
      ratifyRes.data?.status === "APPROVED" &&
      ratifyRes.data?.isPrototype === false &&
      ratifyRes.data?.resolutionReference === resNo,
    "Principal ratifies DECISION_RECORDED -> APPROVED with linked resolutionReference and isPrototype = false"
  );

  // Official compilation gate still fails closed when no ratified policy exists for an unconfigured session
  const blockedCompile = await compileSessionResultsAction({
    examSessionId: "missing-session",
    semesterId: "missing-sem",
    policy: DEFAULT_COMPILATION_POLICY,
    allowProvisionalUnapproved: false,
  });
  assert(
    !blockedCompile.success && blockedCompile.code === "POLICY_UNCONFIGURED",
    "Official compilation fails closed (POLICY_UNCONFIGURED) when session has no ratified policy"
  );

  // 3. Database-Level Append-Only Immutability Verification
  console.log("\n--- 3. Database-Level Append-Only Audit & Decision Immutability ---");
  let policyAuditUpdateBlocked = false;
  try {
    await prisma.academicPolicyAudit.updateMany({
      where: { policyId },
      data: { notes: "TAMPERED" },
    });
  } catch {
    policyAuditUpdateBlocked = true;
  }
  assert(policyAuditUpdateBlocked, "SQLite trigger blocks UPDATE on AcademicPolicyAudit");

  let govAuditDeleteBlocked = false;
  try {
    await prisma.governanceAuditLog.deleteMany({
      where: { entityId: decRes.data!.id },
    });
  } catch {
    govAuditDeleteBlocked = true;
  }
  assert(govAuditDeleteBlocked, "SQLite trigger blocks DELETE on GovernanceAuditLog");

  let lockedDecisionUpdateBlocked = false;
  try {
    await prisma.governanceDecision.update({
      where: { id: decRes.data!.id },
      data: { decisionSummary: "TAMPERED" },
    });
  } catch {
    lockedDecisionUpdateBlocked = true;
  }
  assert(lockedDecisionUpdateBlocked, "SQLite trigger blocks UPDATE on locked GovernanceDecision");

  // Operational DB invariance check
  const finalDevHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const finalBakHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");
  assert(initialDevHash === finalDevHash, "Operational prisma/dev.db remains 100% invariant");
  assert(initialBakHash === finalBakHash, "Immutable backup remains 100% invariant");
}

runGovernanceTests()
  .catch((err) => {
    console.error("Fatal test error:", err);
    failedAssertions += 1;
  })
  .finally(async () => {
    if (prismaClientRef) {
      await prismaClientRef.$disconnect();
    }
    console.log("\n=================================================================");
    console.log(`TOTAL PASSED: ${passedAssertions} | TOTAL FAILED: ${failedAssertions}`);
    console.log("=================================================================");
    process.exit(failedAssertions > 0 ? 1 : 0);
  });
