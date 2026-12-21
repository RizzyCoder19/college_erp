import prisma from "@/lib/db";
import { Result } from "@/lib/dal/types";
import { InstitutionalDeletionRequest } from "@prisma/client";

export type DeletionEntityType = "STUDENT" | "STAFF" | "DIVISION" | "ACADEMIC_EVENT";
export type DeletionRequestStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface DeletionRequestDTO {
  id: string;
  entityType: DeletionEntityType;
  targetRecordId: string;
  targetRecordSummary: string | null;
  reason: string;
  requesterId: string;
  requesterName: string;
  requesterRole: string;
  createdAt: Date;
  status: DeletionRequestStatus;
  reviewerId: string | null;
  reviewerName: string | null;
  reviewedAt: Date | null;
  decisionNote: string | null;
  executionSuccess: boolean | null;
  executionOutcome: string | null;
}

export interface CreateDeletionRequestInput {
  entityType: DeletionEntityType;
  targetRecordId: string;
  targetRecordSummary?: string;
  reason: string;
  requesterId: string;
}

export interface UpdateDecisionInput {
  status: DeletionRequestStatus;
  reviewerId: string;
  reviewedAt: Date;
  decisionNote?: string | null;
  executionSuccess?: boolean | null;
  executionOutcome?: string | null;
}

/**
 * Sanitizes errors to prevent leaking raw database, Prisma, or framework internals to clients.
 */
export function sanitizeErrorMessage(
  error: unknown,
  fallbackMessage = "An unexpected error occurred while processing the request."
): string {
  if (!error) return fallbackMessage;
  const raw = error instanceof Error ? error.message : String(error);

  const technicalPatterns = [
    /prisma/i,
    /turbopack/i,
    /sqlite/i,
    /sql/i,
    /select\s+/i,
    /insert\s+into/i,
    /update\s+/i,
    /delete\s+from/i,
    /foreign\s+key/i,
    /constraint/i,
    /p20\d\d/i,
    /p10\d\d/i,
    /node_modules/i,
    /\.mjs/i,
    /\.ts:\d+/i,
    /\.js:\d+/i,
    /webpack/i,
    /chunk/i,
    /invocations?/i,
  ];

  for (const pattern of technicalPatterns) {
    if (pattern.test(raw)) {
      return "A technical database or server error occurred while processing this request. The event has been logged for administrative review.";
    }
  }

  if (raw.length > 300) {
    return "A system error occurred. Please contact the administrator.";
  }

  return raw;
}

function mapToDTO(record: InstitutionalDeletionRequest & {
  requester: { fullName: string; role: string };
  reviewer?: { fullName: string } | null;
}): DeletionRequestDTO {
  return {
    id: record.id,
    entityType: record.entityType as DeletionEntityType,
    targetRecordId: record.targetRecordId,
    targetRecordSummary: record.targetRecordSummary,
    reason: record.reason,
    requesterId: record.requesterId,
    requesterName: record.requester.fullName,
    requesterRole: record.requester.role,
    createdAt: record.createdAt,
    status: record.status as DeletionRequestStatus,
    reviewerId: record.reviewerId,
    reviewerName: record.reviewer?.fullName || null,
    reviewedAt: record.reviewedAt,
    decisionNote: record.decisionNote,
    executionSuccess: record.executionSuccess,
    executionOutcome: record.executionOutcome,
  };
}

export class DeletionRequestRepository {
  /**
   * Creates a new pending deletion request.
   */
  static async createRequest(input: CreateDeletionRequestInput): Promise<Result<DeletionRequestDTO>> {
    try {
      const created = await prisma.institutionalDeletionRequest.create({
        data: {
          entityType: input.entityType,
          targetRecordId: input.targetRecordId,
          targetRecordSummary: input.targetRecordSummary || null,
          reason: input.reason.trim(),
          requesterId: input.requesterId,
          status: "PENDING",
        },
        include: {
          requester: { select: { fullName: true, role: true } },
          reviewer: { select: { fullName: true } },
        },
      });

      return { success: true, data: mapToDTO(created) };
    } catch (error: unknown) {
      console.error("[DeletionRequestRepository.createRequest Error]", error);
      return {
        success: false,
        error: sanitizeErrorMessage(error, "Failed to create deletion request."),
      };
    }
  }

  /**
   * Finds an active pending request for a target entity.
   */
  static async findPendingByTarget(
    entityType: DeletionEntityType,
    targetRecordId: string
  ): Promise<DeletionRequestDTO | null> {
    try {
      const found = await prisma.institutionalDeletionRequest.findFirst({
        where: {
          entityType,
          targetRecordId,
          status: "PENDING",
        },
        include: {
          requester: { select: { fullName: true, role: true } },
          reviewer: { select: { fullName: true } },
        },
      });

      return found ? mapToDTO(found) : null;
    } catch (error: unknown) {
      console.error("[DeletionRequestRepository.findPendingByTarget Error]", error);
      return null;
    }
  }

  /**
   * Retrieves a request by ID.
   */
  static async findById(id: string): Promise<DeletionRequestDTO | null> {
    try {
      const found = await prisma.institutionalDeletionRequest.findUnique({
        where: { id },
        include: {
          requester: { select: { fullName: true, role: true } },
          reviewer: { select: { fullName: true } },
        },
      });

      return found ? mapToDTO(found) : null;
    } catch (error: unknown) {
      console.error("[DeletionRequestRepository.findById Error]", error);
      return null;
    }
  }

  /**
   * Lists deletion requests with optional filtering by requester and status.
   */
  static async listRequests(filter?: {
    requesterId?: string;
    status?: DeletionRequestStatus;
  }): Promise<Result<DeletionRequestDTO[]>> {
    try {
      const where: { requesterId?: string; status?: string } = {};
      if (filter?.requesterId) where.requesterId = filter.requesterId;
      if (filter?.status) where.status = filter.status;

      const records = await prisma.institutionalDeletionRequest.findMany({
        where,
        orderBy: { createdAt: "desc" },
        include: {
          requester: { select: { fullName: true, role: true } },
          reviewer: { select: { fullName: true } },
        },
      });

      return { success: true, data: records.map(mapToDTO) };
    } catch (error: unknown) {
      console.error("[DeletionRequestRepository.listRequests Error]", error);
      return {
        success: false,
        error: sanitizeErrorMessage(error, "Failed to list deletion requests."),
      };
    }
  }

  /**
   * Updates a request with a decision (APPROVED or REJECTED) and execution details.
   */
  static async updateDecision(
    id: string,
    update: UpdateDecisionInput
  ): Promise<Result<DeletionRequestDTO>> {
    try {
      const updated = await prisma.institutionalDeletionRequest.update({
        where: { id },
        data: {
          status: update.status,
          reviewerId: update.reviewerId,
          reviewedAt: update.reviewedAt,
          decisionNote: update.decisionNote !== undefined ? update.decisionNote : undefined,
          executionSuccess: update.executionSuccess !== undefined ? update.executionSuccess : undefined,
          executionOutcome: update.executionOutcome !== undefined ? update.executionOutcome : undefined,
        },
        include: {
          requester: { select: { fullName: true, role: true } },
          reviewer: { select: { fullName: true } },
        },
      });

      return { success: true, data: mapToDTO(updated) };
    } catch (error: unknown) {
      console.error("[DeletionRequestRepository.updateDecision Error]", error);
      return {
        success: false,
        error: sanitizeErrorMessage(error, "Failed to update deletion request."),
      };
    }
  }
}
