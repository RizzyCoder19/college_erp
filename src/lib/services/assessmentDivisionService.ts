import crypto from "crypto";
import prisma from "@/lib/db";
import { Result } from "@/lib/dal/types";
import { AuthenticatedUser } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/roles";
import {
  AssessmentDivisionRepository,
  DivisionRosterItem,
  DivisionSubmissionDetails,
} from "@/lib/dal/assessmentDivisionRepository";

export interface MarkEntryPayload {
  studentId: string;
  marksObtained: number | null;
  entryStatus: "PENDING" | "ENTERED" | "ABSENT" | "EXEMPT" | "WITHHELD" | "MEDICAL_LEAVE";
  remarks?: string | null;
}

export interface MarkAdjustmentPayload {
  entryId: string;
  moderatedMarks: number;
}

export class AssessmentDivisionService {
  /**
   * Generates a stable SHA-256 hash of a canonical JSON payload.
   */
  static computePayloadHash(payload: unknown): string {
    function sortKeys(obj: unknown): unknown {
      if (obj === null || typeof obj !== "object") return obj;
      if (Array.isArray(obj)) return obj.map(sortKeys);
      return Object.keys(obj as Record<string, unknown>)
        .sort()
        .reduce((acc: Record<string, unknown>, key: string) => {
          acc[key] = sortKeys((obj as Record<string, unknown>)[key]);
          return acc;
        }, {});
    }
    const canonicalString = JSON.stringify(sortKeys(payload));
    return crypto.createHash("sha256").update(canonicalString).digest("hex");
  }

  /**
   * Verifies faculty assignment to a subject and optionally a division.
   */
  static async verifyFacultyAssignment(staffId: string, subjectId: string, divisionId?: string): Promise<boolean> {
    const assignment = await prisma.teachingAssignment.findFirst({
      where: {
        staffId,
        subjectId,
        ...(divisionId
          ? {
              OR: [{ divisionId }, { divisionId: null }],
            }
          : {}),
      },
    });
    return assignment !== null;
  }

  private static async validateBatchContext(componentId: string, divisionId: string) {
    const component = await prisma.assessmentComponent.findUnique({ where: { id: componentId },
      select: { subjectId: true, subject: { select: { semesterId: true } }, examSession: { select: { academicYearId: true } } } });
    const division = await prisma.division.findUnique({ where: { id: divisionId }, select: { semesterId: true } });
    return component && division?.semesterId === component.subject.semesterId ? component : null;
  }

  /**
   * Retrieves authoritative roster for a division assessment.
   */
  static async getDivisionRoster(
    componentId: string,
    divisionId: string,
    user: AuthenticatedUser
  ): Promise<Result<{ component: unknown; division: unknown; submission: DivisionSubmissionDetails & { isLocked: boolean }; roster: DivisionRosterItem[] }>> {
    try {
      if (!(await this.validateBatchContext(componentId, divisionId))) return { success: false, error: "Division does not match the assessment semester.", code: "INVALID_CONTEXT" };
      // Permission check
      if (!hasPermission(user.role, "ENTER_MARKS") && !hasPermission(user.role, "MODERATE_MARKS") && !hasPermission(user.role, "VIEW_RESULTS")) {
        return { success: false, error: "Unauthorized: Insufficient permissions to view marks roster", code: "FORBIDDEN" };
      }

      // If faculty member, verify teaching assignment
      if (user.role === "FACULTY_MEMBER") {
        if (!user.staffId) {
          return { success: false, error: "Faculty account unlinked to staff profile", code: "FORBIDDEN" };
        }
        const comp = await prisma.assessmentComponent.findUnique({
          where: { id: componentId },
          select: { subjectId: true },
        });
        if (!comp) return { success: false, error: "Assessment component not found", code: "NOT_FOUND" };

        const isAssigned = await AssessmentDivisionService.verifyFacultyAssignment(user.staffId, comp.subjectId, divisionId);
        if (!isAssigned) {
          return { success: false, error: "Faculty is not assigned to teach this division", code: "FORBIDDEN" };
        }
      }

      // Ensure division submission batch exists
      const subRes = await AssessmentDivisionRepository.findOrCreateSubmission(componentId, divisionId, user.id);
      if (!subRes.success || !subRes.data) {
        return { success: false, error: subRes.error, code: subRes.code };
      }

      // Fetch roster
      const rosterRes = await AssessmentDivisionRepository.getDivisionRoster(componentId, divisionId);
      if (!rosterRes.success || !rosterRes.data) {
        return { success: false, error: rosterRes.error, code: rosterRes.code };
      }

      return {
        success: true,
        data: {
          component: rosterRes.data.component,
          division: rosterRes.data.division,
          submission: {
            ...subRes.data,
            isLocked: subRes.data.status !== "DRAFT",
          },
          roster: rosterRes.data.roster,
        },
      };
    } catch (error: unknown) {
      console.error("[AssessmentDivisionService.getDivisionRoster]", error);
      const msg = error instanceof Error ? error.message : "Service error";
      return { success: false, error: msg, code: "SERVICE_ERROR" };
    }
  }

  /**
   * Saves draft marks for a division batch.
   */
  static async saveDraftMarks(params: {
    componentId: string;
    divisionId: string;
    expectedVersion: number;
    entries: MarkEntryPayload[];
    idempotencyKey?: string;
    user: AuthenticatedUser;
  }): Promise<Result<{ submission: DivisionSubmissionDetails; count: number }>> {
    const { componentId, divisionId, expectedVersion, entries, user } = params;

    try {
      if (!(await this.validateBatchContext(componentId, divisionId))) return { success: false, error: "Division does not match the assessment semester.", code: "INVALID_CONTEXT" };
      if (!hasPermission(user.role, "ENTER_MARKS")) {
        return { success: false, error: "Unauthorized: ENTER_MARKS required", code: "FORBIDDEN" };
      }

      const component = await prisma.assessmentComponent.findUnique({
        where: { id: componentId },
        include: { examSession: true, subject: true },
      });
      if (!component) return { success: false, error: "Assessment component not found", code: "NOT_FOUND" };

      if (["APPROVED", "PUBLISHED", "COMPLETED", "ARCHIVED"].includes(component.examSession.status)) {
        return { success: false, error: "Exam session is completed or archived", code: "SESSION_LOCKED" };
      }

      if (user.role === "FACULTY_MEMBER") {
        if (!user.staffId) return { success: false, error: "Faculty unlinked to staff", code: "FORBIDDEN" };
        const isAssigned = await AssessmentDivisionService.verifyFacultyAssignment(user.staffId, component.subjectId, divisionId);
        if (!isAssigned) return { success: false, error: "Faculty not assigned to teach this division", code: "FORBIDDEN" };
      }

      // Validate the draft before creating any submission state.
      if (new Set(entries.map((entry) => entry.studentId)).size !== entries.length) {
        return { success: false, error: "Duplicate student in marks payload", code: "VALIDATION_ERROR" };
      }
      const enrolled = await prisma.enrolment.findMany({ where: {
        divisionId, academicYearId: component.examSession.academicYearId,
        semesterId: component.subject.semesterId, status: "ENROLLED", student: { status: "ACTIVE" },
      }, select: { studentId: true } });
      const enrolledIds = new Set(enrolled.map((entry) => entry.studentId));
      if (entries.some((entry) => !enrolledIds.has(entry.studentId))) {
        return { success: false, error: "Marks contain a student outside the division roster", code: "ROSTER_MISMATCH" };
      }

      // Ensure batch submission record exists
      const submissionRecord = await prisma.assessmentDivisionSubmission.findUnique({
        where: { componentId_divisionId: { componentId, divisionId } },
      });
      if (!submissionRecord) {
        const initSub = await AssessmentDivisionRepository.findOrCreateSubmission(componentId, divisionId, user.id);
        if (!initSub.success || !initSub.data) {
          return { success: false, error: initSub.error || "Failed to initialize batch", code: initSub.code || "SERVICE_ERROR" };
        }
      }

      // Validate mark ranges
      for (const e of entries) {
        if (e.marksObtained !== null && e.marksObtained !== undefined) {
          if (!Number.isFinite(e.marksObtained) || e.marksObtained < 0 || e.marksObtained > component.maxMarks) {
            return {
              success: false,
              error: `Mark (${e.marksObtained}) exceeds allowable range (0-${component.maxMarks})`,
              code: "VALIDATION_ERROR",
            };
          }
        }
      }

      // Transactional CAS and mark upsert
      const result = await prisma.$transaction(
        async (tx) => {
          // Acquire write serialization upfront
          const submission = await tx.assessmentDivisionSubmission.findUnique({
            where: { componentId_divisionId: { componentId, divisionId } },
          });
          if (!submission) throw new Error("Submission record not found");
          if (submission.status !== "DRAFT") {
            throw new Error(`Cannot save draft when submission status is '${submission.status}'`);
          }

          const cas = await tx.assessmentDivisionSubmission.updateMany({
            where: {
              id: submission.id,
              version: expectedVersion,
              status: "DRAFT",
            },
            data: {
              version: { increment: 1 },
              updatedAt: new Date(),
            },
          });

          if (cas.count !== 1) {
            throw new Error("CONCURRENCY_CONFLICT: Batch was modified by another session. Please reload.");
          }

          // Re-read authoritative cohort under write lock
          const enrolments = await tx.enrolment.findMany({
            where: {
              divisionId,
              academicYearId: component.examSession.academicYearId,
              semesterId: component.subject.semesterId,
              status: "ENROLLED",
              student: { status: "ACTIVE" },
            },
          });
          const enrolmentMap = new Map(enrolments.map((enr) => [enr.studentId, enr.id]));

          const now = new Date();
          let upsertCount = 0;

          for (const e of entries) {
            const enrolmentId = enrolmentMap.get(e.studentId);
            if (!enrolmentId) throw new Error("ROSTER_MISMATCH: Student is no longer enrolled in this division");

            const effectiveScore = e.marksObtained !== undefined ? e.marksObtained : null;

            await tx.studentAssessmentEntry.upsert({
              where: {
                componentId_studentId: {
                  componentId,
                  studentId: e.studentId,
                },
              },
              create: {
                componentId,
                studentId: e.studentId,
                enrolmentId,
                marksObtained: effectiveScore,
                entryStatus: e.entryStatus,
                remarks: e.remarks ?? null,
                enteredById: user.id,
                enteredAt: now,
              },
              update: {
                marksObtained: effectiveScore,
                entryStatus: e.entryStatus,
                remarks: e.remarks ?? null,
                enteredById: user.id,
                enteredAt: now,
              },
            });
            upsertCount++;
          }

          // Append audit record
          await tx.assessmentDivisionLifecycleAudit.create({
            data: {
              submissionId: submission.id,
              componentId,
              divisionId,
              fromStatus: "DRAFT",
              toStatus: "DRAFT",
              action: "SAVE_DRAFT",
              performedById: user.id,
              reason: `Saved draft marks for ${upsertCount} students`,
              metadata: JSON.stringify({ entriesCount: upsertCount, version: submission.version + 1 }),
            },
          });

          const updated = await tx.assessmentDivisionSubmission.findUniqueOrThrow({
            where: { id: submission.id },
          });

          return { submission: updated, count: upsertCount };
        },
        { timeout: 10000 }
      );

      return { success: true, data: result as unknown as { submission: DivisionSubmissionDetails; count: number } };
    } catch (error: unknown) {
      console.error("[AssessmentDivisionService.saveDraftMarks]", error);
      const msg = error instanceof Error ? error.message : "Service error";
      const isConflict = msg.includes("CONCURRENCY_CONFLICT") || msg.includes("Concurrent modification");
      const isInvalidState = msg.includes("Cannot save draft when submission status is");
      return {
        success: false,
        error: msg,
        code: isConflict ? "CONCURRENCY_CONFLICT" : isInvalidState ? "INVALID_STATE" : "SERVICE_ERROR",
      };
    }
  }

  /**
   * Submits division marks with complete cohort verification and atomic CAS.
   */
  static async submitDivisionMarks(params: {
    componentId: string;
    divisionId: string;
    expectedVersion: number;
    entries: MarkEntryPayload[];
    idempotencyKey: string;
    user: AuthenticatedUser;
  }): Promise<Result<{ submission: DivisionSubmissionDetails; count: number; replayed?: boolean }>> {
    const { componentId, divisionId, expectedVersion, entries, idempotencyKey, user } = params;

    try {
      if (!(await this.validateBatchContext(componentId, divisionId))) return { success: false, error: "Division does not match the assessment semester.", code: "INVALID_CONTEXT" };
      if (!hasPermission(user.role, "ENTER_MARKS")) {
        return { success: false, error: "Unauthorized: ENTER_MARKS required", code: "FORBIDDEN" };
      }

      if (!idempotencyKey || idempotencyKey.trim().length === 0) {
        return { success: false, error: "A unique idempotencyKey is required for division submission", code: "VALIDATION_ERROR" };
      }

      const component = await prisma.assessmentComponent.findUnique({
        where: { id: componentId },
        include: { examSession: true, subject: true },
      });
      if (!component) return { success: false, error: "Assessment component not found", code: "NOT_FOUND" };

      if (["APPROVED", "PUBLISHED", "COMPLETED", "ARCHIVED"].includes(component.examSession.status)) {
        return { success: false, error: "Exam session is completed or archived", code: "SESSION_LOCKED" };
      }

      if (user.role === "FACULTY_MEMBER") {
        if (!user.staffId) return { success: false, error: "Faculty unlinked to staff", code: "FORBIDDEN" };
        const isAssigned = await AssessmentDivisionService.verifyFacultyAssignment(user.staffId, component.subjectId, divisionId);
        if (!isAssigned) return { success: false, error: "Faculty not assigned to teach this division", code: "FORBIDDEN" };
      }

      // Ensure batch submission record exists
      const submissionRecord = await prisma.assessmentDivisionSubmission.findUnique({
        where: { componentId_divisionId: { componentId, divisionId } },
      });
      if (!submissionRecord) {
        const initSub = await AssessmentDivisionRepository.findOrCreateSubmission(componentId, divisionId, user.id);
        if (!initSub.success || !initSub.data) {
          return { success: false, error: initSub.error || "Failed to initialize batch", code: initSub.code || "SERVICE_ERROR" };
        }
      }

      // Preliminary validation
      for (const e of entries) {
        if (e.entryStatus !== "ABSENT" && e.entryStatus !== "EXEMPT" && e.entryStatus !== "MEDICAL_LEAVE" && e.entryStatus !== "WITHHELD") {
          if (e.marksObtained === null || e.marksObtained === undefined) {
            return { success: false, error: `Student ${e.studentId} has unentered marks`, code: "INCOMPLETE_ROSTER" };
          }
          if (!Number.isFinite(e.marksObtained) || e.marksObtained < 0 || e.marksObtained > component.maxMarks) {
            return {
              success: false,
              error: `Mark (${e.marksObtained}) exceeds allowable range (0-${component.maxMarks})`,
              code: "VALIDATION_ERROR",
            };
          }
        }
      }

      const payloadHash = AssessmentDivisionService.computePayloadHash({
        componentId,
        divisionId,
        expectedVersion,
        entries: entries.map((e) => ({
          studentId: e.studentId,
          marksObtained: e.marksObtained,
          entryStatus: e.entryStatus,
        })),
      });

      // Step 2: Idempotency check outside transaction
      const existingIdemp = await AssessmentDivisionRepository.getIdempotencyRecord(idempotencyKey);
      if (existingIdemp) {
        if (existingIdemp.payloadHash === payloadHash) {
          const cachedBody = JSON.parse(existingIdemp.responseBody);
          return { success: true, data: { ...cachedBody, replayed: true } };
        } else {
          return {
            success: false,
            error: "Idempotency key reused with mismatched payload",
            code: "IDEMPOTENCY_PAYLOAD_MISMATCH",
          };
        }
      }

      // Step 3: Transaction with write serialization upfront
      const result = await prisma.$transaction(
        async (tx) => {
          const submission = await tx.assessmentDivisionSubmission.findUnique({
            where: { componentId_divisionId: { componentId, divisionId } },
          });
          if (!submission) throw new Error("Submission record not found");
          if (submission.status !== "DRAFT") {
            throw new Error(`Cannot submit division when status is '${submission.status}'`);
          }

          // Step 3 CAS write lock acquisition
          const cas = await tx.assessmentDivisionSubmission.updateMany({
            where: {
              id: submission.id,
              version: expectedVersion,
              status: "DRAFT",
            },
            data: {
              status: "SUBMITTED",
              submittedById: user.id,
              submittedAt: new Date(),
              version: { increment: 1 },
              updatedAt: new Date(),
            },
          });

          if (cas.count !== 1) {
            throw new Error("CONCURRENCY_CONFLICT: Batch was modified or submitted by another session.");
          }

          // Step 4: Re-read authoritative cohort under write lock
          const enrolments = await tx.enrolment.findMany({
            where: {
              divisionId,
              academicYearId: component.examSession.academicYearId,
              semesterId: component.subject.semesterId,
              status: "ENROLLED",
              student: { status: "ACTIVE" },
            },
            include: { student: true },
          });

          const activeStudentIds = new Set(enrolments.map((enr) => enr.studentId));
          const payloadStudentIds = new Set(entries.map((e) => e.studentId));

          // Check completeness
          for (const enr of enrolments) {
            if (!payloadStudentIds.has(enr.studentId)) {
              throw new Error(`ROSTER_MISMATCH: Missing mark entry for enrolled student ${enr.student.rollNumber}`);
            }
          }
          for (const e of entries) {
            if (!activeStudentIds.has(e.studentId)) {
              throw new Error(`ROSTER_MISMATCH: Foreign or inactive student '${e.studentId}' present in payload`);
            }
          }

          const enrolmentMap = new Map(enrolments.map((enr) => [enr.studentId, enr.id]));
          const now = new Date();

          // Step 6: Upsert marks
          for (const e of entries) {
            const enrolmentId = enrolmentMap.get(e.studentId)!;
            const effectiveScore = e.marksObtained !== undefined ? e.marksObtained : null;

            await tx.studentAssessmentEntry.upsert({
              where: {
                componentId_studentId: {
                  componentId,
                  studentId: e.studentId,
                },
              },
              create: {
                componentId,
                studentId: e.studentId,
                enrolmentId,
                marksObtained: effectiveScore,
                entryStatus: e.entryStatus,
                remarks: e.remarks ?? null,
                enteredById: user.id,
                enteredAt: now,
              },
              update: {
                marksObtained: effectiveScore,
                entryStatus: e.entryStatus,
                remarks: e.remarks ?? null,
                enteredById: user.id,
                enteredAt: now,
              },
            });
          }

          // Step 7: Record lifecycle audit
          await tx.assessmentDivisionLifecycleAudit.create({
            data: {
              submissionId: submission.id,
              componentId,
              divisionId,
              fromStatus: "DRAFT",
              toStatus: "SUBMITTED",
              action: "SUBMIT",
              performedById: user.id,
              reason: `Faculty submitted division marks for ${entries.length} students`,
              metadata: JSON.stringify({ entriesCount: entries.length, version: submission.version + 1 }),
            },
          });

          const updated = await tx.assessmentDivisionSubmission.findUniqueOrThrow({
            where: { id: submission.id },
          });

          const responseData = { submission: updated, count: entries.length };

          // Step 8: Persist successful idempotency record
          await tx.assessmentSubmissionIdempotency.create({
            data: {
              idempotencyKey,
              submissionId: submission.id,
              componentId,
              divisionId,
              performedById: user.id,
              operationType: "SUBMIT_MARKS",
              targetVersion: expectedVersion,
              payloadHash,
              responseStatus: "SUCCESS",
              responseBody: JSON.stringify(responseData),
            },
          });

          return responseData;
        },
        { timeout: 10000 }
      );

      return { success: true, data: result as unknown as { submission: DivisionSubmissionDetails; count: number; replayed?: boolean } };
    } catch (error: unknown) {
      console.error("[AssessmentDivisionService.submitDivisionMarks]", error);
      if (typeof error === "object" && error !== null && "code" in error && (error as { code: string }).code === "P2002") {
        // Unique key race: fetch winner
        const winner = await AssessmentDivisionRepository.getIdempotencyRecord(idempotencyKey);
        if (winner) {
          return { success: true, data: { ...JSON.parse(winner.responseBody), replayed: true } };
        }
      }
      const msg = error instanceof Error ? error.message : "Service error";
      const isConflict = msg.includes("CONCURRENCY_CONFLICT") || msg.includes("Concurrent modification");
      const isRosterMismatch = msg.includes("ROSTER_MISMATCH");
      const isInvalidState = msg.includes("Cannot submit division when status is");
      return {
        success: false,
        error: msg,
        code: isConflict
          ? "CONCURRENCY_CONFLICT"
          : isRosterMismatch
          ? "ROSTER_MISMATCH_DETECTED"
          : isInvalidState
          ? "INVALID_STATE"
          : "SERVICE_ERROR",
      };
    }
  }

  /**
   * HOD moderates division marks (institution-wide authority).
   */
  static async moderateDivisionMarks(params: {
    componentId: string;
    divisionId: string;
    expectedVersion: number;
    adjustments: MarkAdjustmentPayload[];
    reason: string;
    user: AuthenticatedUser;
  }): Promise<Result<{ submission: DivisionSubmissionDetails; adjustedCount: number }>> {
    const { componentId, divisionId, expectedVersion, adjustments, reason, user } = params;

    try {
      if (!hasPermission(user.role, "MODERATE_MARKS")) {
        return { success: false, error: "Unauthorized: MODERATE_MARKS permission required", code: "FORBIDDEN" };
      }

      if (!reason || reason.trim().length < 5) {
        return { success: false, error: "A valid justification reason (min 5 characters) is required for moderation", code: "VALIDATION_ERROR" };
      }

      const component = await prisma.assessmentComponent.findUnique({
        where: { id: componentId },
      });
      if (!component) return { success: false, error: "Assessment component not found", code: "NOT_FOUND" };

      for (const adj of adjustments) {
        if (!Number.isFinite(adj.moderatedMarks) || adj.moderatedMarks < 0 || adj.moderatedMarks > component.maxMarks) {
          return {
            success: false,
            error: `Moderated mark (${adj.moderatedMarks}) out of range (0-${component.maxMarks})`,
            code: "VALIDATION_ERROR",
          };
        }
      }

      const result = await prisma.$transaction(
        async (tx) => {
          const submission = await tx.assessmentDivisionSubmission.findUnique({
            where: { componentId_divisionId: { componentId, divisionId } },
          });
          if (!submission) throw new Error("Submission record not found");
          if (submission.status !== "SUBMITTED" && submission.status !== "MODERATED") {
            throw new Error(`Cannot moderate division marks when status is '${submission.status}'`);
          }

          // Atomic CAS
          const cas = await tx.assessmentDivisionSubmission.updateMany({
            where: {
              id: submission.id,
              version: expectedVersion,
              status: submission.status,
            },
            data: {
              status: "MODERATED",
              moderatedById: user.id,
              moderatedAt: new Date(),
              version: { increment: 1 },
              updatedAt: new Date(),
            },
          });

          if (cas.count !== 1) {
            throw new Error("CONCURRENCY_CONFLICT: Division batch version conflict. Please reload.");
          }

          // Apply adjustments and individual mark revision audits
          const now = new Date();
          for (const adj of adjustments) {
            const entry = await tx.studentAssessmentEntry.findUniqueOrThrow({
              where: { id: adj.entryId },
              include: { enrolment: true },
            });
            if (entry.componentId !== componentId || entry.enrolment.divisionId !== divisionId) {
              throw new Error("Adjustment does not belong to this division batch.");
            }

            const prevScore = entry.moderatedMarks ?? entry.marksObtained;

            await tx.assessmentRevisionAudit.create({
              data: {
                entryId: entry.id,
                previousScore: prevScore,
                newScore: adj.moderatedMarks,
                previousStatus: entry.entryStatus,
                newStatus: entry.entryStatus,
                reason: `[HOD MODERATION] ${reason.trim()}`,
                revisedById: user.id,
                revisedAt: now,
              },
            });

            await tx.studentAssessmentEntry.update({
              where: { id: entry.id },
              data: {
                moderatedMarks: adj.moderatedMarks,
                moderatedById: user.id,
                moderatedAt: now,
              },
            });
          }

          // Log lifecycle audit
          await tx.assessmentDivisionLifecycleAudit.create({
            data: {
              submissionId: submission.id,
              componentId,
              divisionId,
              fromStatus: submission.status,
              toStatus: "MODERATED",
              action: "MODERATE",
              performedById: user.id,
              reason: reason.trim(),
              metadata: JSON.stringify({ adjustedCount: adjustments.length, version: submission.version + 1 }),
            },
          });

          const updated = await tx.assessmentDivisionSubmission.findUniqueOrThrow({
            where: { id: submission.id },
          });

          return { submission: updated, adjustedCount: adjustments.length };
        },
        { timeout: 10000 }
      );

      return { success: true, data: result as unknown as { submission: DivisionSubmissionDetails; adjustedCount: number } };
    } catch (error: unknown) {
      console.error("[AssessmentDivisionService.moderateDivisionMarks]", error);
      const msg = error instanceof Error ? error.message : "Service error";
      const isConflict = msg.includes("CONCURRENCY_CONFLICT");
      return {
        success: false,
        error: msg,
        code: isConflict ? "CONCURRENCY_CONFLICT" : "SERVICE_ERROR",
      };
    }
  }

  /**
   * HOD formally approves division marks batch (institution-wide authority).
   */
  static async approveDivisionBatch(params: {
    componentId: string;
    divisionId: string;
    expectedVersion: number;
    user: AuthenticatedUser;
  }): Promise<Result<{ submission: DivisionSubmissionDetails }>> {
    const { componentId, divisionId, expectedVersion, user } = params;

    try {
      if (!hasPermission(user.role, "MODERATE_MARKS")) {
        return { success: false, error: "Unauthorized: MODERATE_MARKS permission required", code: "FORBIDDEN" };
      }

      const result = await prisma.$transaction(
        async (tx) => {
          const submission = await tx.assessmentDivisionSubmission.findUnique({
            where: { componentId_divisionId: { componentId, divisionId } },
          });
          if (!submission) throw new Error("Submission record not found");
          if (submission.status !== "MODERATED") {
            throw new Error(`Cannot approve division batch: current status is '${submission.status}'. Batch must be in MODERATED status prior to approval.`);
          }

          // Atomic CAS
          const cas = await tx.assessmentDivisionSubmission.updateMany({
            where: {
              id: submission.id,
              version: expectedVersion,
              status: "MODERATED",
            },
            data: {
              status: "APPROVED",
              approvedById: user.id,
              approvedAt: new Date(),
              version: { increment: 1 },
              updatedAt: new Date(),
            },
          });

          if (cas.count !== 1) {
            throw new Error("CONCURRENCY_CONFLICT: Division batch version conflict. Please reload.");
          }

          // Lifecycle audit
          await tx.assessmentDivisionLifecycleAudit.create({
            data: {
              submissionId: submission.id,
              componentId,
              divisionId,
              fromStatus: "MODERATED",
              toStatus: "APPROVED",
              action: "APPROVE",
              performedById: user.id,
              reason: "HOD approved division assessment batch",
              metadata: JSON.stringify({ version: submission.version + 1 }),
            },
          });

          const updated = await tx.assessmentDivisionSubmission.findUniqueOrThrow({
            where: { id: submission.id },
          });

          return { submission: updated };
        },
        { timeout: 10000 }
      );

      return { success: true, data: result as unknown as { submission: DivisionSubmissionDetails } };
    } catch (error: unknown) {
      console.error("[AssessmentDivisionService.approveDivisionBatch]", error);
      const msg = error instanceof Error ? error.message : "Service error";
      const isConflict = msg.includes("CONCURRENCY_CONFLICT") || msg.includes("Concurrent modification") || msg.includes("version conflict");
      const isInvalidState = msg.includes("Cannot approve division when status is");
      return {
        success: false,
        error: msg,
        code: isConflict ? "CONCURRENCY_CONFLICT" : isInvalidState ? "INVALID_STATE" : "SERVICE_ERROR",
      };
    }
  }

  /**
   * HOD reopens division marks batch for faculty correction.
   */
  static async reopenDivisionBatch(params: {
    componentId: string;
    divisionId: string;
    expectedVersion: number;
    reason: string;
    user: AuthenticatedUser;
  }): Promise<Result<{ submission: DivisionSubmissionDetails }>> {
    const { componentId, divisionId, expectedVersion, reason, user } = params;

    try {
      if (!hasPermission(user.role, "MODERATE_MARKS")) {
        return { success: false, error: "Unauthorized: MODERATE_MARKS permission required", code: "FORBIDDEN" };
      }

      if (!reason || reason.trim().length < 10) {
        return {
          success: false,
          error: "A mandatory written justification (minimum 10 characters) is required to reopen marks",
          code: "VALIDATION_ERROR",
        };
      }

      // Check pre-publication boundary: results cannot be published!
      const component = await prisma.assessmentComponent.findUnique({
        where: { id: componentId },
        include: {
          examSession: true,
          subject: true,
        },
      });
      if (!component) return { success: false, error: "Assessment component not found", code: "NOT_FOUND" };

      if (component.examSession.status === "PUBLISHED" || component.examSession.status === "ARCHIVED") {
        return {
          success: false,
          error: "Cannot reopen marks for a finalized/published exam session. Use formal amendment.",
          code: "PUBLISHED_EXAMINATION_LOCKED",
        };
      }

      const publishedSummaries = await prisma.examResultSummary.findFirst({
        where: {
          examSessionId: component.examSessionId,
          semesterId: component.subject.semesterId,
          approvalStatus: "PUBLISHED",
        },
      });
      if (publishedSummaries) {
        return {
          success: false,
          error: "Cannot reopen marks: Results for this semester have already been officially published",
          code: "PUBLISHED_EXAMINATION_LOCKED",
        };
      }

      const result = await prisma.$transaction(
        async (tx) => {
          const submission = await tx.assessmentDivisionSubmission.findUnique({
            where: { componentId_divisionId: { componentId, divisionId } },
          });
          if (!submission) throw new Error("Submission record not found");

          // Atomic CAS
          const cas = await tx.assessmentDivisionSubmission.updateMany({
            where: {
              id: submission.id,
              version: expectedVersion,
              status: submission.status,
            },
            data: {
              status: "DRAFT",
              reopenedById: user.id,
              reopenedAt: new Date(),
              reopenReason: reason.trim(),
              version: { increment: 1 },
              updatedAt: new Date(),
            },
          });

          if (cas.count !== 1) {
            throw new Error("CONCURRENCY_CONFLICT: Division batch version conflict. Please reload.");
          }

          // Lifecycle audit
          await tx.assessmentDivisionLifecycleAudit.create({
            data: {
              submissionId: submission.id,
              componentId,
              divisionId,
              fromStatus: submission.status,
              toStatus: "DRAFT",
              action: "REOPEN",
              performedById: user.id,
              reason: reason.trim(),
              metadata: JSON.stringify({ version: submission.version + 1 }),
            },
          });

          const updated = await tx.assessmentDivisionSubmission.findUniqueOrThrow({
            where: { id: submission.id },
          });

          return { submission: updated };
        },
        { timeout: 10000 }
      );

      return { success: true, data: result as unknown as { submission: DivisionSubmissionDetails } };
    } catch (error: unknown) {
      console.error("[AssessmentDivisionService.reopenDivisionBatch]", error);
      const msg = error instanceof Error ? error.message : "Service error";
      const isConflict = msg.includes("CONCURRENCY_CONFLICT");
      const isLocked = msg.includes("PUBLISHED_EXAMINATION_LOCKED");
      return {
        success: false,
        error: msg,
        code: isConflict ? "CONCURRENCY_CONFLICT" : isLocked ? "PUBLISHED_EXAMINATION_LOCKED" : "SERVICE_ERROR",
      };
    }
  }
}
