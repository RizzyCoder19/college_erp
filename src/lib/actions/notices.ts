"use server";

import { requireAuth, requirePermission } from "@/lib/auth/guards";
import { Result } from "@/lib/dal/types";
import { AcademicRepository } from "@/lib/dal/academicRepository";
import {
  NoticesService,
  CreateNoticeInput,
  UpdateNoticeInput,
  CreateRevisionInput,
  ArchiveNoticeInput,
} from "@/lib/services/noticesService";
import {
  NoticeDTO,
  AcknowledgementReportDTO,
  AdministrativeNoticeFilter,
  NoticeMetricsDTO,
} from "@/lib/dal/noticesRepository";

/**
 * Retrieves summary metrics across notices for the administrative workspace.
 */
export async function getNoticeMetricsAction(): Promise<Result<NoticeMetricsDTO>> {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) {
    return guard as Result<never>;
  }
  return NoticesService.getNoticeMetrics(guard.data);
}

/**
 * Lists notices for the administrative workspace with status and search filters.
 */
export async function listAdministrativeNoticesAction(
  filter?: AdministrativeNoticeFilter
): Promise<Result<NoticeDTO[]>> {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) {
    return guard as Result<never>;
  }
  return NoticesService.listAdministrativeNotices(guard.data, filter);
}

/**
 * Retrieves full notice details by ID for an administrator.
 */
export async function getAdministrativeNoticeAction(noticeId: string): Promise<Result<NoticeDTO>> {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) {
    return guard as Result<never>;
  }
  return NoticesService.getNoticeByIdForAdmin(guard.data, noticeId);
}

/**
 * Creates a new draft notice.
 */
export async function createNoticeDraftAction(input: CreateNoticeInput): Promise<Result<NoticeDTO>> {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) {
    return guard as Result<never>;
  }
  return NoticesService.createDraft(guard.data, input);
}

/**
 * Updates an existing draft notice.
 */
export async function updateNoticeDraftAction(
  noticeId: string,
  input: UpdateNoticeInput
): Promise<Result<NoticeDTO>> {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) {
    return guard as Result<never>;
  }
  return NoticesService.updateDraft(guard.data, noticeId, input);
}

/**
 * Deletes an unpublished draft notice.
 */
export async function deleteNoticeDraftAction(noticeId: string): Promise<Result<{ deleted: boolean }>> {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) {
    return guard as Result<never>;
  }
  return NoticesService.deleteDraft(guard.data, noticeId);
}

/**
 * Publishes a draft notice, assigning a permanent sequential circular number.
 */
export async function publishNoticeAction(noticeId: string): Promise<Result<NoticeDTO>> {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) {
    return guard as Result<never>;
  }
  return NoticesService.publishNotice(guard.data, noticeId);
}

/**
 * Creates an official revision (corrigendum) for an active published circular.
 */
export async function createNoticeRevisionAction(
  noticeId: string,
  input: CreateRevisionInput
): Promise<Result<NoticeDTO>> {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) {
    return guard as Result<never>;
  }
  return NoticesService.createRevision(guard.data, noticeId, input);
}

/**
 * Archives an active published notice with mandatory justification.
 */
export async function archiveNoticeAction(
  noticeId: string,
  input: ArchiveNoticeInput
): Promise<Result<NoticeDTO>> {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) {
    return guard as Result<never>;
  }
  return NoticesService.archiveNotice(guard.data, noticeId, input);
}

/**
 * Retrieves the acknowledgement report for a published notice.
 * Strictly enforces HOD reporting authority scope for ACADEMIC_ADMIN.
 */
export async function getNoticeAcknowledgementReportAction(
  noticeId: string
): Promise<Result<AcknowledgementReportDTO>> {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) {
    return guard as Result<never>;
  }
  return NoticesService.getNoticeAcknowledgementReport(guard.data, noticeId);
}

/**
 * Retrieves the full revision history chain for a circular.
 */
export async function getNoticeRevisionHistoryAction(noticeId: string): Promise<Result<NoticeDTO[]>> {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) {
    return guard as Result<never>;
  }
  return NoticesService.getRevisionHistory(guard.data, noticeId);
}

/**
 * Lists archived notices for compliance and audit.
 */
export async function listArchivedNoticesAction(filter?: {
  departmentId?: string;
  academicYearCode?: string;
}): Promise<Result<NoticeDTO[]>> {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) {
    return guard as Result<never>;
  }
  return NoticesService.listArchivedNotices(guard.data, filter);
}

/**
 * Retrieves active departments and programmes for dynamic audience selection.
 */
export async function getNoticeAudienceOptionsAction(): Promise<
  Result<{
    departments: Array<{ id: string; name: string; code: string }>;
    programmes: Array<{ id: string; name: string; code: string; departmentId: string }>;
  }>
> {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) {
    return guard as Result<never>;
  }

  const [deptRes, progRes] = await Promise.all([
    AcademicRepository.getDepartments(),
    AcademicRepository.getProgrammes(),
  ]);

  if (!deptRes.success || !deptRes.data) {
    return { success: false, error: deptRes.error || "Failed to load departments" };
  }
  if (!progRes.success || !progRes.data) {
    return { success: false, error: progRes.error || "Failed to load programmes" };
  }

  return {
    success: true,
    data: {
      departments: deptRes.data.map((d) => ({ id: d.id, name: d.name, code: d.code })),
      programmes: progRes.data.map((p) => ({
        id: p.id,
        name: p.name,
        code: p.code,
        departmentId: p.departmentId,
      })),
    },
  };
}

/**
 * Records a read receipt when a user opens a circular detail view.
 */
export async function recordReadReceiptAction(
  noticeId: string
): Promise<Result<{ alreadyExisted: boolean }>> {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) {
    return guard as Result<never>;
  }
  return NoticesService.recordReadReceipt(guard.data, noticeId);
}

/**
 * Records explicit circular acknowledgement for an eligible recipient.
 */
export async function acknowledgeNoticeAction(
  noticeId: string
): Promise<Result<{ alreadyExisted: boolean; acknowledgedAt: Date }>> {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) {
    return guard as Result<never>;
  }
  return NoticesService.acknowledgeNotice(guard.data, noticeId);
}

/**
 * Retrieves active notices eligible for the authenticated recipient.
 * Enforces audience scope, departmental boundaries, publication status, and non-expiry.
 */
export async function getRecipientNoticesAction(): Promise<Result<NoticeDTO[]>> {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) {
    return guard as Result<never>;
  }
  return NoticesService.getActiveNoticesForUser(guard.data);
}

/**
 * Retrieves details for a specific circular for the authenticated recipient.
 * Strictly verifies publication status, non-expiry, revision state, and recipient eligibility.
 */
export async function getRecipientNoticeDetailAction(
  noticeId: string
): Promise<Result<NoticeDTO>> {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) {
    return guard as Result<never>;
  }
  return NoticesService.getNoticeDetailsForUser(guard.data, noticeId);
}

