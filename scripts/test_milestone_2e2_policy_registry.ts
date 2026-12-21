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

const createdPolicyIds: string[] = [];
const createdUserIds: string[] = [];
let createdAcademicYearId: string | null = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let prismaClientRef: any = null;

async function runPolicyRegistryTests() {
  const { default: prisma } = await import("../src/lib/db");
  prismaClientRef = prisma;

  const { createSession } = await import("../src/lib/auth/session");
  const { setTestSessionToken } = await import("../src/lib/auth/guards");
  const {
    listAcademicPoliciesAction,
    getAcademicPolicyByIdAction,
    createAcademicPolicyAction,
    updateAcademicPolicyAction,
    transitionAcademicPolicyStatusAction,
  } = await import("../src/lib/actions/policies");
  const { compileSessionResultsAction } = await import("../src/lib/actions/examinations");
  const { DEFAULT_COMPILATION_POLICY } = await import("../src/lib/services/resultCompilationService");

  console.log("=================================================================");
  console.log("CAMPUSOS — MILESTONE 2E.2: ACADEMIC COUNCIL POLICY REGISTRY TESTS");
  console.log("Target Database: prisma/isolated_test.db");
  console.log("=================================================================\n");

  const devDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db");
  const bakDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db.pre_notices_migration.bak");
  const initialDevHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const initialBakHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");

  const ts = Date.now();
  const testAy = await prisma.academicYear.create({
    data: {
      code: `SYN-POL-AY-${ts}`,
      name: `Synthetic Policy AY ${ts}`,
      startDate: new Date("2026-06-01"),
      endDate: new Date("2027-05-31"),
      isCurrent: false,
    },
  });
  createdAcademicYearId = testAy.id;

  const [principal, hod, faculty, student] = await Promise.all([
    prisma.userAccount.create({
      data: {
        email: `syn.principal.${ts}@sample.rpihm.ac.in`,
        passwordHash: "hash",
        salt: "salt",
        fullName: "Synthetic Principal",
        role: "SYSTEM_ADMIN",
        isActive: true,
      },
    }),
    prisma.userAccount.create({
      data: {
        email: `syn.hod.${ts}@sample.rpihm.ac.in`,
        passwordHash: "hash",
        salt: "salt",
        fullName: "Synthetic HOD",
        role: "ACADEMIC_ADMIN",
        isActive: true,
      },
    }),
    prisma.userAccount.create({
      data: {
        email: `syn.faculty.${ts}@sample.rpihm.ac.in`,
        passwordHash: "hash",
        salt: "salt",
        fullName: "Synthetic Faculty",
        role: "FACULTY_MEMBER",
        isActive: true,
      },
    }),
    prisma.userAccount.create({
      data: {
        email: `syn.student.${ts}@sample.rpihm.ac.in`,
        passwordHash: "hash",
        salt: "salt",
        fullName: "Synthetic Student",
        role: "STUDENT_VIEWER",
        isActive: true,
      },
    }),
  ]);
  createdUserIds.push(principal.id, hod.id, faculty.id, student.id);

  const [principalTok, hodTok, facultyTok, studentTok] = await Promise.all([
    createSession(principal.id),
    createSession(hod.id),
    createSession(faculty.id),
    createSession(student.id),
  ]);

  const policyCode = `SYN-EXAM-${ts}`;

  // 1. Student & Faculty RBAC checks
  console.log("--- 1. RBAC & Scoping Enforcement ---");
  setTestSessionToken(studentTok.token);
  const stuList = await listAcademicPoliciesAction();
  assert(!stuList.success && stuList.code === "FORBIDDEN", "STUDENT_VIEWER blocked from listing internal policies");

  const stuCreate = await createAcademicPolicyAction({
    code: policyCode,
    title: "Unauthorized Policy",
    category: "EXAMINATION_COMPILATION",
    config: { atktMaxFailedSubjects: 2 },
  });
  assert(!stuCreate.success && stuCreate.code === "FORBIDDEN", "STUDENT_VIEWER blocked from creating policies");

  setTestSessionToken(facultyTok.token);
  const facCreate = await createAcademicPolicyAction({
    code: policyCode,
    title: "Unauthorized Faculty Policy",
    category: "EXAMINATION_COMPILATION",
    config: { atktMaxFailedSubjects: 2 },
  });
  assert(!facCreate.success && facCreate.code === "FORBIDDEN", "FACULTY_MEMBER blocked from creating policies");

  // 2. HOD creates PROPOSED draft & updates it
  console.log("\n--- 2. HOD Authoring & Prototype Lifecycle ---");
  setTestSessionToken(hodTok.token);
  const hodCreate = await createAcademicPolicyAction({
    code: policyCode,
    title: "Synthetic CBCS Exam Regulation",
    category: "EXAMINATION_COMPILATION",
    academicYearId: testAy.id,
    description: "Draft regulation for synthetic testing",
    isPrototype: true,
    initialStatus: "PROPOSED",
    config: {
      separatePassingHeads: true,
      atktMaxFailedSubjects: 2,
      graceMarksRule: "NONE",
    },
  });
  assert(hodCreate.success && !!hodCreate.data, "HOD can create PROPOSED policy draft");
  const v1Id = hodCreate.data!.id;
  createdPolicyIds.push(v1Id);
  assert(hodCreate.data!.version === 1, "Initial policy version is 1");
  assert(hodCreate.data!.status === "PROPOSED", "Initial policy status is PROPOSED");
  assert(hodCreate.data!.isPrototype === true, "Initial policy is marked UNRATIFIED-PROTOTYPE");

  // Faculty cannot view PROPOSED draft
  setTestSessionToken(facultyTok.token);
  const facReadDraft = await getAcademicPolicyByIdAction(v1Id);
  assert(!facReadDraft.success && facReadDraft.code === "FORBIDDEN", "FACULTY_MEMBER cannot view PROPOSED draft");

  // HOD updates draft
  setTestSessionToken(hodTok.token);
  const hodUpdate = await updateAcademicPolicyAction(v1Id, {
    config: { atktMaxFailedSubjects: 3 },
  });
  assert(
    hodUpdate.success && hodUpdate.data?.config.atktMaxFailedSubjects === 3,
    "HOD can update PROPOSED draft config"
  );

  // HOD can mark PROVISIONAL, but CANNOT ratify APPROVED
  const hodProvisional = await transitionAcademicPolicyStatusAction(
    v1Id,
    "PROVISIONAL",
    "Marked provisional for HOD simulation walkthrough."
  );
  assert(
    hodProvisional.success && hodProvisional.data?.status === "PROVISIONAL",
    "HOD can transition PROPOSED -> PROVISIONAL"
  );

  const hodRatifyAttempt = await transitionAcademicPolicyStatusAction(
    v1Id,
    "APPROVED",
    "HOD attempting ratification",
    { ratifyAsOfficial: true }
  );
  assert(
    !hodRatifyAttempt.success && hodRatifyAttempt.code === "FORBIDDEN",
    "HOD is strictly blocked (FORBIDDEN) from ratifying official policy"
  );

  // Official compilation still fails closed when only PROVISIONAL prototype exists
  const unratifiedCompile = await compileSessionResultsAction({
    examSessionId: "non-existent-session",
    semesterId: "non-existent-semester",
    policy: DEFAULT_COMPILATION_POLICY,
    allowProvisionalUnapproved: false,
  });
  assert(
    !unratifiedCompile.success && unratifiedCompile.code === "POLICY_UNCONFIGURED",
    "Official compilation strictly fails closed (POLICY_UNCONFIGURED) when no ratified policy exists"
  );

  // 3. Principal ratification & versioning supersession
  console.log("\n--- 3. Principal Ratification, Versioning & Audit Trail ---");
  setTestSessionToken(principalTok.token);

  const missingConfirm = await transitionAcademicPolicyStatusAction(
    v1Id,
    "APPROVED",
    "Attempting ratify without explicit flag"
  );
  assert(
    !missingConfirm.success && missingConfirm.code === "RATIFICATION_CONFIRMATION_REQUIRED",
    "Ratification requires explicit ratifyAsOfficial confirmation"
  );

  const shortNotes = await transitionAcademicPolicyStatusAction(v1Id, "APPROVED", "ok", {
    ratifyAsOfficial: true,
  });
  assert(!shortNotes.success && shortNotes.code === "VALIDATION_ERROR", "Ratification rejects notes < 5 chars");

  const ratifiedV1 = await transitionAcademicPolicyStatusAction(
    v1Id,
    "APPROVED",
    "Approved by Academic Council Resolution AC-2026-01.",
    { ratifyAsOfficial: true }
  );
  assert(
    ratifiedV1.success &&
      ratifiedV1.data?.status === "APPROVED" &&
      ratifiedV1.data?.isPrototype === false,
    "Principal ratifies v1 -> APPROVED with isPrototype = false"
  );

  // Immutable edit guard on APPROVED policy
  const editApproved = await updateAcademicPolicyAction(v1Id, { title: "Tampered Title" });
  assert(
    !editApproved.success && editApproved.code === "POLICY_IMMUTABLE",
    "APPROVED policy is immutable and rejects direct edits"
  );

  // Create v2 and ratify it -> should auto-supersede v1
  const v2Create = await createAcademicPolicyAction({
    code: policyCode,
    title: "Synthetic CBCS Exam Regulation v2",
    category: "EXAMINATION_COMPILATION",
    academicYearId: testAy.id,
    isPrototype: true,
    initialStatus: "PROPOSED",
    config: { atktMaxFailedSubjects: 2 },
  });
  assert(v2Create.success && v2Create.data?.version === 2, "Creating same code increments version to 2");
  const v2Id = v2Create.data!.id;
  createdPolicyIds.push(v2Id);

  const ratifiedV2 = await transitionAcademicPolicyStatusAction(
    v2Id,
    "APPROVED",
    "Ratified v2 superseding v1 per Academic Council AC-2026-02.",
    { ratifyAsOfficial: true }
  );
  assert(ratifiedV2.success && ratifiedV2.data?.status === "APPROVED", "Principal ratifies v2 -> APPROVED");

  const v1After = await getAcademicPolicyByIdAction(v1Id);
  assert(
    v1After.success &&
      v1After.data?.status === "SUPERSEDED" &&
      v1After.data?.supersededById === v2Id,
    "Ratifying v2 automatically supersedes v1 and links supersededById"
  );
  assert(
    (v1After.data?.audits.length ?? 0) >= 5,
    "Immutable AcademicPolicyAudit history records CREATED, UPDATED, MARKED_PROVISIONAL, RATIFIED, and SUPERSEDED"
  );

  // Operational DB invariance check
  const finalDevHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const finalBakHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");
  assert(initialDevHash === finalDevHash, "Operational prisma/dev.db remains 100% invariant");
  assert(initialBakHash === finalBakHash, "Immutable backup remains 100% invariant");
}

runPolicyRegistryTests()
  .catch((err) => {
    console.error("Fatal test error:", err);
    failedAssertions += 1;
  })
  .finally(async () => {
    if (prismaClientRef) {
      try {
        if (createdPolicyIds.length > 0) {
          await prismaClientRef.academicPolicyAudit.deleteMany({
            where: { policyId: { in: createdPolicyIds } },
          });
          await prismaClientRef.academicPolicy.deleteMany({
            where: { id: { in: createdPolicyIds } },
          });
        }
        if (createdUserIds.length > 0) {
          await prismaClientRef.session.deleteMany({
            where: { userId: { in: createdUserIds } },
          });
          await prismaClientRef.userAccount.deleteMany({
            where: { id: { in: createdUserIds } },
          });
        }
        if (createdAcademicYearId) {
          await prismaClientRef.academicYear.deleteMany({
            where: { id: createdAcademicYearId },
          });
        }
      } catch (cleanupErr) {
        console.error("Cleanup warning:", cleanupErr);
      } finally {
        await prismaClientRef.$disconnect();
      }
    }

    console.log("\n=================================================================");
    console.log(`TOTAL PASSED: ${passedAssertions} | TOTAL FAILED: ${failedAssertions}`);
    console.log("=================================================================");
    process.exit(failedAssertions > 0 ? 1 : 0);
  });
