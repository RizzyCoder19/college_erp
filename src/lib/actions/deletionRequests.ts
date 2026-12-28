"use server";

import { requireAuth, requirePermission } from "@/lib/auth/guards";
import { Result } from "@/lib/dal/types";
import { requireScopedStudent, requireScopedAcademicEntity, scopeDenied } from "@/lib/auth/programmeScope";
import {
  DeletionRequestService,
  SubmitDeletionRequestInput,
  TargetEntityDetails,
} from "@/lib/services/deletionRequestService";
import {
  DeletionRequestDTO,
  DeletionEntityType,
  DeletionRequestStatus,
  sanitizeErrorMessage,
} from "@/lib/dal/deletionRequestRepository";

/**
 * Submits an institutional deletion request for Principal authorization.
 * Authorized actors: ACADEMIC_ADMIN (HOD) or SYSTEM_ADMIN.
 */
export async function submitDeletionRequestAction(
  input: SubmitDeletionRequestInput
): Promise<Result<DeletionRequestDTO>> {
  try {
    const guard = await requireAuth();
    if (!guard.success || !guard.data) {
      return {
        success: false,
        error: guard.error || "Authentication required.",
        code: "UNAUTHORIZED",
      };
    }

    if (input.entityType === "STUDENT" && !(await requireScopedStudent(guard.data, input.targetRecordId)).success) return scopeDenied();
    if (input.entityType === "DIVISION" && !(await requireScopedAcademicEntity(guard.data, "Division", input.targetRecordId)).success) return scopeDenied();

    return await DeletionRequestService.submitRequest(guard.data, input);
  } catch (err: unknown) {
    console.error("[submitDeletionRequestAction Error]", err);
    return {
      success: false,
      error: sanitizeErrorMessage(err, "Failed to submit deletion request."),
      code: "ACTION_ERROR",
    };
  }
}

/**
 * Lists deletion requests based on user authority.
 * Principal (SYSTEM_ADMIN) views all requests institution-wide.
 * HOD (ACADEMIC_ADMIN) views only requests they authored.
 */
export async function listDeletionRequestsAction(
  statusFilter?: DeletionRequestStatus
): Promise<Result<DeletionRequestDTO[]>> {
  try {
    const guard = await requireAuth();
    if (!guard.success || !guard.data) {
      return {
        success: false,
        error: guard.error || "Authentication required.",
        code: "UNAUTHORIZED",
      };
    }

    return await DeletionRequestService.listRequests(guard.data, statusFilter);
  } catch (err: unknown) {
    console.error("[listDeletionRequestsAction Error]", err);
    return {
      success: false,
      error: sanitizeErrorMessage(err, "Failed to load deletion requests."),
      code: "ACTION_ERROR",
    };
  }
}

/**
 * Approves a deletion request and triggers execution of the underlying deletion.
 * Strictly restricted to SYSTEM_ADMIN (Principal).
 * Self-approval is rejected.
 */
export async function approveDeletionRequestAction(
  requestId: string,
  decisionNote?: string
): Promise<Result<DeletionRequestDTO>> {
  try {
    const guard = await requirePermission("ADMIN_ALL");
    if (!guard.success || !guard.data) {
      return {
        success: false,
        error: guard.error || "Access denied. Only the Principal may approve deletion requests.",
        code: "FORBIDDEN",
      };
    }

    return await DeletionRequestService.approveRequest(guard.data, requestId, decisionNote);
  } catch (err: unknown) {
    console.error("[approveDeletionRequestAction Error]", err);
    return {
      success: false,
      error: sanitizeErrorMessage(err, "Failed to approve deletion request."),
      code: "ACTION_ERROR",
    };
  }
}

/**
 * Rejects a deletion request with an explanatory note.
 * Strictly restricted to SYSTEM_ADMIN (Principal).
 */
export async function rejectDeletionRequestAction(
  requestId: string,
  decisionNote: string
): Promise<Result<DeletionRequestDTO>> {
  try {
    const guard = await requirePermission("ADMIN_ALL");
    if (!guard.success || !guard.data) {
      return {
        success: false,
        error: guard.error || "Access denied. Only the Principal may reject deletion requests.",
        code: "FORBIDDEN",
      };
    }

    return await DeletionRequestService.rejectRequest(guard.data, requestId, decisionNote);
  } catch (err: unknown) {
    console.error("[rejectDeletionRequestAction Error]", err);
    return {
      success: false,
      error: sanitizeErrorMessage(err, "Failed to reject deletion request."),
      code: "ACTION_ERROR",
    };
  }
}

/**
 * Inspects a target entity for pre-flight deletion feasibility and retention dependencies.
 */
export async function inspectTargetEntityAction(
  entityType: DeletionEntityType,
  targetRecordId: string
): Promise<Result<TargetEntityDetails>> {
  try {
    const guard = await requireAuth();
    if (!guard.success || !guard.data) {
      return {
        success: false,
        error: guard.error || "Authentication required.",
        code: "UNAUTHORIZED",
      };
    }

    if (entityType === "STUDENT" && !(await requireScopedStudent(guard.data, targetRecordId)).success) return scopeDenied();
    if (entityType === "DIVISION" && !(await requireScopedAcademicEntity(guard.data, "Division", targetRecordId)).success) return scopeDenied();

    return await DeletionRequestService.inspectTargetEntity(entityType, targetRecordId);
  } catch (err: unknown) {
    console.error("[inspectTargetEntityAction Error]", err);
    return {
      success: false,
      error: sanitizeErrorMessage(err, "Failed to inspect target entity."),
      code: "ACTION_ERROR",
    };
  }
}
