process.env.DATABASE_URL = "file:G:/rpihm-campusos/prisma/isolated_test.db";

import fs from "fs";
import crypto from "crypto";
import path from "path";
import { PrismaClient } from "@prisma/client";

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

async function runCorrectionTests() {
  const { default: prisma } = await import("../src/lib/db");
  prismaClientRef = prisma;

  const { createSession } = await import("../src/lib/auth/session");
  const { setTestSessionToken } = await import("../src/lib/auth/guards");
  const {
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
  const {
    calculateSessionResultsAction,
    compileSessionResultsAction,
  } = await import("../src/lib/actions/examinations");
  const { DEFAULT_COMPILATION_POLICY } = await import("../src/lib/services/resultCompilationService");

  console.log("=================================================================");
  console.log("CAMPUSOS — MILESTONE 2E.4 TARGETED GOVERNANCE CORRECTION TESTS");
  console.log("Target Database: prisma/isolated_test.db");
  console.log("=================================================================\n");

  const devDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db");
  const bakDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db.pre_notices_migration.bak");
  const initialDevHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const initialBakHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");

  const ts = Date.now();

  // Setup synthetic test actors & academic year
  const testAy = await prisma.academicYear.create({
    data: {
      code: `SYN-CORR-AY-${ts}`,
      name: `Synthetic Correction AY ${ts}`,
      startDate: new Date("2026-06-01"),
      endDate: new Date("2027-05-31"),
      isCurrent: false,
    },
  });

  const [principal, hod] = await Promise.all([
    prisma.userAccount.create({
      data: {
        email: `syn.corr.principal.${ts}@sample.rpihm.ac.in`,
        passwordHash: "h",
        salt: "s",
        fullName: "Synthetic Correction Principal",
        role: "SYSTEM_ADMIN",
        isActive: true,
      },
    }),
    prisma.userAccount.create({
      data: {
        email: `syn.corr.hod.${ts}@sample.rpihm.ac.in`,
        passwordHash: "h",
        salt: "s",
        fullName: "Synthetic Correction HOD",
        role: "ACADEMIC_ADMIN",
        isActive: true,
      },
    }),
  ]);

  const [principalTok, hodTok] = await Promise.all([
    createSession(principal.id),
    createSession(hod.id),
  ]);

  // Create a dedicated unverified council for isolated testing
  const unverifiedCouncil = await prisma.governanceCouncil.create({
    data: {
      code: `SYN-UNVER-${ts}`,
      name: `Synthetic Unverified Council ${ts}`,
      quorumRequired: null,
      votingRule: "UNCONFIGURED",
      allowPrincipalRatification: false,
      isVerifiedCharter: false,
      isActive: true,
    },
  });

  setTestSessionToken(principalTok.token);
  const memRes = await addCouncilMemberAction({
    councilId: unverifiedCouncil.id,
    memberName: `Test Member ${ts}`,
    designation: "Faculty Representative",
    councilRole: "MEMBER",
    canVote: true,
    justification: "Added for governance correction verification.",
  });
  assert(memRes.success && !!memRes.data, "Setup: Principal appoints member to unverified council");

  setTestSessionToken(hodTok.token);
  const draftPolicy = await createAcademicPolicyAction({
    code: `SYN-CORR-POL-${ts}`,
    title: "Synthetic Correction Policy",
    category: "EXAMINATION_COMPILATION",
    academicYearId: testAy.id,
    isPrototype: true,
    initialStatus: "DRAFT",
    config: { atktMaxFailedSubjects: 2, separatePassingHeads: true },
  });
  assert(draftPolicy.success && draftPolicy.data?.status === "DRAFT", "Setup: HOD creates DRAFT policy");
  const policyId = draftPolicy.data!.id;

  await transitionAcademicPolicyStatusAction(policyId, "SUBMITTED", "Submitted for review.");

  const mtgRes = await scheduleGovernanceMeetingAction({
    councilId: unverifiedCouncil.id,
    meetingCode: `CORR-MTG-${ts}`,
    title: "Unverified Charter Test Meeting",
    academicYearId: testAy.id,
    scheduledAt: new Date("2026-12-10T10:00:00Z"),
    location: "Virtual",
  });
  assert(mtgRes.success && !!mtgRes.data, "Setup: Meeting scheduled under unverified council");
  const meetingId = mtgRes.data!;

  const agendaRes = await addGovernanceAgendaItemAction({
    meetingId,
    title: "Policy Review Item",
    paperReference: `PAPER-${ts}`,
    policyId,
  });
  assert(agendaRes.success && !!agendaRes.data, "Setup: Agenda item added (policy -> UNDER_REVIEW)");

  const minRes = await recordMeetingAttendanceAndMinutesAction({
    meetingId,
    attendances: [{ memberId: memRes.data!, status: "PRESENT" }],
    minutesSummary: "Minutes recorded for unverified council meeting.",
    status: "MINUTES_RECORDED",
  });
  assert(minRes.success, "Setup: Attendance and minutes recorded");

  // Scenario 1 & 5: Unverified charter blocks recordGovernanceDecisionAction even for Principal
  console.log("\n--- Scenarios 1 & 5: Unverified Charter Blocks Formal Decision & Principal Bypass ---");
  setTestSessionToken(principalTok.token);
  const blockedDecision = await recordGovernanceDecisionAction({
    meetingId,
    agendaItemId: agendaRes.data!,
    policyId,
    resolutionNumber: `UNVER-RES-${ts}`,
    title: "Attempted Official Resolution on Unverified Charter",
    decisionSummary: "Should be blocked because isVerifiedCharter is false.",
    outcome: "APPROVED",
    effectiveDate: "2026-06-01",
  });
  assert(
    !blockedDecision.success && blockedDecision.code === "CHARTER_UNVERIFIED",
    "Scenario 1 & 5: Principal blocked from recording formal GovernanceDecision when isVerifiedCharter = false"
  );

  // Scenario 2 & 5: Unverified charter blocks official policy ratification (APPROVED)
  console.log("\n--- Scenario 2: Unverified Charter Blocks Official Policy Ratification ---");
  const blockedRatifyNoDec = await transitionAcademicPolicyStatusAction(
    policyId,
    "APPROVED",
    "Principal attempting direct ratification without decision.",
    { ratifyAsOfficial: true, effectiveFrom: "2026-06-01" }
  );
  assert(
    !blockedRatifyNoDec.success && blockedRatifyNoDec.code === "INVALID_TRANSITION",
    "Scenario 2a: Principal cannot jump UNDER_REVIEW -> APPROVED without GovernanceDecision"
  );

  // Defense-in-depth check: even if a policy were in DECISION_RECORDED state with a decision from an unverified council, ratification is blocked
  const unverifiedRatifyPolicy = await prisma.academicPolicy.create({
    data: {
      code: `SYN-UNVER-RAT-${ts}`,
      version: 1,
      title: "Defense-in-Depth Unverified Ratify Test",
      category: "EXAMINATION_COMPILATION",
      academicYear: { connect: { id: testAy.id } },
      status: "DECISION_RECORDED",
      isPrototype: true,
      configJson: JSON.stringify({ atktMaxFailedSubjects: 2 }),
      proposedBy: { connect: { id: hod.id } },
    },
  });

  const blockedNoDecId = await transitionAcademicPolicyStatusAction(
    unverifiedRatifyPolicy.id,
    "APPROVED",
    "Attempting ratification without governanceDecisionId.",
    { ratifyAsOfficial: true, effectiveFrom: "2026-06-01" }
  );
  assert(
    !blockedNoDecId.success && blockedNoDecId.code === "GOVERNANCE_DECISION_REQUIRED",
    "Scenario 2b: DECISION_RECORDED -> APPROVED blocked without GovernanceDecision (GOVERNANCE_DECISION_REQUIRED)"
  );

  const syntheticUnverifiedDecision = await prisma.governanceDecision.create({
    data: {
      councilId: unverifiedCouncil.id,
      meetingId,
      policyId: unverifiedRatifyPolicy.id,
      resolutionNumber: `SYN-UNVER-DEC-${ts}`,
      title: "Defense-in-Depth Unverified Decision",
      decisionSummary: "Testing policyRepository CHARTER_UNVERIFIED check.",
      outcome: "APPROVED",
      effectiveDate: new Date("2026-06-01"),
      recordedById: principal.id,
      isLocked: true,
    },
  });
  const blockedRatifyUnverCouncil = await transitionAcademicPolicyStatusAction(
    unverifiedRatifyPolicy.id,
    "APPROVED",
    "Attempting ratification linked to unverified council decision.",
    {
      ratifyAsOfficial: true,
      governanceDecisionId: syntheticUnverifiedDecision.id,
      effectiveFrom: "2026-06-01",
    }
  );
  assert(
    !blockedRatifyUnverCouncil.success && blockedRatifyUnverCouncil.code === "CHARTER_UNVERIFIED",
    "Scenario 2c: transitionPolicyStatus blocks APPROVED when linked decision belongs to unverified council"
  );

  // Scenario 3: Provisional simulations remain available
  console.log("\n--- Scenario 3: Provisional Simulations Remain Available ---");
  const provPolicyRes = await createAcademicPolicyAction({
    code: `SYN-PROV-POL-${ts}`,
    title: "Provisional Simulation Policy",
    category: "EXAMINATION_COMPILATION",
    academicYearId: testAy.id,
    isPrototype: true,
    initialStatus: "PROVISIONAL",
    config: { atktMaxFailedSubjects: 2, separatePassingHeads: true },
  });
  assert(provPolicyRes.success && provPolicyRes.data?.status === "PROVISIONAL", "Scenario 3a: Provisional policy created");

  const simCalc = await calculateSessionResultsAction(
    "non-existent-sim-session",
    "non-existent-sim-sem",
    DEFAULT_COMPILATION_POLICY,
    true // allowProvisionalUnapproved = true
  );
  // Expect NOT_FOUND for missing session rather than POLICY_UNCONFIGURED, proving provisional simulation bypasses official policy gate
  assert(
    simCalc.code !== "POLICY_UNCONFIGURED",
    `Scenario 3b: Provisional simulation is not blocked by POLICY_UNCONFIGURED (code=${simCalc.code ?? "OK"})`
  );

  // Scenario 6: HOD cannot self-approve or bypass permissions
  console.log("\n--- Scenario 6: HOD RBAC & Self-Approval Prevention ---");
  setTestSessionToken(hodTok.token);
  const hodCharterVerify = await updateCouncilConfigAction(unverifiedCouncil.id, {
    isVerifiedCharter: true,
    votingRule: "MAJORITY",
    quorumRequired: 1,
    justification: "HOD attempting self-verification",
  });
  assert(!hodCharterVerify.success && hodCharterVerify.code === "FORBIDDEN", "Scenario 6a: HOD blocked from verifying council charter");

  const hodRatify = await transitionAcademicPolicyStatusAction(
    policyId,
    "APPROVED",
    "HOD attempting self-ratification.",
    { ratifyAsOfficial: true, effectiveFrom: "2026-06-01" }
  );
  assert(!hodRatify.success && hodRatify.code === "FORBIDDEN", "Scenario 6b: HOD blocked from ratifying policy to APPROVED");

  const hodDecision = await recordGovernanceDecisionAction({
    meetingId,
    agendaItemId: agendaRes.data!,
    policyId,
    resolutionNumber: `HOD-RES-${ts}`,
    title: "HOD Attempted Decision",
    decisionSummary: "HOD is not a designated council officer.",
    outcome: "APPROVED",
  });
  assert(!hodDecision.success && hodDecision.code === "FORBIDDEN", "Scenario 6c: Non-officer HOD blocked from recording GovernanceDecision");

  // Scenario 4: Verify charter -> full workflow succeeds
  console.log("\n--- Scenario 4: Verified Charter Enables Full Governance & Ratification Workflow ---");
  setTestSessionToken(principalTok.token);
  const verifyRes = await updateCouncilConfigAction(unverifiedCouncil.id, {
    isVerifiedCharter: true,
    votingRule: "MAJORITY",
    quorumRequired: 1,
    justification: "Verified institutional charter for Scenario 4 test.",
  });
  assert(verifyRes.success, "Scenario 4a: Principal verifies council charter (isVerifiedCharter = true, quorum = 1)");

  const officialDecisionRes = await recordGovernanceDecisionAction({
    meetingId,
    agendaItemId: agendaRes.data!,
    policyId,
    resolutionNumber: `VER-RES-${ts}`,
    title: "Verified Council Resolution",
    decisionSummary: "Approved under verified council charter with quorum met.",
    outcome: "APPROVED",
    effectiveDate: "2026-06-01",
    votesFor: 1,
    votesAgainst: 0,
    votesAbstain: 0,
  });
  assert(
    officialDecisionRes.success && officialDecisionRes.data?.isLocked === true,
    "Scenario 4b: Formal locked GovernanceDecision recorded once charter is verified"
  );

  const ratifySuccess = await transitionAcademicPolicyStatusAction(
    policyId,
    "APPROVED",
    "Official ratification backed by verified council resolution.",
    {
      ratifyAsOfficial: true,
      governanceDecisionId: officialDecisionRes.data!.id,
      effectiveFrom: "2026-06-01",
    }
  );
  assert(
    ratifySuccess.success &&
      ratifySuccess.data?.status === "APPROVED" &&
      ratifySuccess.data?.isPrototype === false &&
      ratifySuccess.data?.resolutionReference === `VER-RES-${ts}`,
    "Scenario 4c: Policy officially ratified to APPROVED with isPrototype = false"
  );

  // Scenario 7: Locked GovernanceDecision cannot be unlocked, updated, or deleted
  console.log("\n--- Scenario 7: Locked GovernanceDecision Database Trigger Enforcement ---");
  let unlockBlocked = false;
  try {
    await prisma.governanceDecision.update({
      where: { id: officialDecisionRes.data!.id },
      data: { isLocked: false },
    });
  } catch {
    unlockBlocked = true;
  }
  assert(unlockBlocked, "Scenario 7a: SQLite trigger blocks unlocking GovernanceDecision (isLocked -> false)");

  let decisionUpdateBlocked = false;
  try {
    await prisma.governanceDecision.update({
      where: { id: officialDecisionRes.data!.id },
      data: { decisionSummary: "TAMPERED" },
    });
  } catch {
    decisionUpdateBlocked = true;
  }
  assert(decisionUpdateBlocked, "Scenario 7b: SQLite trigger blocks UPDATE on locked GovernanceDecision");

  let decisionDeleteBlocked = false;
  try {
    await prisma.governanceDecision.delete({
      where: { id: officialDecisionRes.data!.id },
    });
  } catch {
    decisionDeleteBlocked = true;
  }
  assert(decisionDeleteBlocked, "Scenario 7c: SQLite trigger blocks DELETE on locked GovernanceDecision");

  // Scenario 8: Audit records append-only enforcement + trigger presence on both isolated DBs
  console.log("\n--- Scenario 8: Append-Only Audit Triggers on Both Isolated DBs ---");
  let policyAuditUpdateBlocked = false;
  try {
    await prisma.academicPolicyAudit.updateMany({ where: { policyId }, data: { notes: "TAMPERED" } });
  } catch {
    policyAuditUpdateBlocked = true;
  }
  assert(policyAuditUpdateBlocked, "Scenario 8a: SQLite trigger blocks UPDATE on AcademicPolicyAudit");

  let policyAuditDeleteBlocked = false;
  try {
    await prisma.academicPolicyAudit.deleteMany({ where: { policyId } });
  } catch {
    policyAuditDeleteBlocked = true;
  }
  assert(policyAuditDeleteBlocked, "Scenario 8b: SQLite trigger blocks DELETE on AcademicPolicyAudit");

  let govAuditUpdateBlocked = false;
  try {
    await prisma.governanceAuditLog.updateMany({
      where: { entityId: officialDecisionRes.data!.id },
      data: { justification: "TAMPERED" },
    });
  } catch {
    govAuditUpdateBlocked = true;
  }
  assert(govAuditUpdateBlocked, "Scenario 8c: SQLite trigger blocks UPDATE on GovernanceAuditLog");

  let govAuditDeleteBlocked = false;
  try {
    await prisma.governanceAuditLog.deleteMany({
      where: { entityId: officialDecisionRes.data!.id },
    });
  } catch {
    govAuditDeleteBlocked = true;
  }
  assert(govAuditDeleteBlocked, "Scenario 8d: SQLite trigger blocks DELETE on GovernanceAuditLog");

  const expectedTriggers: Array<[string, string]> = [
    ["trig_prevent_update_division_lifecycle_audit", "AssessmentDivisionLifecycleAudit"],
    ["trig_prevent_delete_division_lifecycle_audit", "AssessmentDivisionLifecycleAudit"],
    ["trig_prevent_update_assessment_revision_audit", "AssessmentRevisionAudit"],
    ["trig_prevent_delete_assessment_revision_audit", "AssessmentRevisionAudit"],
    ["trig_prevent_update_academic_policy_audit", "AcademicPolicyAudit"],
    ["trig_prevent_delete_academic_policy_audit", "AcademicPolicyAudit"],
    ["trig_prevent_update_governance_audit_log", "GovernanceAuditLog"],
    ["trig_prevent_delete_governance_audit_log", "GovernanceAuditLog"],
    ["trig_prevent_update_locked_governance_decision", "GovernanceDecision"],
    ["trig_prevent_delete_locked_governance_decision", "GovernanceDecision"],
    ["trig_prevent_update_academic_master_audit", "AcademicMasterAudit"],
    ["trig_prevent_delete_academic_master_audit", "AcademicMasterAudit"],
  ];

  // Verify legitimate INSERTs are not blocked by triggers
  const insertedPolicyAudits = await prisma.academicPolicyAudit.count({ where: { policyId } });
  const insertedGovAudits = await prisma.governanceAuditLog.count({
    where: { entityId: officialDecisionRes.data!.id },
  });
  assert(
    insertedPolicyAudits > 0 && insertedGovAudits > 0,
    "Scenario 8e-insert: Triggers allow legitimate INSERT operations on AcademicPolicyAudit and GovernanceAuditLog"
  );

  for (const dbPath of [
    "G:/rpihm-campusos/prisma/isolated_dev.db",
    "G:/rpihm-campusos/prisma/isolated_test.db",
  ]) {
    const p = new PrismaClient({ datasources: { db: { url: `file:${dbPath}` } } });
    const rows = (await p.$queryRawUnsafe(
      "SELECT name, tbl_name FROM sqlite_master WHERE type = 'trigger' ORDER BY name;"
    )) as Array<{ name: string; tbl_name: string }>;
    await p.$disconnect();

    const triggerMap = new Map(rows.map((r) => [r.name, r.tbl_name]));
    const missingOrMismatched = expectedTriggers.filter(
      ([name, tbl]) => triggerMap.get(name) !== tbl
    );
    assert(
      missingOrMismatched.length === 0,
      `Scenario 8e: ${path.basename(dbPath)} has all ${expectedTriggers.length} expected append-only/immutability triggers on their exact target tables`
    );
  }

  // Scenario 9: Official compilation fails closed when no ratified policy exists
  console.log("\n--- Scenario 9: Fail-Closed Official Compilation ---");
  const blockedCompile = await compileSessionResultsAction({
    examSessionId: "missing-session-corr",
    semesterId: "missing-sem-corr",
    policy: DEFAULT_COMPILATION_POLICY,
    allowProvisionalUnapproved: false,
  });
  assert(
    !blockedCompile.success && blockedCompile.code === "POLICY_UNCONFIGURED",
    "Scenario 9: compileSessionResultsAction with allowProvisionalUnapproved: false returns POLICY_UNCONFIGURED"
  );

  // Operational DB & Backup invariance
  const finalDevHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const finalBakHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");
  assert(initialDevHash === finalDevHash, "Operational prisma/dev.db remains 100% invariant");
  assert(initialBakHash === finalBakHash, "Immutable backup remains 100% invariant");
}

runCorrectionTests()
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
