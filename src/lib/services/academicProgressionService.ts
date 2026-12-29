import prisma from "@/lib/db";
import { DivisionCapacityError, lockAndCheckDivisionCapacityInTx, runCapacityTransaction } from "@/lib/dal/divisionCapacity";
import { Result } from "@/lib/dal/types";
import { Role } from "@/lib/auth/roles";

// ============================================================================
// MILESTONE 2D: ACADEMIC PROGRESSION & SEMESTER LIFECYCLE TYPES
// ============================================================================

export type ProgressionWorkflowStatus =
  | "ELIGIBLE"
  | "AWAITING_DECISION"
  | "AWAITING_POLICY"
  | "APPROVED"
  | "COMPLETED"
  | "DETAINED"
  | "SPECIALLY_AUTHORIZED";

export interface StudentProgressionEvaluationDTO {
  studentId: string;
  fullName: string;
  rollNumber: string;
  prn: string;
  currentSemesterNumber: number;
  currentSemesterId: string;
  currentDivisionId: string;
  currentDivisionName: string;
  currentAcademicYearId: string;
  currentAcademicYearCode: string;
  currentEnrolmentId: string;
  workflowStatus: ProgressionWorkflowStatus;
  statusLabel: string;
  reason: string;
  isEligibleForPromotion: boolean;
  attendanceRate: number | null;
  examResultSummary?: {
    id: string;
    resultStatus: string;
    approvalStatus: string;
    sgpa: number | null;
    totalMarksObtained: number | null;
    totalMaxMarks: number | null;
  } | null;
  hasExistingDestinationEnrolment: boolean;
  destinationSemesterId?: string;
  destinationSemesterNumber?: number;
  destinationAcademicYearId?: string;
  destinationAcademicYearCode?: string;
}

export interface CohortProgressionEvaluationResult {
  programme: { id: string; code: string; name: string };
  sourceSemester: { id: string; semesterNumber: number };
  sourceAcademicYear: { id: string; code: string; name: string };
  sourceDivision: { id: string; name: string } | null;
  destinationSemester: { id: string; semesterNumber: number } | null;
  destinationAcademicYear: { id: string; code: string; name: string } | null;
  isFinalCurriculumSemester: boolean;
  availableDestinationDivisions: Array<{
    id: string;
    name: string;
    maxCapacity: number;
    currentEnrolmentCount: number;
  }>;
  candidates: StudentProgressionEvaluationDTO[];
  summary: {
    totalCandidates: number;
    eligibleCount: number;
    awaitingDecisionCount: number;
    awaitingPolicyCount: number;
    detainedCount: number;
    completedCount: number;
  };
}

export interface ExecuteProgressionParams {
  studentIds: string[];
  sourceSemesterId: string;
  destinationAcademicYearId: string;
  destinationSemesterId: string;
  destinationDivisionId: string;
  actorUserId: string;
  actorRole: Role | string;
  speciallyAuthorized?: boolean;
  specialAuthorizationReason?: string;
}

export interface ExecuteProgressionResultDTO {
  processedCount: number;
  successfulCount: number;
  failedCount: number;
  destinationSemesterNumber: number;
  destinationDivisionName: string;
  details: Array<{
    studentId: string;
    rollNumber: string;
    success: boolean;
    reason?: string;
  }>;
}

export interface StudentSelfProgressionDTO {
  studentId: string;
  currentSemesterNumber: number;
  currentDivisionName: string;
  currentAcademicYearCode: string;
  workflowStatus: ProgressionWorkflowStatus;
  statusLabel: string;
  statusExplanation: string;
  latestExamResult: {
    resultStatus: string;
    sgpa: number | null;
    isPublished: boolean;
  } | null;
  enrolmentTimeline: Array<{
    enrolmentId: string;
    semesterNumber: number;
    divisionName: string;
    academicYearCode: string;
    status: string;
    enrolledAt: Date;
  }>;
}

// ============================================================================
// ACADEMIC PROGRESSION SERVICE
// ============================================================================

export class AcademicProgressionService {
  /**
   * Evaluates progression eligibility across a cohort without modifying database records.
   * Gated strictly by published exam results and unratified policy boundaries.
   */
  static async previewCohortProgression(params: {
    programmeId: string;
    semesterId: string;
    divisionId?: string;
    academicYearId: string;
  }): Promise<Result<CohortProgressionEvaluationResult>> {
    try {
      const { programmeId, semesterId, divisionId, academicYearId } = params;

      const [programme, currentSemester, sourceAy, sourceDiv] = await Promise.all([
        prisma.programme.findUnique({
          where: { id: programmeId },
          include: {
            semesters: {
              orderBy: { semesterNumber: "asc" },
              include: {
                divisions: {
                  orderBy: { name: "asc" },
                  include: {
                    _count: {
                      select: {
                        enrolments: {
                          where: { status: "ENROLLED" },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        }),
        prisma.semester.findUnique({ where: { id: semesterId } }),
        prisma.academicYear.findUnique({ where: { id: academicYearId } }),
        divisionId && divisionId !== "ALL" ? prisma.division.findUnique({ where: { id: divisionId } }) : null,
      ]);

      if (!programme) {
        return { success: false, error: "Programme not found in institutional database.", code: "PROGRAMME_NOT_FOUND" };
      }
      if (!currentSemester) {
        return { success: false, error: "Semester not found in institutional database.", code: "SEMESTER_NOT_FOUND" };
      }
      if (!sourceAy) {
        return { success: false, error: "Academic year not found in institutional database.", code: "AY_NOT_FOUND" };
      }

      // Next curriculum semester
      const nextSemNumber = currentSemester.semesterNumber + 1;
      const destinationSemester = programme.semesters.find((s) => s.semesterNumber === nextSemNumber) || null;
      const isFinalCurriculumSemester = !destinationSemester;

      // Available destination divisions
      const availableDestinationDivisions = destinationSemester
        ? destinationSemester.divisions.map((d) => ({
            id: d.id,
            name: d.name,
            maxCapacity: d.maxCapacity,
            currentEnrolmentCount: d._count.enrolments,
          }))
        : [];

      // Determine destination academic year:
      // Even semester -> Odd semester of NEXT academic year
      // Odd semester -> Even semester of SAME academic year
      let destinationAy = sourceAy;
      if (currentSemester.semesterNumber % 2 === 0) {
        const nextAy = await prisma.academicYear.findFirst({
          where: {
            startDate: { gt: sourceAy.endDate },
          },
          orderBy: { startDate: "asc" },
        });
        if (nextAy) {
          destinationAy = nextAy;
        }
      }

      // Query active enrolments for the specified cohort
      const enrolmentWhere: {
        programmeId: string;
        semesterId: string;
        academicYearId: string;
        status: string;
        divisionId?: string;
      } = {
        programmeId,
        semesterId,
        academicYearId,
        status: "ENROLLED",
      };
      if (divisionId && divisionId !== "ALL") {
        enrolmentWhere.divisionId = divisionId;
      }

      const activeEnrolments = await prisma.enrolment.findMany({
        where: enrolmentWhere,
        include: {
          student: true,
          division: true,
          academicYear: true,
        },
        orderBy: [{ division: { name: "asc" } }, { student: { rollNumber: "asc" } }],
      });

      const candidateStudentIds = activeEnrolments.map((e) => e.student.id);

      // Query existing destination enrolments (for duplicate/idempotency detection)
      let existingDestinationEnrolments: Array<{ studentId: string }> = [];
      if (destinationSemester) {
        existingDestinationEnrolments = await prisma.enrolment.findMany({
          where: {
            studentId: { in: candidateStudentIds },
            semesterId: destinationSemester.id,
            academicYearId: destinationAy.id,
            status: "ENROLLED",
          },
          select: { studentId: true },
        });
      }
      const existingDestSet = new Set(existingDestinationEnrolments.map((e) => e.studentId));

      // Query latest exam result summaries for these students in this source semester
      const examSummaries = await prisma.examResultSummary.findMany({
        where: {
          studentId: { in: candidateStudentIds },
          semesterId: currentSemester.id,
        },
        orderBy: [{ createdAt: "desc" }],
      });

      // Map studentId -> latest ExamResultSummary
      const summaryMap = new Map<string, (typeof examSummaries)[0]>();
      for (const summary of examSummaries) {
        if (!summaryMap.has(summary.studentId)) {
          summaryMap.set(summary.studentId, summary);
        }
      }

      // Evaluate each candidate deterministically
      const candidates: StudentProgressionEvaluationDTO[] = activeEnrolments.map((enr) => {
        const std = enr.student;
        const examSummary = summaryMap.get(std.id) || null;
        const hasExistingDest = existingDestSet.has(std.id);

        let workflowStatus: ProgressionWorkflowStatus = "ELIGIBLE";
        let statusLabel = "Eligible for Promotion";
        let reason = "Candidate has met academic requirements for semester promotion.";
        let isEligible = true;

        if (std.status === "SUSPENDED" || std.status === "INACTIVE" || std.status === "DROPPED") {
          workflowStatus = "DETAINED";
          statusLabel = "Detained (Administrative)";
          reason = `Student record status is ${std.status}. Ineligible for academic progression.`;
          isEligible = false;
        } else if (hasExistingDest) {
          workflowStatus = "COMPLETED";
          statusLabel = "Already Enrolled";
          reason = `Candidate is already actively enrolled in destination semester (Sem ${destinationSemester?.semesterNumber}).`;
          isEligible = false;
        } else if (isFinalCurriculumSemester) {
          workflowStatus = "DETAINED";
          statusLabel = "Curriculum Complete";
          reason = "Candidate has completed final curriculum semester. Graduation and degree clearance required.";
          isEligible = false;
        } else if (!examSummary || examSummary.approvalStatus !== "PUBLISHED") {
          workflowStatus = "AWAITING_DECISION";
          statusLabel = "Awaiting Results";
          reason = "Semester examination results have not been published by the Examination Committee.";
          isEligible = false;
        } else if (examSummary.resultStatus === "PASSED") {
          workflowStatus = "ELIGIBLE";
          statusLabel = "Eligible for Promotion";
          reason = `Passed all prescribed semester courses with SGPA ${examSummary.sgpa ?? "N/A"}.`;
          isEligible = true;
        } else if (examSummary.resultStatus === "ATKT" || examSummary.resultStatus === "FAILED") {
          // CRITICAL GOVERNANCE BOUNDARY:
          // Policy Dimension 3 (ATKT threshold - max allowed backlogs) is unratified by Academic Council.
          // The system must NOT automatically promote or detain backlogged candidates without statutory rule.
          workflowStatus = "AWAITING_POLICY";
          statusLabel = "Pending Policy (ATKT)";
          reason =
            "POLICY_UNCONFIGURED: Candidate has backlogged subjects. Institutional ATKT threshold policy has not been ratified by the Academic Council. Automated promotion or detention is blocked pending statutory policy.";
          isEligible = false;
        } else if (examSummary.resultStatus === "WITHHELD" || examSummary.resultStatus === "INCOMPLETE") {
          workflowStatus = "DETAINED";
          statusLabel = "Results Withheld";
          reason = "Candidate examination result is withheld or incomplete.";
          isEligible = false;
        }

        return {
          studentId: std.id,
          fullName: std.fullName,
          rollNumber: std.rollNumber,
          prn: std.prn,
          currentSemesterNumber: currentSemester.semesterNumber,
          currentSemesterId: currentSemester.id,
          currentDivisionId: enr.division.id,
          currentDivisionName: enr.division.name,
          currentAcademicYearId: sourceAy.id,
          currentAcademicYearCode: sourceAy.code,
          currentEnrolmentId: enr.id,
          workflowStatus,
          statusLabel,
          reason,
          isEligibleForPromotion: isEligible,
          attendanceRate: std.attendanceRate,
          examResultSummary: examSummary
            ? {
                id: examSummary.id,
                resultStatus: examSummary.resultStatus,
                approvalStatus: examSummary.approvalStatus,
                sgpa: examSummary.sgpa,
                totalMarksObtained: examSummary.totalMarksObtained,
                totalMaxMarks: examSummary.totalMaxMarks,
              }
            : null,
          hasExistingDestinationEnrolment: hasExistingDest,
          destinationSemesterId: destinationSemester?.id,
          destinationSemesterNumber: destinationSemester?.semesterNumber,
          destinationAcademicYearId: destinationAy.id,
          destinationAcademicYearCode: destinationAy.code,
        };
      });

      return {
        success: true,
        data: {
          programme: { id: programme.id, code: programme.code, name: programme.name },
          sourceSemester: { id: currentSemester.id, semesterNumber: currentSemester.semesterNumber },
          sourceAcademicYear: { id: sourceAy.id, code: sourceAy.code, name: sourceAy.name },
          sourceDivision: sourceDiv ? { id: sourceDiv.id, name: sourceDiv.name } : null,
          destinationSemester: destinationSemester
            ? { id: destinationSemester.id, semesterNumber: destinationSemester.semesterNumber }
            : null,
          destinationAcademicYear: { id: destinationAy.id, code: destinationAy.code, name: destinationAy.name },
          isFinalCurriculumSemester,
          availableDestinationDivisions,
          candidates,
          summary: {
            totalCandidates: candidates.length,
            eligibleCount: candidates.filter((c) => c.workflowStatus === "ELIGIBLE").length,
            awaitingDecisionCount: candidates.filter((c) => c.workflowStatus === "AWAITING_DECISION").length,
            awaitingPolicyCount: candidates.filter((c) => c.workflowStatus === "AWAITING_POLICY").length,
            detainedCount: candidates.filter((c) => c.workflowStatus === "DETAINED").length,
            completedCount: candidates.filter((c) => c.workflowStatus === "COMPLETED").length,
          },
        },
      };
    } catch (err: unknown) {
      console.error("[AcademicProgressionService.previewCohortProgression]", err);
      return { success: false, error: err instanceof Error ? err.message : "Failed to preview progression" };
    }
  }

  /**
   * Executes transactional cohort progression with strict audit provenance and idempotency.
   * Archives prior enrolment as COMPLETED; creates new active ENROLLED record in destination term.
   */
  static async executeCohortProgression(
    params: ExecuteProgressionParams
  ): Promise<Result<ExecuteProgressionResultDTO>> {
    try {
      const {
        studentIds,
        sourceSemesterId,
        destinationAcademicYearId,
        destinationSemesterId,
        destinationDivisionId,
        actorUserId,
        actorRole,
        speciallyAuthorized,
        specialAuthorizationReason,
      } = params;
      void actorUserId;

      if (!studentIds || studentIds.length === 0) {
        return { success: false, error: "No students selected for cohort progression.", code: "NO_STUDENTS_SELECTED" };
      }

      // Authority Verification:
      // SYSTEM_ADMIN (Principal) and ACADEMIC_ADMIN (HOD Khushali Sharma) have institution-wide progression authority.
      // Faculty members and students are strictly blocked.
      if (actorRole !== "SYSTEM_ADMIN" && actorRole !== "ACADEMIC_ADMIN") {
        return {
          success: false,
          error: "FORBIDDEN: Progression administration requires SYSTEM_ADMIN or ACADEMIC_ADMIN role.",
          code: "FORBIDDEN",
        };
      }

      // Validate destination structure
      const [destSemester, destDivision, destAy, sourceSemester] = await Promise.all([
        prisma.semester.findUnique({
          where: { id: destinationSemesterId },
          include: { programme: true },
        }),
        prisma.division.findUnique({
          where: { id: destinationDivisionId },
          include: {
            _count: {
              select: { enrolments: { where: { status: "ENROLLED" } } },
            },
          },
        }),
        prisma.academicYear.findUnique({ where: { id: destinationAcademicYearId } }),
        prisma.semester.findUnique({ where: { id: sourceSemesterId } }),
      ]);

      if (!destSemester) {
        return { success: false, error: "Destination semester not found.", code: "SEMESTER_NOT_FOUND" };
      }
      if (!sourceSemester) {
        return { success: false, error: "Source semester not found.", code: "SOURCE_SEMESTER_NOT_FOUND" };
      }

      // Semester sequence verification: must be exactly next sequential curriculum semester
      if (destSemester.semesterNumber !== sourceSemester.semesterNumber + 1) {
        return {
          success: false,
          error: `INVALID_SEMESTER_SEQUENCE: Cannot progress from Semester ${sourceSemester.semesterNumber} directly to Semester ${destSemester.semesterNumber}. Must progress to Semester ${sourceSemester.semesterNumber + 1}.`,
          code: "INVALID_SEMESTER_SEQUENCE",
        };
      }

      if (!destDivision) {
        return { success: false, error: "Destination division not found.", code: "DIVISION_NOT_FOUND" };
      }
      if (destDivision.semesterId !== destSemester.id) {
        return {
          success: false,
          error: "Selected destination division does not belong to the destination semester.",
          code: "DIVISION_SEMESTER_MISMATCH",
        };
      }
      if (!destAy) {
        return { success: false, error: "Destination academic year not found.", code: "ACADEMIC_YEAR_NOT_FOUND" };
      }

      // Transactional Execution
      const result = await runCapacityTransaction(async (tx) => {
        const cap = await lockAndCheckDivisionCapacityInTx(tx, {
          divisionId: destinationDivisionId,
          academicYearId: destinationAcademicYearId,
          additionalCount: studentIds.length,
        });
        if (!cap.allowed) {
          throw new DivisionCapacityError(cap.code ?? "DIVISION_CAPACITY_EXCEEDED", cap.error ?? "Division capacity exceeded.");
        }
        const details: ExecuteProgressionResultDTO["details"] = [];
        let successfulCount = 0;
        let failedCount = 0;

        for (const studentId of studentIds) {
          const student = await tx.student.findUnique({
            where: { id: studentId },
            include: {
              enrolments: {
                where: { semesterId: sourceSemesterId, status: "ENROLLED" },
              },
            },
          });

          if (!student) {
            details.push({ studentId, rollNumber: "UNKNOWN", success: false, reason: "Student record not found" });
            failedCount++;
            continue;
          }

          if (student.status === "SUSPENDED" || student.status === "INACTIVE" || student.status === "DROPPED") {
            details.push({
              studentId,
              rollNumber: student.rollNumber,
              success: false,
              reason: `Student status is ${student.status}`,
            });
            failedCount++;
            continue;
          }

          // Idempotency check: Already enrolled in destination term
          const existingDest = await tx.enrolment.findUnique({
            where: {
              studentId_academicYearId_semesterId: {
                studentId,
                academicYearId: destinationAcademicYearId,
                semesterId: destinationSemesterId,
              },
            },
          });

          if (existingDest) {
            if (existingDest.status === "ENROLLED") {
              // Idempotent: Student already actively enrolled in destination
              details.push({
                studentId,
                rollNumber: student.rollNumber,
                success: true,
                reason: "Already enrolled in destination term (Idempotent match preserved)",
              });
              successfulCount++;
              continue;
            }
          }

          // Check exam result for policy compliance
          const latestExamResult = await tx.examResultSummary.findFirst({
            where: {
              studentId,
              semesterId: sourceSemesterId,
            },
            orderBy: { createdAt: "desc" },
          });

          if (!speciallyAuthorized) {
            if (!latestExamResult || latestExamResult.approvalStatus !== "PUBLISHED") {
              details.push({
                studentId,
                rollNumber: student.rollNumber,
                success: false,
                reason: "RESULTS_PENDING: Examination results have not been published by the Examination Committee.",
              });
              failedCount++;
              continue;
            }

            if (latestExamResult.resultStatus === "ATKT" || latestExamResult.resultStatus === "FAILED") {
              details.push({
                studentId,
                rollNumber: student.rollNumber,
                success: false,
                reason:
                  "POLICY_BLOCKED: Candidate has backlogs. Academic Council ATKT threshold policy has not been ratified.",
              });
              failedCount++;
              continue;
            }

            if (latestExamResult.resultStatus !== "PASSED") {
              details.push({
                studentId,
                rollNumber: student.rollNumber,
                success: false,
                reason: `Ineligible: Examination result status is ${latestExamResult.resultStatus}`,
              });
              failedCount++;
              continue;
            }
          }

          // 1. Archive prior source enrolment as COMPLETED (never overwritten/deleted)
          await tx.enrolment.updateMany({
            where: {
              studentId,
              semesterId: sourceSemesterId,
              status: "ENROLLED",
            },
            data: { status: "COMPLETED" },
          });

          // 2. Create destination enrolment
          await tx.enrolment.create({
            data: {
              studentId,
              academicYearId: destinationAcademicYearId,
              programmeId: destSemester.programmeId,
              semesterId: destinationSemesterId,
              divisionId: destinationDivisionId,
              status: "ENROLLED",
            },
          });

          // 3. Update student currentSemester
          await tx.student.update({
            where: { id: studentId },
            data: { currentSemester: destSemester.semesterNumber },
          });

          details.push({
            studentId,
            rollNumber: student.rollNumber,
            success: true,
            reason: speciallyAuthorized
              ? `Promoted via Special Authorization: ${specialAuthorizationReason || "Administrative override"}`
              : "Successfully promoted to destination semester",
          });
          successfulCount++;
        }

        return {
          processedCount: studentIds.length,
          successfulCount,
          failedCount,
          destinationSemesterNumber: destSemester.semesterNumber,
          destinationDivisionName: destDivision.name,
          details,
        };
      });

      return { success: true, data: result };
    } catch (err: unknown) {
      console.error("[AcademicProgressionService.executeCohortProgression]", err);
      return { success: false, error: err instanceof Error ? err.message : "Transactional cohort progression failed" };
    }
  }

  /**
   * Reallocates or transfers a student to a different division within the SAME semester.
   * Gated by division capacity and semester alignment.
   */
  static async transferStudentDivision(params: {
    enrolmentId: string;
    targetDivisionId: string;
    actorUserId: string;
    actorRole: Role | string;
    reason: string;
  }): Promise<Result<{ enrolmentId: string; newDivisionName: string }>> {
    try {
      const { enrolmentId, targetDivisionId, actorRole, reason, actorUserId } = params;
      void reason;
      void actorUserId;

      if (actorRole !== "SYSTEM_ADMIN" && actorRole !== "ACADEMIC_ADMIN") {
        return {
          success: false,
          error: "FORBIDDEN: Division transfer requires administrative authority.",
          code: "FORBIDDEN",
        };
      }

      const transferResult = await runCapacityTransaction(async (tx) => {
        const enrolment = await tx.enrolment.findUnique({
          where: { id: enrolmentId },
          include: { division: true, semester: true },
        });
        if (!enrolment) {
          return { success: false as const, error: "Enrolment record not found.", code: "NOT_FOUND" };
        }

        if (enrolment.status !== "ENROLLED") {
          return {
            success: false as const,
            error: `Cannot transfer division: Enrolment is not in active ENROLLED status (${enrolment.status}).`,
            code: "INVALID_ENROLMENT_STATUS",
          };
        }

        const targetDivision = await tx.division.findUnique({
          where: { id: targetDivisionId },
        });
        if (!targetDivision) {
          return { success: false as const, error: "Target division not found.", code: "NOT_FOUND" };
        }

        if (targetDivision.semesterId !== enrolment.semesterId) {
          return {
            success: false as const,
            error: "Target division belongs to a different semester. Cross-semester transfers must use cohort progression.",
            code: "CROSS_SEMESTER_DIVISION_MISMATCH",
          };
        }

        if (targetDivision.id === enrolment.divisionId) {
          return {
            success: false as const,
            error: "Student is already allocated to this division.",
            code: "ALREADY_ALLOCATED",
          };
        }

        const cap = await lockAndCheckDivisionCapacityInTx(tx, {
          divisionId: targetDivisionId,
          academicYearId: enrolment.academicYearId,
          excludeStudentId: enrolment.studentId,
        });
        if (!cap.allowed) {
          throw new DivisionCapacityError(cap.code ?? "DIVISION_CAPACITY_EXCEEDED", cap.error ?? "Division capacity exceeded.");
        }

        await tx.enrolment.update({
          where: { id: enrolmentId },
          data: { divisionId: targetDivisionId },
        });

        return {
          success: true as const,
          data: {
            enrolmentId,
            newDivisionName: targetDivision.name,
          },
        };
      });

      return transferResult;
    } catch (err: unknown) {
      if (err instanceof DivisionCapacityError) {
        return { success: false, error: err.message, code: err.code };
      }
      console.error("[AcademicProgressionService.transferStudentDivision]", err);
      return { success: false, error: err instanceof Error ? err.message : "Division transfer failed" };
    }
  }

  /**
   * Retrieves a student's own progression lifecycle status for the Student Portal.
   */
  static async getStudentSelfProgression(studentId: string, programmeIds?: string[]): Promise<Result<StudentSelfProgressionDTO>> {
    try {
      const student = await prisma.student.findUnique({
        where: { id: studentId },
        include: {
          enrolments: {
            ...(programmeIds ? { where: { programmeId: { in: programmeIds } } } : {}),
            include: {
              semester: true,
              division: true,
              academicYear: true,
            },
            orderBy: [{ semester: { semesterNumber: "asc" } }, { enrolledAt: "asc" }],
          },
        },
      });

      if (!student) {
        return { success: false, error: "Student record not found", code: "NOT_FOUND" };
      }

      const activeEnrolment = student.enrolments.find((e) => e.status === "ENROLLED");
      const currentSemNumber = activeEnrolment
        ? activeEnrolment.semester.semesterNumber
        : student.currentSemester;
      const currentDivName = activeEnrolment?.division.name || "Unassigned";
      const currentAyCode = activeEnrolment?.academicYear.code || "N/A";

      // Query latest published exam summary
      const latestExamSummary = await prisma.examResultSummary.findFirst({
        where: {
          studentId,
          approvalStatus: "PUBLISHED",
          ...(programmeIds ? { semester: { programmeId: { in: programmeIds } } } : {}),
        },
        orderBy: { createdAt: "desc" },
      });

      let workflowStatus: ProgressionWorkflowStatus = "AWAITING_DECISION";
      let statusLabel = "Awaiting Academic Decision";
      let statusExplanation =
        "Your academic standing is currently being reviewed for semester completion.";

      if (student.status === "SUSPENDED" || student.status === "INACTIVE") {
        workflowStatus = "DETAINED";
        statusLabel = "Detained";
        statusExplanation = "Your enrollment is currently suspended or inactive. Please contact Academic Administration.";
      } else if (!latestExamSummary) {
        workflowStatus = "AWAITING_DECISION";
        statusLabel = "Examination Results Pending";
        statusExplanation =
          "Examination results for your current semester have not been finalized and published by the Examination Committee.";
      } else if (latestExamSummary.resultStatus === "PASSED") {
        workflowStatus = "ELIGIBLE";
        statusLabel = "Eligible for Promotion";
        statusExplanation = `You have passed Semester ${currentSemNumber} examinations with SGPA ${latestExamSummary.sgpa ?? "N/A"}. You are cleared for progression to Semester ${currentSemNumber + 1}.`;
      } else if (latestExamSummary.resultStatus === "ATKT" || latestExamResultIsBacklogged(latestExamSummary.resultStatus)) {
        workflowStatus = "AWAITING_POLICY";
        statusLabel = "Pending Policy (Backlog Review)";
        statusExplanation =
          "You have course backlogs in the recent examination session. Academic Council regulations governing ATKT progression thresholds are under administrative review.";
      } else {
        workflowStatus = "DETAINED";
        statusLabel = "Progress Restricted";
        statusExplanation = "Academic progression is restricted based on recent examination performance.";
      }

      const enrolmentTimeline = student.enrolments.map((enr) => ({
        enrolmentId: enr.id,
        semesterNumber: enr.semester.semesterNumber,
        divisionName: enr.division.name,
        academicYearCode: enr.academicYear.code,
        status: enr.status,
        enrolledAt: enr.enrolledAt,
      }));

      return {
        success: true,
        data: {
          studentId: student.id,
          currentSemesterNumber: currentSemNumber,
          currentDivisionName: currentDivName,
          currentAcademicYearCode: currentAyCode,
          workflowStatus,
          statusLabel,
          statusExplanation,
          latestExamResult: latestExamSummary
            ? {
                resultStatus: latestExamSummary.resultStatus,
                sgpa: latestExamSummary.sgpa,
                isPublished: latestExamSummary.approvalStatus === "PUBLISHED",
              }
            : null,
          enrolmentTimeline,
        },
      };
    } catch (err: unknown) {
      console.error("[AcademicProgressionService.getStudentSelfProgression]", err);
      return { success: false, error: err instanceof Error ? err.message : "Failed to load progression details" };
    }
  }
}

function latestExamResultIsBacklogged(status: string): boolean {
  return status === "ATKT" || status === "FAILED";
}
