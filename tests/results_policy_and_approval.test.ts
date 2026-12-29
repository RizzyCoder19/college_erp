import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execSync } from "node:child_process";

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "campusos-results-"));
const dbPath = path.join(tempRoot, "test.db");
const dbUrl = `file:${dbPath.replace(/\\/g, "/")}`;
process.env.DATABASE_URL = dbUrl;
process.env.APP_ENV = "test";
process.env.SESSION_SECRET = "test-session-secret-for-results-policy-test-12345";

execSync("npx prisma migrate deploy", {
  cwd: process.cwd(),
  env: { ...process.env, DATABASE_URL: dbUrl },
  stdio: "pipe",
});

const uid = (p: string) => `${p}_${crypto.randomBytes(4).toString("hex")}`;

const PROVISIONAL_SCALE = [
  { minPercentage: 0, maxPercentage: 40, letterGrade: "F", gradePoint: 0 },
  { minPercentage: 40, maxPercentage: 45, letterGrade: "P", gradePoint: 4 },
  { minPercentage: 45, maxPercentage: 50, letterGrade: "C", gradePoint: 5 },
  { minPercentage: 50, maxPercentage: 55, letterGrade: "B", gradePoint: 6 },
  { minPercentage: 55, maxPercentage: 60, letterGrade: "B+", gradePoint: 7 },
  { minPercentage: 60, maxPercentage: 70, letterGrade: "A", gradePoint: 8 },
  { minPercentage: 70, maxPercentage: 80, letterGrade: "A+", gradePoint: 9 },
  { minPercentage: 80, maxPercentage: 100, letterGrade: "O", gradePoint: 10 },
];

async function main() {
  const { default: prisma } = await import("../src/lib/db");
  const { hashPassword } = await import("../src/lib/auth/password");
  const { createSession } = await import("../src/lib/auth/session");
  const { setTestSessionToken } = await import("../src/lib/auth/guards");
  const {
    computeCBCSGrade,
    validatePolicyConfiguration,
    ResultCompilationService,
  } = await import("../src/lib/services/resultCompilationService");
  const { PolicyRepository } = await import("../src/lib/dal/policyRepository");
  const {
    compileSessionResultsAction,
    approveSessionResultsAction,
    publishSessionResultsAction,
    submitDivisionMarksAction,
  } = await import("../src/lib/actions/examinations");

  try {
    // 1. Grade scale boundary & default scale tests
    assert.deepEqual(computeCBCSGrade(39.99, PROVISIONAL_SCALE), { gradePoint: 0, letterGrade: "F" });
    assert.deepEqual(computeCBCSGrade(40, PROVISIONAL_SCALE), { gradePoint: 4, letterGrade: "P" });
    assert.deepEqual(computeCBCSGrade(44.99, PROVISIONAL_SCALE), { gradePoint: 4, letterGrade: "P" });
    assert.deepEqual(computeCBCSGrade(45, PROVISIONAL_SCALE), { gradePoint: 5, letterGrade: "C" });
    assert.deepEqual(computeCBCSGrade(80, PROVISIONAL_SCALE), { gradePoint: 10, letterGrade: "O" });
    // Default scale without gradeScale still returns D for 40-44.99
    assert.deepEqual(computeCBCSGrade(40), { gradePoint: 4, letterGrade: "D" });
    assert.deepEqual(computeCBCSGrade(44.99), { gradePoint: 4, letterGrade: "D" });

    // Grade scale validation rejects gaps, overlaps, and incomplete ranges
    const baseCfg = {
      separatePassingHeads: true,
      componentWeightsEnabled: false,
      atktMaxFailedSubjects: 2,
      publicationAuthorityRole: "SYSTEM_ADMIN",
      cumulativeCgpaEnabled: true,
      graceMarksRule: "NONE" as const,
      graceMarksParam: 0,
      policyVersion: "TEST-V1",
    };
    assert.equal(validatePolicyConfiguration({ ...baseCfg, gradeScale: PROVISIONAL_SCALE }).isValid, true);
    assert.equal(validatePolicyConfiguration({
      ...baseCfg,
      gradeScale: [
        { minPercentage: 0, maxPercentage: 39, letterGrade: "F", gradePoint: 0 },
        { minPercentage: 40, maxPercentage: 100, letterGrade: "P", gradePoint: 4 },
      ],
    }).isValid, false, "Gap 39-40 must be rejected");
    assert.equal(validatePolicyConfiguration({
      ...baseCfg,
      gradeScale: [
        { minPercentage: 0, maxPercentage: 45, letterGrade: "F", gradePoint: 0 },
        { minPercentage: 40, maxPercentage: 100, letterGrade: "P", gradePoint: 4 },
      ],
    }).isValid, false, "Overlap 40-45 must be rejected");

    // 2. Seed institutional structure: BSCIT (HOD in-scope) + BSCHM (HOD out-of-scope)
    const ayId = uid("ay");
    const deptIt = uid("dept_it");
    const deptHs = uid("dept_hs");
    const progIt = uid("prog_it");
    const progHs = uid("prog_hs");
    const semIt = uid("sem_it");
    const semHs = uid("sem_hs");
    const divIt = uid("div_it");
    const divHs = uid("div_hs");
    const subIt = uid("sub_it");
    const subHs = uid("sub_hs");
    const staffIt = uid("staff_it");
    const staffOther = uid("staff_other");

    await prisma.academicYear.create({
      data: { id: ayId, code: "2026-27", name: "AY 2026-27", startDate: new Date("2026-06-01Z"), endDate: new Date("2027-05-31Z"), isCurrent: true, status: "ACTIVE" },
    });
    await prisma.department.createMany({
      data: [{ id: deptIt, code: "IT", name: "IT" }, { id: deptHs, code: "HS", name: "HS" }],
    });
    await prisma.programme.createMany({
      data: [
        { id: progIt, code: "BSCIT", name: "BSc IT", degreeLevel: "UNDERGRADUATE", departmentId: deptIt },
        { id: progHs, code: "BSCHM", name: "BSc HS", degreeLevel: "UNDERGRADUATE", departmentId: deptHs },
      ],
    });
    await prisma.semester.createMany({
      data: [
        { id: semIt, programmeId: progIt, semesterNumber: 1, termType: "ODD" },
        { id: semHs, programmeId: progHs, semesterNumber: 1, termType: "ODD" },
      ],
    });
    await prisma.division.createMany({
      data: [
        { id: divIt, semesterId: semIt, name: "A", maxCapacity: 30 },
        { id: divHs, semesterId: semHs, name: "A", maxCapacity: 30 },
      ],
    });
    await prisma.subject.createMany({
      data: [
        { id: subIt, semesterId: semIt, code: "IT-101", title: "IT Core" },
        { id: subHs, semesterId: semHs, code: "HS-101", title: "HS Core" },
      ],
    });
    await prisma.staff.createMany({
      data: [
        { id: staffIt, employeeId: "F-IT", fullName: "IT Faculty", email: "fit@example.invalid", phone: "9800000010", designation: "Lecturer", category: "TEACHING", departmentId: deptIt, dateOfJoining: new Date("2025-01-01Z") },
        { id: staffOther, employeeId: "F-OTH", fullName: "Other Faculty", email: "foth@example.invalid", phone: "9800000011", designation: "Lecturer", category: "TEACHING", departmentId: deptHs, dateOfJoining: new Date("2025-01-01Z") },
      ],
    });
    await prisma.teachingAssignment.create({
      data: { id: uid("ta"), academicYearId: ayId, staffId: staffIt, subjectId: subIt, divisionId: divIt, weeklyHours: 4 },
    });

    const stuPass = await prisma.student.create({
      data: { id: uid("s1"), rollNumber: "IT-01", prn: "PRN-IT-01", fullName: "Pass Student", email: "s1@example.invalid", phone: "9800000021", dob: new Date("2005-01-01Z") },
    });
    const stuFailInternal = await prisma.student.create({
      data: { id: uid("s2"), rollNumber: "IT-02", prn: "PRN-IT-02", fullName: "Fail Internal Student", email: "s2@example.invalid", phone: "9800000022", dob: new Date("2005-01-02Z") },
    });
    const enr1Id = uid("e1");
    const enr2Id = uid("e2");
    await prisma.enrolment.createMany({
      data: [
        { id: enr1Id, studentId: stuPass.id, academicYearId: ayId, programmeId: progIt, semesterId: semIt, divisionId: divIt, status: "ENROLLED" },
        { id: enr2Id, studentId: stuFailInternal.id, academicYearId: ayId, programmeId: progIt, semesterId: semIt, divisionId: divIt, status: "ENROLLED" },
      ],
    });

    const h = hashPassword("TestPass#123");
    const admin = await prisma.userAccount.create({
      data: { id: uid("adm"), email: "adm@example.invalid", passwordHash: h.hash, salt: h.salt, fullName: "Principal", role: "SYSTEM_ADMIN" },
    });
    const hod = await prisma.userAccount.create({
      data: { id: uid("hod"), email: "hod@example.invalid", passwordHash: h.hash, salt: h.salt, fullName: "HOD", role: "ACADEMIC_ADMIN" },
    });
    const facWrong = await prisma.userAccount.create({
      data: { id: uid("fw"), email: "fw@example.invalid", passwordHash: h.hash, salt: h.salt, fullName: "Other Faculty", role: "FACULTY_MEMBER", staffId: staffOther },
    });
    const stuUser = await prisma.userAccount.create({
      data: { id: uid("su"), email: "su@example.invalid", passwordHash: h.hash, salt: h.salt, fullName: "Student", role: "STUDENT_VIEWER", studentId: stuPass.id },
    });

    const adminTok = (await createSession(admin.id)).token;
    const hodTok = (await createSession(hod.id)).token;
    const facWrongTok = (await createSession(facWrong.id)).token;
    const stuTok = (await createSession(stuUser.id)).token;

    const exSess = await prisma.examSession.create({
      data: { id: uid("es"), academicYearId: ayId, name: "Mid 2026", sessionCode: "M26", sessionType: "REGULAR", startDate: new Date("2026-10-01Z"), endDate: new Date("2026-10-15Z"), status: "ACTIVE" },
    });
    const cmpIa = await prisma.assessmentComponent.create({
      data: { id: uid("ia"), examSessionId: exSess.id, subjectId: subIt, name: "IA", componentType: "INTERNAL_IA", maxMarks: 40, minPassingMarks: 16 },
    });
    const cmpEe = await prisma.assessmentComponent.create({
      data: { id: uid("ee"), examSessionId: exSess.id, subjectId: subIt, name: "SEE", componentType: "THEORY_SEE", maxMarks: 60, minPassingMarks: 24 },
    });

    // Approved division batches
    await prisma.assessmentDivisionSubmission.createMany({
      data: [
        { id: uid("sub1"), componentId: cmpIa.id, divisionId: divIt, status: "APPROVED" },
        { id: uid("sub2"), componentId: cmpEe.id, divisionId: divIt, status: "APPROVED" },
      ],
    });
    // stuPass: 18/40 + 24/60 = 42/100 -> PASS (P, 4)
    // stuFailInternal: 15/40 (37.5% < 40%) + 50/60 = 65/100 -> FAIL (F, 0) due to separate 40% internal rule!
    await prisma.studentAssessmentEntry.createMany({
      data: [
        { id: uid("m1"), componentId: cmpIa.id, studentId: stuPass.id, enrolmentId: enr1Id, marksObtained: 18, entryStatus: "ENTERED", enteredById: admin.id },
        { id: uid("m2"), componentId: cmpEe.id, studentId: stuPass.id, enrolmentId: enr1Id, marksObtained: 24, entryStatus: "ENTERED", enteredById: admin.id },
        { id: uid("m3"), componentId: cmpIa.id, studentId: stuFailInternal.id, enrolmentId: enr2Id, marksObtained: 15, entryStatus: "ENTERED", enteredById: admin.id },
        { id: uid("m4"), componentId: cmpEe.id, studentId: stuFailInternal.id, enrolmentId: enr2Id, marksObtained: 50, entryStatus: "ENTERED", enteredById: admin.id },
      ],
    });

    // 3. Official compilation & approval blocked without approved policy
    setTestSessionToken(hodTok);
    const noPolCompile = await compileSessionResultsAction({ examSessionId: exSess.id, semesterId: semIt, policy: { ...baseCfg, gradeScale: PROVISIONAL_SCALE } });
    assert.equal(noPolCompile.code, "POLICY_UNCONFIGURED");
    const noPolApprove = await approveSessionResultsAction(exSess.id, semIt);
    assert.equal(noPolApprove.code, "POLICY_UNCONFIGURED");

    // 4. Create APPROVED policy with PROVISIONAL_SCALE and verify immutability
    const pol = await prisma.academicPolicy.create({
      data: {
        id: uid("pol"),
        code: "EXAM-POL-TEST",
        category: "EXAMINATION_COMPILATION",
        academicYearId: ayId,
        title: "Provisional Policy",
        version: 1,
        status: "APPROVED",
        isPrototype: false,
        configJson: JSON.stringify({ ...baseCfg, gradeScale: PROVISIONAL_SCALE }),
        proposedById: admin.id,
        ratifiedById: admin.id,
        ratifiedAt: new Date(),
      },
    });
    const editApproved = await PolicyRepository.updateDraftPolicy(pol.id, { title: "Tampered" }, admin as never);
    assert.equal(editApproved.code, "POLICY_IMMUTABLE", "Approved policy cannot be edited");

    // 5. Security boundaries: wrong faculty, wrong programme HOD, student/faculty approval
    setTestSessionToken(facWrongTok);
    const wrongFacSubmit = await submitDivisionMarksAction({ componentId: cmpIa.id, divisionId: divIt, entries: [], expectedVersion: 1, idempotencyKey: "wrong-fac-key" });
    assert.equal(wrongFacSubmit.success, false, "Wrong faculty cannot submit marks");
    assert.equal((await approveSessionResultsAction(exSess.id, semIt)).code, "FORBIDDEN");

    setTestSessionToken(stuTok);
    assert.equal((await approveSessionResultsAction(exSess.id, semIt)).code, "FORBIDDEN");
    assert.equal((await publishSessionResultsAction(exSess.id, semIt)).code, "FORBIDDEN");

    setTestSessionToken(hodTok);
    assert.equal((await compileSessionResultsAction({ examSessionId: exSess.id, semesterId: semHs, policy: baseCfg })).code, "FORBIDDEN", "HOD cannot compile out-of-scope programme");
    assert.equal((await approveSessionResultsAction(exSess.id, semHs)).code, "FORBIDDEN", "HOD cannot approve out-of-scope programme");

    // 6. Official compile + separate 40% pass rule + HOD approves + HOD blocked from publishing + Principal publishes
    const compiled = await compileSessionResultsAction({ examSessionId: exSess.id, semesterId: semIt, policy: baseCfg });
    assert.equal(compiled.success, true);

    const summaries = await prisma.examResultSummary.findMany({ where: { examSessionId: exSess.id, semesterId: semIt }, include: { subjectResults: true } });
    const passSum = summaries.find((s) => s.studentId === stuPass.id)!;
    const failSum = summaries.find((s) => s.studentId === stuFailInternal.id)!;
    assert.equal(passSum.resultStatus, "PASSED");
    assert.equal(passSum.subjectResults[0].letterGrade, "P");
    assert.equal(passSum.subjectResults[0].gradePoint, 4);
    assert.equal(failSum.resultStatus, "ATKT", "15/40 internal fails separate 40% head rule despite 65% total");
    assert.equal(failSum.subjectResults[0].letterGrade, "F");
    assert.equal(failSum.subjectResults[0].gradePoint, 0);

    const hodApprove = await approveSessionResultsAction(exSess.id, semIt);
    assert.equal(hodApprove.success, true);
    const hodPublish = await publishSessionResultsAction(exSess.id, semIt);
    assert.equal(hodPublish.code, "FORBIDDEN", "HOD cannot publish when publicationAuthorityRole=SYSTEM_ADMIN");

    setTestSessionToken(adminTok);
    const prinPublish = await publishSessionResultsAction(exSess.id, semIt);
    assert.equal(prinPublish.success, true);

    // 7. Superseding policy later does NOT mutate published results
    await prisma.academicPolicy.update({ where: { id: pol.id }, data: { status: "SUPERSEDED" } });
    await prisma.academicPolicy.create({
      data: {
        id: uid("pol2"),
        code: "EXAM-POL-TEST",
        category: "EXAMINATION_COMPILATION",
        academicYearId: ayId,
        title: "New Policy v2",
        version: 2,
        status: "APPROVED",
        isPrototype: false,
        configJson: JSON.stringify(baseCfg), // default scale (D instead of P)
        proposedById: admin.id,
        ratifiedById: admin.id,
        ratifiedAt: new Date(),
      },
    });
    const afterSummary = await prisma.examResultSummary.findUnique({ where: { id: passSum.id }, include: { subjectResults: true } });
    assert.equal(afterSummary?.approvalStatus, "PUBLISHED");
    assert.equal(afterSummary?.subjectResults[0].letterGrade, "P", "Published result must not change when policy changes");

    void ResultCompilationService;
    console.log("RESULTS_POLICY_AND_APPROVAL_TESTS=PASS");
  } finally {
    await prisma.$disconnect();
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
