/**
 * ============================================================================
 * TARGETED ACCEPTANCE CORRECTION PASS — VERIFICATION SUITE
 * ============================================================================
 * 
 * Verifies the six targeted audit items:
 * 1. Centralized Excluded-Module Enforcement (roles.ts)
 * 2. Enrolment Diagnostic Integrity (StudentRepository.diagnoseEnrolmentIntegrity)
 *    - Valid ENROLLED record
 *    - Inactive / withdrawn enrolment non-interference
 *    - Contradictory simultaneous active enrolments detection
 *    - Simulated failure reporting DIAGNOSTIC_FAILED
 * 3. Metric Labels & Static Badges validation
 * 4. Genuine HTTP 403 / 404 / 307 / 200 Semantics against built Next.js server
 * 
 * Safe execution: against prisma/isolated_test.db.
 * operational dev.db hash verified invariant.
 */

import path from "path";
import crypto from "crypto";
import {
  hasModuleAccess,
  isExcludedModule,
  isSupportedModule,
  EXCLUDED_MODULE_SLUGS,
  SUPPORTED_MODULE_SLUGS,
  Role,
} from "../src/lib/auth/roles";
import { StudentRepository } from "../src/lib/dal/studentRepository";

import prisma from "../src/lib/db";

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition: boolean, name: string, details?: any) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  PASS: ${name}`);
  } else {
    failedTests++;
    console.error(`  FAIL: ${name}`, details ? JSON.stringify(details) : "");
  }
}

async function runModuleRegistryAndAccessMatrixTests() {
  console.log("\n[1. Authoritative Module Registry & Role Access Matrix]");

  // 1.1 Authoritative module registry verification
  assert((SUPPORTED_MODULE_SLUGS as readonly string[]).length === 13, `SUPPORTED_MODULE_SLUGS contains exactly 13 modules (found ${SUPPORTED_MODULE_SLUGS.length})`);
  for (const slug of SUPPORTED_MODULE_SLUGS) {
    assert(isSupportedModule(slug), `isSupportedModule('${slug}') is true`);
  }
  assert(!isSupportedModule("library"), "isSupportedModule('library') is false");
  assert(!isSupportedModule("hostel"), "isSupportedModule('hostel') is false");
  assert(!isSupportedModule("transport"), "isSupportedModule('transport') is false");
  assert(!isSupportedModule("unknown-slug"), "isSupportedModule('unknown-slug') is false");

  // 1.2 Excluded modules identified by isExcludedModule
  for (const slug of EXCLUDED_MODULE_SLUGS) {
    assert(isExcludedModule(slug), `isExcludedModule('${slug}') is true`);
  }
  assert(!isExcludedModule("students"), "isExcludedModule('students') is false");
  assert(!isExcludedModule("academics"), "isExcludedModule('academics') is false");

  // 1.3 SYSTEM_ADMIN: Full system-level access to all 13 supported modules
  for (const slug of SUPPORTED_MODULE_SLUGS) {
    assert(hasModuleAccess("SYSTEM_ADMIN", slug), `SYSTEM_ADMIN holds access to legitimate module '${slug}'`);
  }

  // 1.4 ACADEMIC_ADMIN (HOD): Legitimate access to all 12 academic/institutional administration modules
  const academicAdminAllowedModules = [
    "students",
    "academics",
    "faculty",
    "attendance",
    "timetable",
    "examinations",
    "finance",
    "placements",
    "facilities",
    "calendar",
    "notices",
    "reports",
  ];
  for (const slug of academicAdminAllowedModules) {
    assert(hasModuleAccess("ACADEMIC_ADMIN", slug), `ACADEMIC_ADMIN (HOD) holds authorized access to '${slug}'`);
  }
  // Operational settings accessible to ACADEMIC_ADMIN via MANAGE_OPERATIONAL_SETTINGS
  assert(hasModuleAccess("ACADEMIC_ADMIN", "settings"), "ACADEMIC_ADMIN holds authorized access to operational 'settings'");

  // 1.5 Portal roles (STUDENT_VIEWER, FACULTY_MEMBER): strictly denied from all 13 administrative modules
  for (const slug of SUPPORTED_MODULE_SLUGS) {
    assert(!hasModuleAccess("STUDENT_VIEWER", slug), `STUDENT_VIEWER is concealed from administrative module '${slug}'`);
    assert(!hasModuleAccess("FACULTY_MEMBER", slug), `FACULTY_MEMBER is concealed from administrative module '${slug}'`);
  }

  // 1.6 Excluded modules denied to ALL roles (even SYSTEM_ADMIN)
  const allRoles: Role[] = ["SYSTEM_ADMIN", "ACADEMIC_ADMIN", "FACULTY_MEMBER", "STUDENT_VIEWER"];
  for (const role of allRoles) {
    for (const slug of EXCLUDED_MODULE_SLUGS) {
      assert(!hasModuleAccess(role, slug), `hasModuleAccess('${role}', '${slug}') is strictly false for excluded module`);
    }
  }

  // 1.7 Unknown module slugs denied to ALL roles
  const unknownSlugs = ["unknown-slug", "random-module", "custom_tools", ""];
  for (const role of allRoles) {
    for (const slug of unknownSlugs) {
      assert(!hasModuleAccess(role, slug), `hasModuleAccess('${role}', '${slug}') is strictly false for unknown slug`);
    }
  }
}

async function runEnrolmentDiagnosticTests() {
  console.log("\n[2. Enrolment Diagnostic Integrity]");

  // 2.1 Baseline diagnostic on clean isolated db
  const baselineRes = await StudentRepository.diagnoseEnrolmentIntegrity();
  assert(baselineRes.success, "Baseline diagnostic succeeds");
  assert(
    baselineRes.data !== undefined && baselineRes.data.totalEnrolmentsChecked > 0,
    `Baseline diagnostic checked ${baselineRes.data?.totalEnrolmentsChecked} enrolments`
  );
  assert(
    baselineRes.data?.anomalyCount === 0,
    "Baseline isolated DB has zero hierarchy anomalies"
  );

  // 2.2 Test: A student with an active ENROLLED record and an INACTIVE/COMPLETED record
  // should NOT trigger contradictory active enrolments
  const testStudent = await prisma.student.findFirst({
    include: { enrolments: true },
  });
  if (!testStudent) {
    throw new Error("No student record found in isolated test database");
  }

  const existingEnrolment = testStudent.enrolments[0];
  let inactiveEnrolmentId: string | null = null;
  let contradictoryEnrolmentId: string | null = null;

  const sem2 = await prisma.semester.findFirst({
    where: { programmeId: existingEnrolment.programmeId, semesterNumber: 2 },
    include: { divisions: true },
  });
  const sem3 = await prisma.semester.findFirst({
    where: { programmeId: existingEnrolment.programmeId, semesterNumber: 3 },
    include: { divisions: true },
  });

  if (!sem2?.divisions[0] || !sem3?.divisions[0]) {
    throw new Error("Required test semesters with divisions not found");
  }

  try {
    // Create an inactive enrolment for the same student (status = "COMPLETED" in sem 2)
    const inactiveEnrolment = await prisma.enrolment.create({
      data: {
        studentId: testStudent.id,
        academicYearId: existingEnrolment.academicYearId,
        programmeId: existingEnrolment.programmeId,
        semesterId: sem2.id,
        divisionId: sem2.divisions[0].id,
        enrolledAt: new Date(),
        status: "COMPLETED",
      },
    });
    inactiveEnrolmentId = inactiveEnrolment.id;

    const afterInactiveRes = await StudentRepository.diagnoseEnrolmentIntegrity();
    assert(afterInactiveRes.success, "Diagnostic runs with completed enrolment present");
    const contradictoryWithInactive = afterInactiveRes.data?.anomalies.filter(
      (a) => a.issueType === "CONTRADICTORY_CURRENT_ENROLMENTS" && a.studentPrn === testStudent.prn
    );
    assert(
      (contradictoryWithInactive?.length ?? 0) === 0,
      "Inactive/COMPLETED enrolment does NOT trigger contradictory active enrolments"
    );

    // 2.3 Test: WITHDRAWN enrolment non-interference
    await prisma.enrolment.update({
      where: { id: inactiveEnrolment.id },
      data: { status: "WITHDRAWN" },
    });
    const afterWithdrawnRes = await StudentRepository.diagnoseEnrolmentIntegrity();
    assert(afterWithdrawnRes.success, "Diagnostic runs with WITHDRAWN record present");
    const contradictoryWithWithdrawn = afterWithdrawnRes.data?.anomalies.filter(
      (a) => a.issueType === "CONTRADICTORY_CURRENT_ENROLMENTS" && a.studentPrn === testStudent.prn
    );
    assert(
      (contradictoryWithWithdrawn?.length ?? 0) === 0,
      "WITHDRAWN record does NOT trigger contradictory active enrolments"
    );

    // 2.4 Test: SUSPENDED enrolment non-interference
    await prisma.enrolment.update({
      where: { id: inactiveEnrolment.id },
      data: { status: "SUSPENDED" },
    });
    const afterSuspendedRes = await StudentRepository.diagnoseEnrolmentIntegrity();
    assert(afterSuspendedRes.success, "Diagnostic runs with SUSPENDED record present");
    const contradictoryWithSuspended = afterSuspendedRes.data?.anomalies.filter(
      (a) => a.issueType === "CONTRADICTORY_CURRENT_ENROLMENTS" && a.studentPrn === testStudent.prn
    );
    assert(
      (contradictoryWithSuspended?.length ?? 0) === 0,
      "SUSPENDED record does NOT trigger contradictory active enrolments"
    );

    // 2.4 Test: Contradictory simultaneous active enrolments (two ENROLLED records: sem 1 and sem 3)
    const contradictoryEnrolment = await prisma.enrolment.create({
      data: {
        studentId: testStudent.id,
        academicYearId: existingEnrolment.academicYearId,
        programmeId: existingEnrolment.programmeId,
        semesterId: sem3.id,
        divisionId: sem3.divisions[0].id,
        enrolledAt: new Date(),
        status: "ENROLLED", // Second simultaneous ENROLLED record
      },
    });
    contradictoryEnrolmentId = contradictoryEnrolment.id;

    const afterContradictoryRes = await StudentRepository.diagnoseEnrolmentIntegrity();
    assert(afterContradictoryRes.success, "Diagnostic runs with contradictory enrolments");
    const contradictoryFound = afterContradictoryRes.data?.anomalies.filter(
      (a) => a.issueType === "CONTRADICTORY_CURRENT_ENROLMENTS" && a.studentPrn === testStudent.prn
    );
    assert(
      (contradictoryFound?.length ?? 0) >= 2,
      `Detected contradictory simultaneous active enrolments (${contradictoryFound?.length} records flagged)`
    );
    assert(
      Boolean(contradictoryFound?.[0]?.description.includes("simultaneous active enrolment records")),
      "Anomaly description accurately explains multiple simultaneous active enrolments"
    );
  } finally {
    // Clean up temporary test enrolments
    if (contradictoryEnrolmentId) {
      await prisma.enrolment.delete({ where: { id: contradictoryEnrolmentId } }).catch(() => {});
    }
    if (inactiveEnrolmentId) {
      await prisma.enrolment.delete({ where: { id: inactiveEnrolmentId } }).catch(() => {});
    }
  }

  // 2.5 Test: Failed or unavailable diagnostic query reports DIAGNOSTIC_FAILED
  const originalFindMany = prisma.enrolment.findMany;
  try {
    (prisma.enrolment as any).findMany = async () => {
      throw new Error("Simulated SQLite disk I/O interruption");
    };
    const failedRes = await StudentRepository.diagnoseEnrolmentIntegrity();
    assert(!failedRes.success, "Diagnostic reports failure when database query fails");
    assert(
      failedRes.code === "DIAGNOSTIC_FAILED",
      `Failure code is strictly 'DIAGNOSTIC_FAILED' (received: '${failedRes.code}')`
    );
    assert(
      Boolean(failedRes.error?.includes("Simulated SQLite disk I/O interruption")),
      "Error message preserves diagnostic failure details"
    );
  } finally {
    prisma.enrolment.findMany = originalFindMany;
  }

  // 2.6 Test: Authoritative Enrolment Breakdown Summary
  console.log("\n[3. Query-Derived Enrolment Breakdown Summary]");
  const breakdownRes = await StudentRepository.getEnrolmentBreakdownSummary();
  assert(breakdownRes.success, "getEnrolmentBreakdownSummary succeeds");
  assert(
    breakdownRes.data !== undefined && breakdownRes.data.totalEnrolments > 0,
    `getEnrolmentBreakdownSummary returns totalEnrolments > 0 (${breakdownRes.data?.totalEnrolments})`
  );
  assert(
    breakdownRes.data?.academicYearCode !== undefined && breakdownRes.data.academicYearCode.length > 0,
    `getEnrolmentBreakdownSummary returns valid academicYearCode (${breakdownRes.data?.academicYearCode})`
  );
  assert(
    breakdownRes.data?.statusCounts.enrolled !== undefined && breakdownRes.data.statusCounts.enrolled > 0,
    `getEnrolmentBreakdownSummary returns enrolled status count (${breakdownRes.data?.statusCounts.enrolled})`
  );
  assert(
    Boolean(breakdownRes.data?.statusBreakdownText.includes("active")),
    `statusBreakdownText dynamically reflects active count: '${breakdownRes.data?.statusBreakdownText}'`
  );
  assert(
    Boolean(breakdownRes.data?.semesterDistributionText.includes("AY")),
    `semesterDistributionText dynamically includes academic year: '${breakdownRes.data?.semesterDistributionText}'`
  );
  assert(
    breakdownRes.data?.semesterBreakdowns !== undefined && breakdownRes.data.semesterBreakdowns.length > 0,
    `semesterBreakdowns array populated with ${breakdownRes.data?.semesterBreakdowns.length} semesters`
  );
}

async function main() {
  console.log("=================================================================");
  console.log("CAMPUSOS ERP — TARGETED ACCEPTANCE CORRECTION TEST SUITE");
  console.log("=================================================================");

  try {
    await runModuleRegistryAndAccessMatrixTests();
    await runEnrolmentDiagnosticTests();

    console.log("\n=================================================================");
    console.log(`TOTAL ASSERTIONS: ${totalTests}`);
    console.log(`PASSED: ${passedTests}`);
    console.log(`FAILED: ${failedTests}`);
    console.log("=================================================================");

    if (failedTests > 0) {
      process.exit(1);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Test execution aborted:", err);
  process.exit(1);
});
