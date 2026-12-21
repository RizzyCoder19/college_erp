import prisma from "@/lib/db";
import { Result } from "@/lib/dal/types";
import {
  DeletionRequestRepository,
  DeletionRequestDTO,
  DeletionEntityType,
  DeletionRequestStatus,
  sanitizeErrorMessage,
} from "@/lib/dal/deletionRequestRepository";
import { StudentRepository } from "@/lib/dal/studentRepository";
import { FacultyRepository } from "@/lib/dal/facultyRepository";
import { AcademicRepository } from "@/lib/dal/academicRepository";
import { CalendarRepository } from "@/lib/dal/calendarRepository";
import type { AuthenticatedUser } from "@/lib/auth/session";

export interface SubmitDeletionRequestInput {
  entityType: DeletionEntityType;
  targetRecordId: string;
  reason: string;
}

export interface TargetEntityDetails {
  exists: boolean;
  canonicalId: string;
  summary: string;
  isSafeToDelete: boolean;
  blockReason?: string;
}

export type DeletionActor = Pick<AuthenticatedUser, "id" | "role" | "fullName"> | {
  id: string;
  role: string;
  fullName?: string;
};

export class DeletionRequestService {
  /**
   * Inspects target entity to establish existence, canonical ID, descriptive summary,
   * and pre-flight retention dependencies.
   *
   * SAFE RELATION PATH:
   * Student has NO direct department or programme relation.
   * Enrolments relation is used: enrolments -> programme -> department.
   */
  static async inspectTargetEntity(
    entityType: DeletionEntityType,
    targetRecordId: string
  ): Promise<Result<TargetEntityDetails>> {
    try {
      if (entityType === "STUDENT") {
        let student = await prisma.student.findUnique({
          where: { id: targetRecordId },
          include: {
            enrolments: {
              include: {
                programme: {
                  include: {
                    department: true,
                  },
                },
                semester: true,
                division: true,
              },
              orderBy: { enrolledAt: "desc" },
              take: 1,
            },
          },
        });

        if (!student) {
          student = await prisma.student.findFirst({
            where: { OR: [{ prn: targetRecordId }, { rollNumber: targetRecordId }] },
            include: {
              enrolments: {
                include: {
                  programme: {
                    include: {
                      department: true,
                    },
                  },
                  semester: true,
                  division: true,
                },
                orderBy: { enrolledAt: "desc" },
                take: 1,
              },
            },
          });
        }

        if (!student) {
          return { success: false, error: "Target student not found.", code: "NOT_FOUND" };
        }

        // Check full institutional retention dependencies
        const [invoiceCount, receiptCount, attendanceCount, examCount, docCount] = await Promise.all([
          prisma.studentFeeInvoice.count({ where: { studentId: student.id } }),
          prisma.feeReceipt.count({ where: { studentId: student.id } }),
          prisma.attendanceRecord.count({ where: { studentId: student.id } }),
          prisma.studentAssessmentEntry.count({ where: { studentId: student.id } }),
          prisma.studentDocument.count({ where: { studentId: student.id } }),
        ]);

        const hasHistorical =
          invoiceCount > 0 ||
          receiptCount > 0 ||
          attendanceCount > 0 ||
          examCount > 0 ||
          docCount > 0;

        const reasons: string[] = [];
        if (invoiceCount > 0) reasons.push(`${invoiceCount} fee invoice(s)`);
        if (receiptCount > 0) reasons.push(`${receiptCount} fee receipt(s)`);
        if (attendanceCount > 0) reasons.push(`${attendanceCount} attendance record(s)`);
        if (examCount > 0) reasons.push(`${examCount} exam entry(ies)`);
        if (docCount > 0) reasons.push(`${docCount} compliance document(s)`);

        const blockReason = hasHistorical
          ? `Historical records exist (${reasons.join(", ")}). Statutory audit records cannot be deleted.`
          : undefined;

        const activeEnrolment = student.enrolments?.[0];
        const progInfo = activeEnrolment?.programme
          ? `${activeEnrolment.programme.code || activeEnrolment.programme.name}`
          : null;
        const semInfo = activeEnrolment?.semester
          ? `Sem ${activeEnrolment.semester.semesterNumber}`
          : null;
        const divInfo = activeEnrolment?.division ? `(${activeEnrolment.division.name})` : null;

        let details = `PRN: ${student.prn}, Roll: ${student.rollNumber || "N/A"}`;
        if (progInfo) details += ` • ${progInfo}`;
        if (semInfo) details += ` ${semInfo}`;
        if (divInfo) details += ` ${divInfo}`;

        return {
          success: true,
          data: {
            exists: true,
            canonicalId: student.id,
            summary: `${student.fullName} (${details})`,
            isSafeToDelete: !hasHistorical,
            blockReason,
          },
        };
      }

      if (entityType === "STAFF") {
        let staff = await prisma.staff.findUnique({
          where: { id: targetRecordId },
          include: { department: true },
        });

        if (!staff) {
          staff = await prisma.staff.findFirst({
            where: { employeeId: targetRecordId },
            include: { department: true },
          });
        }

        if (!staff) {
          return { success: false, error: "Target faculty/staff member not found.", code: "NOT_FOUND" };
        }

        const [assignmentCount, attendanceCount, noticeCount] = await Promise.all([
          prisma.teachingAssignment.count({ where: { staffId: staff.id } }),
          prisma.attendanceSession.count({ where: { facultyId: staff.id } }),
          prisma.institutionalNotice.count({ where: { authorStaffId: staff.id } }),
        ]);

        const hasHistorical = assignmentCount > 0 || attendanceCount > 0 || noticeCount > 0;
        const reasons: string[] = [];
        if (assignmentCount > 0) reasons.push(`${assignmentCount} teaching assignment(s)`);
        if (attendanceCount > 0) reasons.push(`${attendanceCount} attendance session(s)`);
        if (noticeCount > 0) reasons.push(`${noticeCount} authored notice(s)`);

        const blockReason = hasHistorical
          ? `Historical academic records exist (${reasons.join(", ")}).`
          : undefined;

        const deptInfo = staff.department?.name ? ` • ${staff.department.name}` : "";

        return {
          success: true,
          data: {
            exists: true,
            canonicalId: staff.id,
            summary: `${staff.fullName} (ID: ${staff.employeeId}, ${staff.designation || "Faculty"}${deptInfo})`,
            isSafeToDelete: !hasHistorical,
            blockReason,
          },
        };
      }

      if (entityType === "DIVISION") {
        const division = await prisma.division.findUnique({
          where: { id: targetRecordId },
          include: {
            semester: { include: { programme: true } },
            _count: {
              select: {
                enrolments: true,
                teachingAssignments: true,
                TimetableEntry: true,
                AttendanceSession: true,
              },
            },
          },
        });

        if (!division) {
          return { success: false, error: "Target division not found.", code: "NOT_FOUND" };
        }

        const inUse =
          division._count.enrolments > 0 ||
          division._count.teachingAssignments > 0 ||
          division._count.TimetableEntry > 0 ||
          division._count.AttendanceSession > 0;

        const reasons: string[] = [];
        if (division._count.enrolments > 0) reasons.push(`${division._count.enrolments} student enrolment(s)`);
        if (division._count.teachingAssignments > 0) reasons.push(`${division._count.teachingAssignments} teaching assignment(s)`);
        if (division._count.TimetableEntry > 0) reasons.push(`${division._count.TimetableEntry} timetable entry(ies)`);
        if (division._count.AttendanceSession > 0) reasons.push(`${division._count.AttendanceSession} attendance session(s)`);

        const blockReason = inUse
          ? `Division is active and has associated records (${reasons.join(", ")}).`
          : undefined;

        const progCode = division.semester?.programme?.code || "PROG";
        const semNum = division.semester?.semesterNumber || 1;

        return {
          success: true,
          data: {
            exists: true,
            canonicalId: division.id,
            summary: `Division ${division.name} (${progCode} Sem ${semNum})`,
            isSafeToDelete: !inUse,
            blockReason,
          },
        };
      }

      if (entityType === "ACADEMIC_EVENT") {
        const event = await prisma.academicEvent.findUnique({
          where: { id: targetRecordId },
          include: { department: true, academicYear: true },
        });

        if (!event) {
          return { success: false, error: "Target calendar event not found.", code: "NOT_FOUND" };
        }

        // Retention policy: Published events that have already occurred or are archived cannot be deleted
        const hasOccurred = event.status === "PUBLISHED" && new Date(event.startDate).getTime() < Date.now();
        const isArchived = event.status === "ARCHIVED";

        let blockReason: string | undefined;
        if (hasOccurred) {
          blockReason = "Published calendar events that have already occurred are preserved as institutional history.";
        } else if (isArchived) {
          blockReason = "Archived calendar events are preserved for statutory and accreditation compliance.";
        }

        const isSafeToDelete = !hasOccurred && !isArchived;
        const deptInfo = event.department?.code ? ` [${event.department.code}]` : " [Campus-Wide]";

        return {
          success: true,
          data: {
            exists: true,
            canonicalId: event.id,
            summary: `${event.title} (${event.eventType}${deptInfo} • ${event.status})`,
            isSafeToDelete,
            blockReason,
          },
        };
      }

      return { success: false, error: `Unsupported entity type: ${entityType}`, code: "INVALID_ENTITY_TYPE" };
    } catch (error: unknown) {
      console.error("[DeletionRequestService.inspectTargetEntity Error]", error);
      return {
        success: false,
        error: sanitizeErrorMessage(error, "Failed to inspect target entity."),
        code: "INSPECTION_ERROR",
      };
    }
  }

  /**
   * Submits an institutional deletion request.
   * Only ACADEMIC_ADMIN (HOD) or SYSTEM_ADMIN is authorized to submit.
   */
  static async submitRequest(
    actor: DeletionActor,
    input: SubmitDeletionRequestInput
  ): Promise<Result<DeletionRequestDTO>> {
    try {
      if (actor.role !== "ACADEMIC_ADMIN" && actor.role !== "SYSTEM_ADMIN") {
        return {
          success: false,
          error: "Access denied. Only institutional administrators may submit deletion requests.",
          code: "FORBIDDEN",
        };
      }

      if (!input.reason || input.reason.trim().length < 5) {
        return {
          success: false,
          error: "A meaningful justification reason (at least 5 characters) is required.",
          code: "INVALID_REASON",
        };
      }

      // Pre-flight target inspection
      const inspection = await this.inspectTargetEntity(input.entityType, input.targetRecordId);
      if (!inspection.success || !inspection.data) {
        return {
          success: false,
          error: inspection.error || "Target entity does not exist.",
          code: inspection.code || "NOT_FOUND",
        };
      }

      const { canonicalId, summary, isSafeToDelete, blockReason } = inspection.data;

      // Check duplicate pending request
      const existingPending = await DeletionRequestRepository.findPendingByTarget(
        input.entityType,
        canonicalId
      );
      if (existingPending) {
        return {
          success: false,
          error: `A pending deletion request already exists for this ${input.entityType.toLowerCase()} (Request ID: ${existingPending.id}).`,
          code: "DUPLICATE_PENDING_REQUEST",
        };
      }

      // Pre-flight retention check: prevent request if entity has historical records
      if (!isSafeToDelete && blockReason) {
        return {
          success: false,
          error: `Cannot submit deletion request: target ${input.entityType.toLowerCase()} cannot be deleted because ${blockReason}`,
          code: "TARGET_HAS_HISTORICAL_RECORDS",
        };
      }

      return await DeletionRequestRepository.createRequest({
        entityType: input.entityType,
        targetRecordId: canonicalId,
        targetRecordSummary: summary,
        reason: input.reason.trim(),
        requesterId: actor.id,
      });
    } catch (error: unknown) {
      console.error("[DeletionRequestService.submitRequest Error]", error);
      return {
        success: false,
        error: sanitizeErrorMessage(error, "Failed to submit deletion request."),
        code: "SUBMISSION_ERROR",
      };
    }
  }

  /**
   * Lists deletion requests.
   * Principal (SYSTEM_ADMIN) views all requests institution-wide.
   * HOD (ACADEMIC_ADMIN) views only requests they authored.
   */
  static async listRequests(
    actor: DeletionActor,
    statusFilter?: DeletionRequestStatus
  ): Promise<Result<DeletionRequestDTO[]>> {
    try {
      if (actor.role === "SYSTEM_ADMIN") {
        return await DeletionRequestRepository.listRequests({ status: statusFilter });
      }

      if (actor.role === "ACADEMIC_ADMIN") {
        return await DeletionRequestRepository.listRequests({
          requesterId: actor.id,
          status: statusFilter,
        });
      }

      return {
        success: false,
        error: "Access denied. Insufficient permissions to view deletion requests.",
        code: "FORBIDDEN",
      };
    } catch (error: unknown) {
      console.error("[DeletionRequestService.listRequests Error]", error);
      return {
        success: false,
        error: sanitizeErrorMessage(error, "Failed to list deletion requests."),
        code: "LIST_ERROR",
      };
    }
  }

  /**
   * Approves a deletion request and executes the underlying deletion.
   * Strictly restricted to SYSTEM_ADMIN (Principal).
   * Prevents self-approval.
   */
  static async approveRequest(
    actor: DeletionActor,
    requestId: string,
    decisionNote?: string
  ): Promise<Result<DeletionRequestDTO>> {
    try {
      if (actor.role !== "SYSTEM_ADMIN") {
        return {
          success: false,
          error: "Access denied. Only the Principal (SYSTEM_ADMIN) can approve institutional deletion requests.",
          code: "FORBIDDEN",
        };
      }

      const request = await DeletionRequestRepository.findById(requestId);
      if (!request) {
        return { success: false, error: "Deletion request not found.", code: "NOT_FOUND" };
      }

      // Self-approval prevention
      if (request.requesterId === actor.id) {
        return {
          success: false,
          error: "Self-approval is strictly prohibited: administrators cannot approve their own deletion requests.",
          code: "SELF_APPROVAL_FORBIDDEN",
        };
      }

      if (request.status !== "PENDING") {
        return {
          success: false,
          error: `Cannot approve request: request is already ${request.status}.`,
          code: "INVALID_REQUEST_STATUS",
        };
      }

      // Revalidate target entity existence and retention dependencies at approval time
      const inspection = await this.inspectTargetEntity(request.entityType, request.targetRecordId);
      if (!inspection.success || !inspection.data) {
        await DeletionRequestRepository.updateDecision(requestId, {
          status: "REJECTED",
          reviewerId: actor.id,
          reviewedAt: new Date(),
          decisionNote: decisionNote || "Target entity no longer exists in database.",
          executionSuccess: false,
          executionOutcome: "Approval aborted: target entity was not found.",
        });
        return {
          success: false,
          error: "Cannot approve request: target record no longer exists.",
          code: "TARGET_NOT_FOUND",
        };
      }

      // Execute the deletion through existing authorized DAL methods
      let deleteRes: Result<boolean>;
      if (request.entityType === "STUDENT") {
        deleteRes = await StudentRepository.deleteStudent(request.targetRecordId);
      } else if (request.entityType === "STAFF") {
        deleteRes = await FacultyRepository.deleteStaff(request.targetRecordId);
      } else if (request.entityType === "DIVISION") {
        deleteRes = await AcademicRepository.deleteDivision(request.targetRecordId);
      } else if (request.entityType === "ACADEMIC_EVENT") {
        deleteRes = await CalendarRepository.deleteEvent(request.targetRecordId);
      } else {
        deleteRes = { success: false, error: `Unsupported entity type: ${request.entityType}` };
      }

      if (!deleteRes.success) {
        // Record failure without falsely reporting success
        const updatedFail = await DeletionRequestRepository.updateDecision(requestId, {
          status: "REJECTED",
          reviewerId: actor.id,
          reviewedAt: new Date(),
          decisionNote: decisionNote || `Deletion blocked: ${deleteRes.error}`,
          executionSuccess: false,
          executionOutcome: deleteRes.error || "Execution failed.",
        });

        return {
          success: false,
          error: deleteRes.error || "Execution of underlying deletion failed.",
          code: deleteRes.code || "DELETION_EXECUTION_BLOCKED",
          data: updatedFail.data,
        };
      }

      // Deletion succeeded: record approval and execution success
      return await DeletionRequestRepository.updateDecision(requestId, {
        status: "APPROVED",
        reviewerId: actor.id,
        reviewedAt: new Date(),
        decisionNote: decisionNote || "Approved by Principal.",
        executionSuccess: true,
        executionOutcome: "Target record deleted successfully.",
      });
    } catch (error: unknown) {
      console.error("[DeletionRequestService.approveRequest Error]", error);
      return {
        success: false,
        error: sanitizeErrorMessage(error, "Failed to approve deletion request."),
        code: "APPROVAL_ERROR",
      };
    }
  }

  /**
   * Rejects a deletion request.
   * Strictly restricted to SYSTEM_ADMIN (Principal).
   * Requires a non-empty decision note explaining the rejection.
   */
  static async rejectRequest(
    actor: DeletionActor,
    requestId: string,
    decisionNote: string
  ): Promise<Result<DeletionRequestDTO>> {
    try {
      if (actor.role !== "SYSTEM_ADMIN") {
        return {
          success: false,
          error: "Access denied. Only the Principal (SYSTEM_ADMIN) can reject institutional deletion requests.",
          code: "FORBIDDEN",
        };
      }

      if (!decisionNote || decisionNote.trim().length < 3) {
        return {
          success: false,
          error: "A decision note (at least 3 characters) is required when rejecting a request.",
          code: "DECISION_NOTE_REQUIRED",
        };
      }

      const request = await DeletionRequestRepository.findById(requestId);
      if (!request) {
        return { success: false, error: "Deletion request not found.", code: "NOT_FOUND" };
      }

      if (request.status !== "PENDING") {
        return {
          success: false,
          error: `Cannot reject request: request is already ${request.status}.`,
          code: "INVALID_REQUEST_STATUS",
        };
      }

      return await DeletionRequestRepository.updateDecision(requestId, {
        status: "REJECTED",
        reviewerId: actor.id,
        reviewedAt: new Date(),
        decisionNote: decisionNote.trim(),
        executionSuccess: false,
        executionOutcome: "Rejected by Principal.",
      });
    } catch (error: unknown) {
      console.error("[DeletionRequestService.rejectRequest Error]", error);
      return {
        success: false,
        error: sanitizeErrorMessage(error, "Failed to reject deletion request."),
        code: "REJECTION_ERROR",
      };
    }
  }
}
