import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execSync } from "node:child_process";

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "campusos-stulogin-"));
const dbPath = path.join(tempRoot, "test.db");
const dbUrl = `file:${dbPath.replace(/\\/g, "/")}`;
process.env.DATABASE_URL = dbUrl;
process.env.APP_ENV = "test";
process.env.SESSION_SECRET = "test-session-secret-for-student-login-test-12345";

execSync("npx prisma migrate deploy", {
  cwd: process.cwd(),
  env: { ...process.env, DATABASE_URL: dbUrl },
  stdio: "pipe",
});

const uid = (p: string) => `${p}_${crypto.randomBytes(4).toString("hex")}`;

async function main() {
  const { default: prisma } = await import("../src/lib/db");
  const { hashPassword, verifyPassword } = await import("../src/lib/auth/password");
  const { createSession } = await import("../src/lib/auth/session");
  const { setTestSessionToken } = await import("../src/lib/auth/guards");
  const {
    getStudentLoginStatusAction,
    provisionStudentLoginAction,
    resetStudentLoginPasswordAction,
    setStudentLoginActiveAction,
  } = await import("../src/lib/actions/auth");
  const { getStudentDossierAction } = await import("../src/lib/actions/students");

  try {
    const ayId = uid("ay");
    const deptItId = uid("dept_it");
    const deptHsId = uid("dept_hs");
    const progInScopeId = uid("prog_it");
    const progOutScopeId = uid("prog_hs");
    const semInId = uid("sem_it");
    const semOutId = uid("sem_hs");
    const divInId = uid("div_it");
    const divOutId = uid("div_hs");
    const staffId = uid("staff");

    await prisma.academicYear.create({
      data: { id: ayId, code: "2026-27", name: "AY 2026-27", startDate: new Date("2026-06-01Z"), endDate: new Date("2027-05-31Z"), isCurrent: true, status: "ACTIVE" },
    });
    await prisma.department.createMany({
      data: [
        { id: deptItId, code: "IT", name: "IT Dept" },
        { id: deptHsId, code: "HS", name: "Hospitality Dept" },
      ],
    });
    await prisma.programme.createMany({
      data: [
        { id: progInScopeId, code: "BSCIT", name: "BSc IT", degreeLevel: "UNDERGRADUATE", departmentId: deptItId },
        { id: progOutScopeId, code: "BSCHM", name: "BSc Hospitality", degreeLevel: "UNDERGRADUATE", departmentId: deptHsId },
      ],
    });
    await prisma.semester.createMany({
      data: [
        { id: semInId, programmeId: progInScopeId, semesterNumber: 1, termType: "ODD" },
        { id: semOutId, programmeId: progOutScopeId, semesterNumber: 1, termType: "ODD" },
      ],
    });
    await prisma.division.createMany({
      data: [
        { id: divInId, semesterId: semInId, name: "A", maxCapacity: 30 },
        { id: divOutId, semesterId: semOutId, name: "A", maxCapacity: 30 },
      ],
    });
    await prisma.staff.create({
      data: { id: staffId, employeeId: "FAC-1", fullName: "Unassigned Faculty", email: "fac@example.invalid", phone: "9800000001", designation: "Lecturer", category: "TEACHING", departmentId: deptItId, dateOfJoining: new Date("2025-01-01Z") },
    });

    const stuIn = await prisma.student.create({
      data: { id: uid("stu_in"), rollNumber: "IT-01", prn: "PRN-IT-01", fullName: "In Scope Student", email: "stu.in@example.invalid", phone: "9800000011", dob: new Date("2005-01-01Z") },
    });
    const stuOut = await prisma.student.create({
      data: { id: uid("stu_out"), rollNumber: "HS-01", prn: "PRN-HS-01", fullName: "Out Scope Student", email: "stu.out@example.invalid", phone: "9800000012", dob: new Date("2005-01-02Z") },
    });
    await prisma.enrolment.createMany({
      data: [
        { id: uid("enr_in"), studentId: stuIn.id, academicYearId: ayId, programmeId: progInScopeId, semesterId: semInId, divisionId: divInId, status: "ENROLLED" },
        { id: uid("enr_out"), studentId: stuOut.id, academicYearId: ayId, programmeId: progOutScopeId, semesterId: semOutId, divisionId: divOutId, status: "ENROLLED" },
      ],
    });

    const h = hashPassword("TestPass#123");
    const admin = await prisma.userAccount.create({
      data: { id: uid("adm"), email: "admin@example.invalid", passwordHash: h.hash, salt: h.salt, fullName: "Principal", role: "SYSTEM_ADMIN" },
    });
    const hod = await prisma.userAccount.create({
      data: { id: uid("hod"), email: "hod@example.invalid", passwordHash: h.hash, salt: h.salt, fullName: "IT HOD", role: "ACADEMIC_ADMIN" },
    });
    const faculty = await prisma.userAccount.create({
      data: { id: uid("fac"), email: "fac@example.invalid", passwordHash: h.hash, salt: h.salt, fullName: "Faculty", role: "FACULTY_MEMBER", staffId },
    });
    const otherStuUser = await prisma.userAccount.create({
      data: { id: uid("ostu"), email: "other.stu@example.invalid", passwordHash: h.hash, salt: h.salt, fullName: "Out Scope Student", role: "STUDENT_VIEWER", studentId: stuOut.id },
    });

    const adminTok = (await createSession(admin.id)).token;
    const hodTok = (await createSession(hod.id)).token;
    const facTok = (await createSession(faculty.id)).token;
    const otherStuTok = (await createSession(otherStuUser.id)).token;

    // 1. Unauthenticated denied
    setTestSessionToken(null);
    assert.equal((await getStudentLoginStatusAction(stuIn.id)).code, "UNAUTHORIZED");
    assert.equal((await provisionStudentLoginAction({ studentId: stuIn.id })).code, "UNAUTHORIZED");

    // 2. Faculty & Student denied on student login actions and wrong-student/wrong-faculty dossier access
    setTestSessionToken(facTok);
    assert.equal((await provisionStudentLoginAction({ studentId: stuIn.id })).code, "FORBIDDEN");
    assert.equal((await getStudentDossierAction(stuIn.id)).success, false, "Unassigned faculty cannot access student dossier");

    setTestSessionToken(otherStuTok);
    assert.equal((await provisionStudentLoginAction({ studentId: stuIn.id })).code, "FORBIDDEN");
    assert.equal((await getStudentDossierAction(stuIn.id)).success, false, "Wrong student cannot access another student's dossier");

    // 3. HOD denied for out-of-scope programme (BSCHM), allowed for own programme (BSCIT)
    setTestSessionToken(hodTok);
    assert.equal((await provisionStudentLoginAction({ studentId: stuOut.id })).code, "FORBIDDEN");
    assert.equal((await getStudentLoginStatusAction(stuOut.id)).code, "FORBIDDEN");
    assert.equal((await getStudentDossierAction(stuOut.id)).success, false, "HOD cannot access out-of-scope student dossier");

    const provRes = await provisionStudentLoginAction({ studentId: stuIn.id });
    assert.equal(provRes.success, true, "HOD can provision login for own-programme student");
    const temp1 = provRes.data!.temporaryPassword;
    assert.ok(temp1.length >= 12);

    // One account per student enforced
    const dupRes = await provisionStudentLoginAction({ studentId: stuIn.id });
    assert.equal(dupRes.success, false);
    assert.equal(dupRes.code, "CONFLICT");

    // Stored only as hash (never plaintext)
    const stuInAcct = await prisma.userAccount.findUnique({ where: { studentId: stuIn.id } });
    assert.ok(stuInAcct);
    assert.notEqual(stuInAcct.passwordHash, temp1);
    assert.equal(verifyPassword(temp1, stuInAcct.passwordHash, stuInAcct.salt), true);

    // Create an active session for stuInAcct, then reset password as Principal -> session must be revoked
    const stuSess1 = await createSession(stuInAcct.id);
    assert.equal((await prisma.session.count({ where: { userId: stuInAcct.id, revokedAt: null } })) >= 1, true);

    setTestSessionToken(adminTok);
    const resetRes = await resetStudentLoginPasswordAction(stuIn.id);
    assert.equal(resetRes.success, true);
    const temp2 = resetRes.data!.temporaryPassword;
    assert.notEqual(temp2, temp1);
    assert.equal(await prisma.session.count({ where: { userId: stuInAcct.id, revokedAt: null } }), 0, "Reset must revoke active sessions");

    // Check status never returns password
    const statusRes = await getStudentLoginStatusAction(stuIn.id);
    assert.equal(statusRes.success, true);
    assert.equal("temporaryPassword" in statusRes.data!, false);
    void stuSess1;

    // Deactivate ends active sessions
    await createSession(stuInAcct.id);
    assert.equal(await prisma.session.count({ where: { userId: stuInAcct.id, revokedAt: null } }), 1);
    const deactRes = await setStudentLoginActiveAction({ studentId: stuIn.id, isActive: false });
    assert.equal(deactRes.success, true);
    assert.equal(deactRes.data!.isActive, false);
    assert.equal(await prisma.session.count({ where: { userId: stuInAcct.id, revokedAt: null } }), 0, "Deactivation must revoke active sessions");

    // HOD cannot reset/deactivate out-of-scope student
    setTestSessionToken(hodTok);
    assert.equal((await resetStudentLoginPasswordAction(stuOut.id)).code, "FORBIDDEN");
    assert.equal((await setStudentLoginActiveAction({ studentId: stuOut.id, isActive: false })).code, "FORBIDDEN");

    console.log("STUDENT_LOGIN_PROVISIONING_TESTS=PASS");
  } finally {
    await prisma.$disconnect();
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
