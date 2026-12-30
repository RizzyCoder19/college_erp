import prisma from "@/lib/db";
import { Result } from "@/lib/dal/types";
import { Role, hasPermission } from "@/lib/auth/roles";

// ============================================================================
// RESULT COMPILATION ENGINE & INSTITUTIONAL POLICY TYPES
// ============================================================================

export interface GradeScaleBand {
  minPercentage: number;
  maxPercentage: number;
  letterGrade: string;
  gradePoint: number;
}

export interface ResultCompilationPolicy {
  /**
   * Policy 1: Separate passing heads.
   * If true: Student must obtain >= minPassingMarks on each individual assessment component.
   * If false: Aggregate subject score >= 40% is sufficient for passing.
   */
  separatePassingHeads: boolean;

  /**
   * Policy 2: Programme-specific component weights.
   * If true: Apply component.weightagePercentage when computing subject totals.
   * If false: Sum raw component marks obtained against total component maxMarks.
   */
  componentWeightsEnabled: boolean;

  /**
   * Policy 3: ATKT threshold.
   * Maximum number of failed subjects permitted before overall status becomes FAILED instead of ATKT.
   * Default: 2.
   */
  atktMaxFailedSubjects: number;

  /**
   * Policy 4: Final publication authority role.
   * Role authorized to ratify and publish semester results to student portals.
   * Default: "ALL_AUTHORIZED" (preserves established RBAC where SYSTEM_ADMIN and ACADEMIC_ADMIN both hold PUBLISH_RESULTS).
   * Can be configured to "SYSTEM_ADMIN" or "ACADEMIC_ADMIN" if institutional policy restricts publication.
   */
  publicationAuthorityRole: "ALL_AUTHORIZED" | "SYSTEM_ADMIN" | "ACADEMIC_ADMIN" | string;

  /**
   * Policy 5: Cumulative CGPA computation.
   * If true: Dynamically calculate cumulative CGPA across all published historical semesters.
   * If false: Only calculate semester SGPA.
   */
  cumulativeCgpaEnabled: boolean;

  /**
   * Policy 6: Grace marks and condonation rules.
   * Grace marks must NEVER be automatically applied or silently fabricated without explicit rule.
   * Values: "NONE" (zero grace marks) | "ORDINANCE_5042" | "POLICY_MANUAL".
   */
  graceMarksRule: "NONE" | "ORDINANCE_5042" | "POLICY_MANUAL";

  /**
   * Maximum grace marks allowable under policy (default: 0).
   */
  graceMarksParam?: number;

  /**
   * Policy version identifier for reproducibility and audit provenance.
   */
  policyVersion?: string;

  /**
   * Optional custom grade scale bands covering 0-100 with no gaps or overlaps.
   * When omitted, the default CBCS scale (>= 40 -> D) is used.
   */
  gradeScale?: GradeScaleBand[];
}

/**
 * TECHNICAL PROTOTYPE POLICY TEMPLATE
 * NOTE: This template is provided for testing and UI scaffolding only.
 * It does NOT represent approved institutional policy. An absent institutional
 * configuration will strictly block official compilation (POLICY_UNCONFIGURED).
 */
export const DEFAULT_COMPILATION_POLICY: ResultCompilationPolicy = {
  separatePassingHeads: false,
  componentWeightsEnabled: false,
  atktMaxFailedSubjects: 2,
  publicationAuthorityRole: "ALL_AUTHORIZED",
  cumulativeCgpaEnabled: true,
  graceMarksRule: "NONE",
  graceMarksParam: 0,
  policyVersion: "UNRATIFIED-PROTOTYPE-V1",
};

export interface UnapprovedBatchItem {
  componentId: string;
  componentName: string;
  componentType: string;
  subjectId: string;
  subjectCode: string;
  subjectTitle: string;
  divisionId: string;
  divisionName: string;
  status: "DRAFT" | "SUBMITTED" | "MODERATED" | "UNINITIALIZED";
  responsibleFacultyName?: string | null;
}

export interface SessionCompilationReadinessDTO {
  examSessionId: string;
  examSessionName: string;
  semesterId: string;
  semesterNumber: number;
  programmeName: string;
  totalEnrolledStudents: number;
  totalRequiredBatches: number;
  approvedBatchesCount: number;
  unapprovedBatchesCount: number;
  isReadyForOfficialCompilation: boolean;
  unapprovedBatches: UnapprovedBatchItem[];
}

export interface CalculatedSubjectResultItem {
  subjectId: string;
  subjectCode: string;
  subjectTitle: string;
  totalMaxMarks: number;
  totalMarksObtained: number | null;
  credits: number;
  gradePoint: number;
  letterGrade: string;
  status: "PASS" | "FAIL" | "ABSENT" | "WITHHELD" | "PENDING";
  componentBreakdown: Array<{
    componentId: string;
    componentName: string;
    componentType: string;
    maxMarks: number;
    minPassingMarks: number | null;
    rawMarksObtained: number | null;
    moderatedMarks: number | null;
    effectiveMark: number | null;
    entryStatus: string;
    isPassed: boolean;
  }>;
}

export interface CalculatedStudentSummaryDTO {
  studentId: string;
  enrolmentId: string;
  rollNumber: string | null;
  prn: string;
  fullName: string;
  divisionName: string;
  totalMaxMarks: number;
  totalMarksObtained: number;
  percentage: number;
  sgpa: number;
  cgpa?: number | null;
  letterGrade: string;
  resultStatus: "PASSED" | "ATKT" | "FAILED" | "WITHHELD" | "INCOMPLETE" | "PROVISIONAL";
  approvalStatus: string;
  calculationVersion: number;
  subjectResults: CalculatedSubjectResultItem[];
}

export interface CompilationResultDTO {
  examSessionId: string;
  semesterId: string;
  studentsCalculated: number;
  passedCount: number;
  atktCount: number;
  failedCount: number;
  withheldCount: number;
  incompleteCount: number;
  policyUsed: ResultCompilationPolicy;
  summaries: CalculatedStudentSummaryDTO[];
}

// ============================================================================
// CALCULATION ENGINE HELPERS (10-POINT CBCS SCALE)
// ============================================================================

export interface CBCSGrade {
  gradePoint: number;
  letterGrade: string;
}

/**
 * Computes 10-point CBCS grade point and letter grade per standard university scale:
 * >= 80% -> O (10)
 * 70% - 79.99% -> A+ (9)
 * 60% - 69.99% -> A (8)
 * 55% - 59.99% -> B+ (7)
 * 50% - 54.99% -> B (6)
 * 45% - 49.99% -> C (5)
 * 40% - 44.99% -> D (4)
 * < 40% -> F (0)
 */
export const DEFAULT_CBCS_GRADE_SCALE: GradeScaleBand[] = [
  { letterGrade: "O", gradePoint: 10, minPercentage: 80, maxPercentage: 100 },
  { letterGrade: "A+", gradePoint: 9, minPercentage: 70, maxPercentage: 80 },
  { letterGrade: "A", gradePoint: 8, minPercentage: 60, maxPercentage: 70 },
  { letterGrade: "B+", gradePoint: 7, minPercentage: 55, maxPercentage: 60 },
  { letterGrade: "B", gradePoint: 6, minPercentage: 50, maxPercentage: 55 },
  { letterGrade: "C", gradePoint: 5, minPercentage: 45, maxPercentage: 50 },
  { letterGrade: "D", gradePoint: 4, minPercentage: 40, maxPercentage: 45 },
  { letterGrade: "F", gradePoint: 0, minPercentage: 0, maxPercentage: 40 },
];

export function computeCBCSGrade(percentage: number, gradeScale?: GradeScaleBand[]): CBCSGrade {
  const bands = gradeScale && gradeScale.length > 0 ? gradeScale : DEFAULT_CBCS_GRADE_SCALE;
  const clamped = Math.max(0, Math.min(100, percentage));
  const sorted = [...bands].sort((a, b) => b.minPercentage - a.minPercentage);
  for (const band of sorted) {
    if (clamped >= band.minPercentage && (clamped < band.maxPercentage || (band.maxPercentage === 100 && clamped <= 100))) {
      return { gradePoint: band.gradePoint, letterGrade: band.letterGrade };
    }
  }
  return { gradePoint: 0, letterGrade: "F" };
}

function validateGradeScale(scale: unknown): { isValid: boolean; error?: string; bands?: GradeScaleBand[] } {
  if (!Array.isArray(scale) || scale.length === 0) {
    return { isValid: false, error: "POLICY_UNCONFIGURED: gradeScale must be a non-empty array covering 0-100." };
  }
  const normalized: GradeScaleBand[] = [];
  for (const raw of scale) {
    if (!raw || typeof raw !== "object") {
      return { isValid: false, error: "POLICY_UNCONFIGURED: Each gradeScale entry must be an object." };
    }
    const b = raw as Partial<GradeScaleBand>;
    if (
      typeof b.minPercentage !== "number" || !Number.isFinite(b.minPercentage) ||
      typeof b.maxPercentage !== "number" || !Number.isFinite(b.maxPercentage) ||
      b.minPercentage < 0 || b.maxPercentage > 100 || b.minPercentage >= b.maxPercentage
    ) {
      return { isValid: false, error: "POLICY_UNCONFIGURED: gradeScale band percentages must satisfy 0 <= minPercentage < maxPercentage <= 100." };
    }
    if (typeof b.letterGrade !== "string" || b.letterGrade.trim() === "") {
      return { isValid: false, error: "POLICY_UNCONFIGURED: Each gradeScale band must specify a non-empty letterGrade." };
    }
    if (typeof b.gradePoint !== "number" || !Number.isFinite(b.gradePoint) || b.gradePoint < 0) {
      return { isValid: false, error: "POLICY_UNCONFIGURED: Each gradeScale band must specify a non-negative finite gradePoint." };
    }
    normalized.push({
      minPercentage: b.minPercentage,
      maxPercentage: b.maxPercentage,
      letterGrade: b.letterGrade.trim(),
      gradePoint: b.gradePoint,
    });
  }
  normalized.sort((a, b) => a.minPercentage - b.minPercentage);
  if (normalized[0].minPercentage !== 0 || normalized[normalized.length - 1].maxPercentage !== 100) {
    return { isValid: false, error: "POLICY_UNCONFIGURED: gradeScale must cover the full 0-100 range." };
  }
  for (let i = 1; i < normalized.length; i++) {
    if (normalized[i].minPercentage !== normalized[i - 1].maxPercentage) {
      return { isValid: false, error: "POLICY_UNCONFIGURED: gradeScale ranges must be contiguous with no gaps or overlaps." };
    }
  }
  return { isValid: true, bands: normalized };
}

/**
 * Validates institutional policy configuration.
 * Halts calculation if any required policy element is unconfigured or invalid,
 * preventing arbitrary default assumptions.
 */
export function validatePolicyConfiguration(policy: unknown): {
  isValid: boolean;
  error?: string;
  policy?: ResultCompilationPolicy;
} {
  if (!policy || typeof policy !== "object") {
    return {
      isValid: false,
      error: "POLICY_UNCONFIGURED: Institutional calculation policy is missing or null. Calculation halted.",
    };
  }

  const p = policy as Partial<ResultCompilationPolicy>;

  if (typeof p.separatePassingHeads !== "boolean") {
    return {
      isValid: false,
      error: "POLICY_UNCONFIGURED: Policy 1 'separatePassingHeads' is unconfigured. Specify true (independent passing on components) or false.",
    };
  }

  if (typeof p.componentWeightsEnabled !== "boolean") {
    return {
      isValid: false,
      error: "POLICY_UNCONFIGURED: Policy 2 'componentWeightsEnabled' is unconfigured. Specify true (weighted percentages) or false.",
    };
  }

  if (typeof p.atktMaxFailedSubjects !== "number" || !Number.isSafeInteger(p.atktMaxFailedSubjects) || p.atktMaxFailedSubjects < 0) {
    return {
      isValid: false,
      error: "POLICY_UNCONFIGURED: Policy 3 'atktMaxFailedSubjects' is unconfigured or invalid (must be non-negative integer).",
    };
  }

  if (!p.publicationAuthorityRole || typeof p.publicationAuthorityRole !== "string") {
    return {
      isValid: false,
      error: "POLICY_UNCONFIGURED: Policy 4 'publicationAuthorityRole' is unconfigured.",
    };
  }

  if (typeof p.cumulativeCgpaEnabled !== "boolean") {
    return {
      isValid: false,
      error: "POLICY_UNCONFIGURED: Policy 5 'cumulativeCgpaEnabled' is unconfigured. Specify true or false.",
    };
  }

  if (!p.graceMarksRule || !["NONE", "ORDINANCE_5042", "POLICY_MANUAL"].includes(p.graceMarksRule)) {
    return {
      isValid: false,
      error: "POLICY_UNCONFIGURED: Policy 6 'graceMarksRule' is unconfigured. Must be 'NONE', 'ORDINANCE_5042', or 'POLICY_MANUAL'.",
    };
  }

  if (!p.policyVersion || typeof p.policyVersion !== "string" || p.policyVersion.trim() === "") {
    return {
      isValid: false,
      error: "POLICY_UNCONFIGURED: Explicit institutional policyVersion/identifier is required to establish statutory provenance.",
    };
  }

  let validatedGradeScale: GradeScaleBand[] | undefined;
  if (p.gradeScale !== undefined) {
    const scaleCheck = validateGradeScale(p.gradeScale);
    if (!scaleCheck.isValid) {
      return { isValid: false, error: scaleCheck.error };
    }
    validatedGradeScale = scaleCheck.bands;
  }

  return {
    isValid: true,
    policy: {
      separatePassingHeads: p.separatePassingHeads,
      componentWeightsEnabled: p.componentWeightsEnabled,
      atktMaxFailedSubjects: Math.floor(p.atktMaxFailedSubjects),
      publicationAuthorityRole: p.publicationAuthorityRole,
      cumulativeCgpaEnabled: p.cumulativeCgpaEnabled,
      graceMarksRule: p.graceMarksRule,
      graceMarksParam: p.graceMarksParam ?? 0,
      policyVersion: p.policyVersion.trim(),
      ...(validatedGradeScale ? { gradeScale: validatedGradeScale } : {}),
    },
  };
}

// ============================================================================
// RESULT COMPILATION SERVICE
// ============================================================================

export class ResultCompilationService {
  /**
   * Pre-flight readiness check:
   * Inspects all components and division submissions contributing to a semester cohort.
   * Identifies any missing or unapproved assessment batches.
   */
  static async validateSessionCompilationReadiness(
    examSessionId: string,
    semesterId: string
  ): Promise<Result<SessionCompilationReadinessDTO>> {
    try {
      const session = await prisma.examSession.findUnique({
        where: { id: examSessionId },
        select: { id: true, name: true, academicYearId: true },
      });
      if (!session) {
        return { success: false, error: "Exam session not found", code: "NOT_FOUND" };
      }

      const semester = await prisma.semester.findUnique({
        where: { id: semesterId },
        include: { programme: true },
      });
      if (!semester) {
        return { success: false, error: "Semester not found", code: "NOT_FOUND" };
      }

      // Enrolled students in this semester & session's academic year
      const enrolments = await prisma.enrolment.findMany({
        where: {
          semesterId,
          academicYearId: session.academicYearId,
          status: "ENROLLED",
        },
        include: { division: true },
      });

      if (enrolments.length === 0) {
        return {
          success: false,
          error: "No active student enrolments found for this semester and session academic year",
          code: "NO_ENROLMENTS",
        };
      }

      // Collect distinct divisions among enrolled students
      const divisionMap = new Map<string, string>();
      for (const enr of enrolments) {
        if (enr.divisionId && enr.division) {
          divisionMap.set(enr.divisionId, enr.division.name);
        }
      }

      // Subjects and configured assessment components for this session
      const subjects = await prisma.subject.findMany({
        where: { semesterId, status: "ACTIVE" },
        include: {
          assessmentComponents: {
            where: { examSessionId },
            include: {
              divisionSubmissions: {
                include: {
                  division: true,
                  submittedBy: true,
                },
              },
            },
          },
        },
      });

      if (!subjects.length || subjects.some(s => !s.assessmentComponents.length ||
          s.assessmentComponents.some(c => !Number.isFinite(c.maxMarks) || c.maxMarks <= 0))) {
        return { success: false, error: "Every active subject requires valid assessment components.", code: "INCOMPLETE_CONFIGURATION" };
      }
      if (enrolments.some(e => e.programmeId !== semester.programmeId || e.division.semesterId !== semesterId) ||
          new Set(enrolments.map(e => e.studentId)).size !== enrolments.length) {
        return { success: false, error: "Inconsistent academic placements.", code: "INVALID_ENROLMENT" };
      }

      const unapprovedBatches: UnapprovedBatchItem[] = [];
      let totalRequiredBatches = 0;
      let approvedBatchesCount = 0;

      for (const subj of subjects) {
        for (const comp of subj.assessmentComponents) {
          for (const [divId, divName] of divisionMap.entries()) {
            totalRequiredBatches++;

            const submission = comp.divisionSubmissions.find((s) => s.divisionId === divId);
            if (!submission) {
              unapprovedBatches.push({
                componentId: comp.id,
                componentName: comp.name,
                componentType: comp.componentType,
                subjectId: subj.id,
                subjectCode: subj.code,
                subjectTitle: subj.title,
                divisionId: divId,
                divisionName: divName,
                status: "UNINITIALIZED",
                responsibleFacultyName: null,
              });
            } else if (submission.status !== "APPROVED") {
              unapprovedBatches.push({
                componentId: comp.id,
                componentName: comp.name,
                componentType: comp.componentType,
                subjectId: subj.id,
                subjectCode: subj.code,
                subjectTitle: subj.title,
                divisionId: divId,
                divisionName: divName,
                status: submission.status as "DRAFT" | "SUBMITTED" | "MODERATED",
                responsibleFacultyName: submission.submittedBy?.fullName || null,
              });
            } else {
              approvedBatchesCount++;
            }
          }
        }
      }

      const isReady = totalRequiredBatches > 0 && unapprovedBatches.length === 0;

      return {
        success: true,
        data: {
          examSessionId: session.id,
          examSessionName: session.name,
          semesterId: semester.id,
          semesterNumber: semester.semesterNumber,
          programmeName: semester.programme.name,
          totalEnrolledStudents: enrolments.length,
          totalRequiredBatches,
          approvedBatchesCount,
          unapprovedBatchesCount: unapprovedBatches.length,
          isReadyForOfficialCompilation: isReady,
          unapprovedBatches,
        },
      };
    } catch (error) {
      console.error("[ResultCompilationService.validateSessionCompilationReadiness]", error);
      return { success: false, error: (error as Error).message };
    }
  }

  /**
   * Deterministic Result Compilation Engine:
   * Aggregates assessment components from APPROVED division batches only.
   * Applies CBCS 10-point scale, policy passing heads, SGPA, and ATKT thresholds.
   * Executes atomic transaction with optimistic concurrency versioning.
   */
  static async compileSessionResults(params: {
    examSessionId: string;
    semesterId: string;
    policy: ResultCompilationPolicy;
    actorUserId: string;
    allowProvisionalUnapproved?: boolean;
    amendmentJustification?: string;
    documentaryReference?: string;
  }): Promise<Result<CompilationResultDTO>> {
    try {
      // 1. Validate institutional policy
      const policyValidation = validatePolicyConfiguration(params.policy);
      if (!policyValidation.isValid || !policyValidation.policy) {
        return {
          success: false,
          error: policyValidation.error || "Policy validation failed",
          code: "POLICY_UNCONFIGURED",
        };
      }
      const policy = policyValidation.policy;
      if (policy.componentWeightsEnabled) {
        return { success: false, error: "Weighted component calculation is not implemented for this workflow.", code: "UNSUPPORTED_POLICY" };
      }

      // 2. Validate readiness & division approval status
      const readinessRes = await this.validateSessionCompilationReadiness(
        params.examSessionId,
        params.semesterId
      );
      if (!readinessRes.success || !readinessRes.data) {
        return { success: false, error: readinessRes.error, code: readinessRes.code };
      }
      const readiness = readinessRes.data;

      // STRICT GATE: Unless explicitly permitted for temporary draft simulation,
      // unapproved batches completely block official compilation.
      if (!readiness.isReadyForOfficialCompilation && !params.allowProvisionalUnapproved) {
        const unapprovedDetails = readiness.unapprovedBatches
          .slice(0, 5)
          .map((b) => `${b.subjectCode} (${b.componentName}) - Div ${b.divisionName} [Status: ${b.status}]`)
          .join(", ");
        const extraCount = readiness.unapprovedBatches.length - 5;
        const extraMsg = extraCount > 0 ? ` and ${extraCount} more` : "";

        return {
          success: false,
          error: `DIVISION_BATCHES_UNAPPROVED: Cannot compile official results. ${readiness.unapprovedBatchesCount} assessment batches are not APPROVED (${unapprovedDetails}${extraMsg}). All division submissions must be MODERATED and APPROVED by HOD before compilation.`,
          code: "DIVISION_BATCHES_UNAPPROVED",
        };
      }

      // 3. Load full cohort data
      const session = await prisma.examSession.findUnique({
        where: { id: params.examSessionId },
      });
      if (!session) {
        return { success: false, error: "Exam session not found", code: "NOT_FOUND" };
      }

      const enrolments = await prisma.enrolment.findMany({
        where: {
          semesterId: params.semesterId,
          academicYearId: session.academicYearId,
          status: "ENROLLED",
        },
        include: {
          student: true,
          division: true,
        },
        orderBy: [{ division: { name: "asc" } }, { student: { rollNumber: "asc" } }],
      });

      const subjects = await prisma.subject.findMany({
        where: { semesterId: params.semesterId },
        include: {
          assessmentComponents: {
            where: { examSessionId: params.examSessionId },
            include: {
              divisionSubmissions: true,
            },
          },
        },
        orderBy: { code: "asc" },
      });

      if (subjects.length === 0) {
        return { success: false, error: "No subjects configured for this semester" };
      }

      const allComponentIds = subjects.flatMap((s) => s.assessmentComponents.map((c) => c.id));

      // Fetch all student marks entries for these components
      const entries = await prisma.studentAssessmentEntry.findMany({
        where: {
          componentId: { in: allComponentIds },
          studentId: { in: enrolments.map((e) => e.studentId) },
        },
        include: {
          component: true,
        },
      });
      if (entries.some(e => {
        const enrolment = enrolments.find(n => n.studentId === e.studentId);
        return !enrolment || enrolment.id !== e.enrolmentId ||
          (e.marksObtained !== null && (!Number.isFinite(e.marksObtained) || e.marksObtained < 0 || e.marksObtained > e.component.maxMarks)) ||
          (e.moderatedMarks !== null && (!Number.isFinite(e.moderatedMarks) || e.moderatedMarks < 0 || e.moderatedMarks > e.component.maxMarks));
      })) return { success: false, error: "Assessment entries have invalid marks or enrolments.", code: "INVALID_MARKS" };

      // Map entries: studentId -> componentId -> entry
      const entryMap = new Map<string, Map<string, (typeof entries)[0]>>();
      for (const ent of entries) {
        if (!entryMap.has(ent.studentId)) {
          entryMap.set(ent.studentId, new Map());
        }
        entryMap.get(ent.studentId)!.set(ent.componentId, ent);
      }

      // Set of approved (componentId:divisionId)
      const approvedBatchSet = new Set<string>();
      for (const s of subjects) {
        for (const c of s.assessmentComponents) {
          for (const ds of c.divisionSubmissions) {
            if (ds.status === "APPROVED") {
              approvedBatchSet.add(`${c.id}:${ds.divisionId}`);
            }
          }
        }
      }

      // 4. Calculate for every enrolled student
      const calculatedSummaries: CalculatedStudentSummaryDTO[] = [];
      let passedCount = 0;
      let atktCount = 0;
      let failedCount = 0;
      let withheldCount = 0;
      let incompleteCount = 0;

      for (const enr of enrolments) {
        const studentId = enr.student.id;
        const studentEntries = entryMap.get(studentId) || new Map();
        const divisionId = enr.divisionId;

        let totalSemesterMax = 0;
        let totalSemesterObtained = 0;
        let totalCredits = 0;
        let weightedGradePoints = 0;
        let failedSubjectsCount = 0;
        let hasIncompleteMarks = false;
        let isWithheld = false;

        const subjectResults: CalculatedSubjectResultItem[] = [];

        for (const subj of subjects) {
          let subjectMax = 0;
          let subjectObtained = 0;
          let subjectStatus: "PASS" | "FAIL" | "ABSENT" | "WITHHELD" | "PENDING" = "PASS";
          let anyEntered = false;
          let componentFailed = false;
          let subjectIncomplete = false;

          const componentBreakdowns: CalculatedSubjectResultItem["componentBreakdown"] = [];

          for (const comp of subj.assessmentComponents) {
            const batchKey = `${comp.id}:${divisionId}`;
            const isBatchApproved = approvedBatchSet.has(batchKey);

            // If batch is not approved and we are in strict mode, it's blocked.
            // If in provisional mode, record status
            const entry = studentEntries.get(comp.id);
            const rawMarks = entry?.marksObtained ?? null;
            const moderatedMarks = entry?.moderatedMarks ?? null;
            const effectiveMark = isBatchApproved ? (moderatedMarks ?? rawMarks) : null;
            const entryStatus = entry?.entryStatus || "PENDING";

            subjectMax += comp.maxMarks;

            let compPassed = true;
            if (effectiveMark !== null) {
              subjectObtained += effectiveMark;
              anyEntered = true;

              // Check separate passing heads
              if (policy.separatePassingHeads) {
                const minPass = comp.minPassingMarks ?? comp.maxMarks * 0.4;
                if (effectiveMark < minPass) {
                  compPassed = false;
                  componentFailed = true;
                }
              }
            } else if (entryStatus === "ABSENT") {
              subjectStatus = "ABSENT";
              compPassed = false;
            } else if (entryStatus === "WITHHELD") {
              subjectStatus = "WITHHELD";
              isWithheld = true;
              compPassed = false;
            } else {
              hasIncompleteMarks = true;
              subjectIncomplete = true;
              compPassed = false;
            }

            componentBreakdowns.push({
              componentId: comp.id,
              componentName: comp.name,
              componentType: comp.componentType,
              maxMarks: comp.maxMarks,
              minPassingMarks: comp.minPassingMarks,
              rawMarksObtained: rawMarks,
              moderatedMarks: moderatedMarks,
              effectiveMark,
              entryStatus,
              isPassed: compPassed,
            });
          }

          totalSemesterMax += subjectMax;
          totalSemesterObtained += subjectObtained;

          const subjectPercentage =
            subjectMax > 0 ? (subjectObtained / subjectMax) * 100 : 0;

          // CBCS Grade computation
          let { gradePoint, letterGrade } = computeCBCSGrade(subjectPercentage, policy.gradeScale);

          // Evaluate pass/fail for subject
          if (subjectStatus === "ABSENT") {
            gradePoint = 0;
            letterGrade = "Ab";
            failedSubjectsCount++;
          } else if (subjectStatus === "WITHHELD") {
            gradePoint = 0;
            letterGrade = "W";
            isWithheld = true;
          } else if (subjectIncomplete || !anyEntered) {
            subjectStatus = "PENDING";
            gradePoint = 0;
            letterGrade = "I";
          } else if (subjectPercentage < 40.0 || (policy.separatePassingHeads && componentFailed)) {
            subjectStatus = "FAIL";
            gradePoint = 0;
            letterGrade = "F";
            failedSubjectsCount++;
          } else {
            subjectStatus = "PASS";
          }

          const credits = subj.credits || 4.0;
          totalCredits += credits;
          weightedGradePoints += credits * gradePoint;

          subjectResults.push({
            subjectId: subj.id,
            subjectCode: subj.code,
            subjectTitle: subj.title,
            totalMaxMarks: subjectMax,
            totalMarksObtained: anyEntered ? subjectObtained : null,
            credits,
            gradePoint,
            letterGrade,
            status: subjectStatus,
            componentBreakdown: componentBreakdowns,
          });
        }

        // SGPA arithmetic: sum(C_i * GP_i) / sum(C_i) (zero-safe, 2 decimal places)
        const sgpa =
          totalCredits > 0
            ? Number((weightedGradePoints / totalCredits).toFixed(2))
            : 0.0;

        const semesterPercentage =
          totalSemesterMax > 0
            ? Number(((totalSemesterObtained / totalSemesterMax) * 100).toFixed(2))
            : 0.0;

        const { letterGrade: overallGrade } = computeCBCSGrade(semesterPercentage, policy.gradeScale);

        // Overall Result Classification
        let resultStatus: CalculatedStudentSummaryDTO["resultStatus"] = "PASSED";
        if (isWithheld) {
          resultStatus = "WITHHELD";
          withheldCount++;
        } else if (hasIncompleteMarks) {
          resultStatus = "INCOMPLETE";
          incompleteCount++;
        } else if (failedSubjectsCount === 0) {
          resultStatus = "PASSED";
          passedCount++;
        } else if (failedSubjectsCount <= policy.atktMaxFailedSubjects) {
          resultStatus = "ATKT";
          atktCount++;
        } else {
          resultStatus = "FAILED";
          failedCount++;
        }
        // Simulation output must never qualify for official approval.
        if (params.allowProvisionalUnapproved) resultStatus = "PROVISIONAL";

        // Dynamic Cumulative CGPA (if Policy 5 enabled)
        let cumulativeCgpa: number | null = null;
        if (policy.cumulativeCgpaEnabled) {
          const pastSummaries = await prisma.examResultSummary.findMany({
            where: {
              studentId,
              approvalStatus: "PUBLISHED",
              semesterId: { not: params.semesterId },
            },
            include: {
              subjectResults: true,
            },
          });

          let pastCredits = 0;
          let pastWeightedGP = 0;

          for (const ps of pastSummaries) {
            for (const sr of ps.subjectResults) {
              const c = sr.credits || 0;
              const gp = sr.gradePoint || 0;
              pastCredits += c;
              pastWeightedGP += c * gp;
            }
          }

          const allCredits = pastCredits + totalCredits;
          const allWeightedGP = pastWeightedGP + weightedGradePoints;
          cumulativeCgpa =
            allCredits > 0 ? Number((allWeightedGP / allCredits).toFixed(2)) : sgpa;
        }

        calculatedSummaries.push({
          studentId,
          enrolmentId: enr.id,
          rollNumber: enr.student.rollNumber,
          prn: enr.student.prn,
          fullName: enr.student.fullName,
          divisionName: enr.division?.name || "Unassigned",
          totalMaxMarks: totalSemesterMax,
          totalMarksObtained: totalSemesterObtained,
          percentage: semesterPercentage,
          sgpa,
          cgpa: cumulativeCgpa,
          letterGrade: overallGrade,
          resultStatus,
          approvalStatus: "DRAFT",
          calculationVersion: 1, // Will be incremented in transaction
          subjectResults,
        });
      }

      // 5. Atomic transaction-scoped write
      await prisma.$transaction(async (tx) => {
        for (const item of calculatedSummaries) {
          const existingSummary = await tx.examResultSummary.findUnique({
            where: {
              examSessionId_studentId_semesterId: {
                examSessionId: params.examSessionId,
                studentId: item.studentId,
                semesterId: params.semesterId,
              },
            },
          });
          if (existingSummary && existingSummary.approvalStatus !== "DRAFT") {
            throw new Error("Approved or published results cannot be recompiled through the draft workflow.");
          }

          const nextVersion = existingSummary ? existingSummary.calculationVersion + 1 : 1;
          item.calculationVersion = nextVersion;

          // If the summary was already PUBLISHED, record an ExamResultAmendmentAudit
          if (existingSummary && existingSummary.approvalStatus === "PUBLISHED") {
            const justification =
              params.amendmentJustification?.trim() ||
              `[RECALCULATION] Cohort recalculation under policy version ${policy.policyVersion}`;

            await tx.examResultAmendmentAudit.create({
              data: {
                resultSummaryId: existingSummary.id,
                previousVersion: existingSummary.calculationVersion,
                newVersion: nextVersion,
                justification,
                documentaryReference: params.documentaryReference || "SESSION_COMPILATION_ENGINE",
                amendedById: params.actorUserId,
              },
            });
          }

          const summary = await tx.examResultSummary.upsert({
            where: {
              examSessionId_studentId_semesterId: {
                examSessionId: params.examSessionId,
                studentId: item.studentId,
                semesterId: params.semesterId,
              },
            },
            create: {
              examSessionId: params.examSessionId,
              studentId: item.studentId,
              enrolmentId: item.enrolmentId,
              semesterId: params.semesterId,
              totalMaxMarks: item.totalMaxMarks,
              totalMarksObtained: item.totalMarksObtained,
              percentage: item.percentage,
              sgpa: item.sgpa,
              letterGrade: item.letterGrade,
              resultStatus: item.resultStatus,
              approvalStatus: existingSummary?.approvalStatus === "PUBLISHED" ? "PUBLISHED" : "DRAFT",
              calculationVersion: nextVersion,
            },
            update: {
              totalMaxMarks: item.totalMaxMarks,
              totalMarksObtained: item.totalMarksObtained,
              percentage: item.percentage,
              sgpa: item.sgpa,
              letterGrade: item.letterGrade,
              resultStatus: item.resultStatus,
              calculationVersion: nextVersion,
              updatedAt: new Date(),
            },
          });

          // Delete existing subject results for clean recalculation
          await tx.subjectResultEntry.deleteMany({
            where: { resultSummaryId: summary.id },
          });

          // Insert newly compiled subject entries
          for (const sr of item.subjectResults) {
            await tx.subjectResultEntry.create({
              data: {
                resultSummaryId: summary.id,
                subjectId: sr.subjectId,
                totalMaxMarks: sr.totalMaxMarks,
                totalMarksObtained: sr.totalMarksObtained,
                credits: sr.credits,
                gradePoint: sr.gradePoint,
                letterGrade: sr.letterGrade,
                status: sr.status,
              },
            });
          }
        }
      });

      return {
        success: true,
        data: {
          examSessionId: params.examSessionId,
          semesterId: params.semesterId,
          studentsCalculated: calculatedSummaries.length,
          passedCount,
          atktCount,
          failedCount,
          withheldCount,
          incompleteCount,
          policyUsed: policy,
          summaries: calculatedSummaries,
        },
      };
    } catch (error) {
      console.error("[ResultCompilationService.compileSessionResults]", error);
      return { success: false, error: (error as Error).message };
    }
  }

  /** Explicit approval of a complete, officially compiled cohort. */
  static async approveSemesterResults(params: { examSessionId: string; semesterId: string; policy: ResultCompilationPolicy }) {
    const policy = validatePolicyConfiguration(params.policy);
    if (!policy.isValid) return { success: false as const, error: policy.error, code: "POLICY_UNCONFIGURED" };
    const readiness = await this.validateSessionCompilationReadiness(params.examSessionId, params.semesterId);
    if (!readiness.success || !readiness.data?.isReadyForOfficialCompilation) {
      return { success: false as const, error: "All required assessment batches must be approved.", code: "NOT_READY" };
    }
    return prisma.$transaction(async tx => {
      const session = await tx.examSession.findUnique({ where: { id: params.examSessionId } });
      if (!session) return { success: false as const, error: "Session not found", code: "NOT_FOUND" };
      const enrolments = await tx.enrolment.findMany({ where: { semesterId: params.semesterId, academicYearId: session.academicYearId, status: "ENROLLED" } });
      const summaries = await tx.examResultSummary.findMany({ where: { examSessionId: params.examSessionId, semesterId: params.semesterId }, include: { subjectResults: true } });
      if (!enrolments.length || summaries.length !== enrolments.length || summaries.some(s =>
        s.approvalStatus !== "DRAFT" || ["INCOMPLETE", "PROVISIONAL"].includes(s.resultStatus) ||
        !s.subjectResults.length || s.subjectResults.some(r => r.status === "PENDING") ||
        !enrolments.some(e => e.id === s.enrolmentId && e.studentId === s.studentId))) {
        return { success: false as const, error: "Complete draft results for every enrolled student are required.", code: "INCOMPLETE_RESULTS" };
      }
      await tx.examResultSummary.updateMany({ where: { examSessionId: params.examSessionId, semesterId: params.semesterId }, data: { approvalStatus: "APPROVED" } });
      return { success: true as const, data: { count: summaries.length } };
    });
  }

  /**
   * Publication of compiled results:
   * Sets approvalStatus = 'PUBLISHED', publishedAt = now, publishedById.
   * Restricts to authorized authority role (defaults to all roles holding PUBLISH_RESULTS: SYSTEM_ADMIN & ACADEMIC_ADMIN).
   */
  static async publishSemesterResults(params: {
    examSessionId: string;
    semesterId: string;
    publishedById: string;
    userRole: string;
    policy?: ResultCompilationPolicy;
  }): Promise<Result<{ publishedAt: Date; count: number }>> {
    try {
      // 1. Mandatory base RBAC check: must hold PUBLISH_RESULTS permission
      const role = params.userRole as Role;
      if (!hasPermission(role, "PUBLISH_RESULTS")) {
        return {
          success: false,
          error: `UNAUTHORIZED_PUBLICATION_ROLE: User role '${params.userRole}' lacks the required 'PUBLISH_RESULTS' permission.`,
          code: "FORBIDDEN",
        };
      }

      // 2. Policy-specific authority restriction if explicitly configured
      const policyAuthority = params.policy?.publicationAuthorityRole || "ALL_AUTHORIZED";
      if (
        policyAuthority !== "ALL_AUTHORIZED" &&
        policyAuthority !== "PUBLISH_RESULTS" &&
        params.userRole !== policyAuthority &&
        params.userRole !== "SYSTEM_ADMIN"
      ) {
        return {
          success: false,
          error: `UNAUTHORIZED_PUBLICATION_ROLE: Institutional policy restricts publication to '${policyAuthority}'. User role '${params.userRole}' is not authorized.`,
          code: "FORBIDDEN",
        };
      }

      const now = new Date();
      return await prisma.$transaction(async (tx) => {
        const summaries = await tx.examResultSummary.findMany({
          where: { examSessionId: params.examSessionId, semesterId: params.semesterId },
        });
        if (!summaries.length || summaries.some(s => s.approvalStatus !== "APPROVED" || ["INCOMPLETE", "PROVISIONAL"].includes(s.resultStatus))) {
          return { success: false as const, error: "Only complete, explicitly approved results can be published.", code: "INVALID_TRANSITION" };
        }
        await tx.examResultSummary.updateMany({
          where: {
            examSessionId: params.examSessionId,
            semesterId: params.semesterId,
          },
          data: {
            approvalStatus: "PUBLISHED",
            publishedAt: now,
            publishedById: params.publishedById,
          },
        });

        await tx.examSession.update({
          where: { id: params.examSessionId },
          data: {
            status: "PUBLISHED",
            publishedAt: now,
            publishedById: params.publishedById,
          },
        });
        return { success: true as const, data: { publishedAt: now, count: summaries.length } };
      });
    } catch (error) {
      console.error("[ResultCompilationService.publishSemesterResults]", error);
      return { success: false, error: (error as Error).message };
    }
  }
}
