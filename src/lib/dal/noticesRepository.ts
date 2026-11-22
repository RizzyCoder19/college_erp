import prisma from "@/lib/db";
import { Prisma, InstitutionalNotice, NoticeReadReceipt, NoticeAcknowledgement } from "@prisma/client";
import { Result } from "./types";

export type NoticeCategory = "ACADEMIC" | "ADMINISTRATIVE" | "EXAMINATION" | "FACILITY" | "EVENT";
export type NoticePriority = "NORMAL" | "HIGH" | "URGENT";
export type NoticeAudience = "CAMPUS_WIDE" | "STUDENTS_ONLY" | "FACULTY_ONLY" | "DEPARTMENT_SCOPED" | "PROGRAMME_SCOPED";
export type NoticeStatus = "DRAFT" | "PUBLISHED" | "SUPERSEDED" | "ARCHIVED";

export interface CreateDraftDTO {
  academicYearCode: string;
  title: string;
  content: string;
  category?: NoticeCategory;
  priority?: NoticePriority;
  targetAudience?: NoticeAudience;
  departmentId?: string | null;
  programmeId?: string | null;
  authorUserId: string;
  authorStaffId?: string | null;
  authorNameSnapshot: string;
  authorTitleSnapshot?: string | null;
  expiresAt?: Date | null;
  requiresAcknowledgement?: boolean;
}

export interface UpdateDraftDTO {
  title?: string;
  content?: string;
  category?: NoticeCategory;
  priority?: NoticePriority;
  targetAudience?: NoticeAudience;
  departmentId?: string | null;
  programmeId?: string | null;
  expiresAt?: Date | null;
  requiresAcknowledgement?: boolean;
}

export interface NoticeDraftFilter {
  authorUserId?: string;
  departmentId?: string;
  programmeId?: string;
  category?: NoticeCategory;
}

export interface AdministrativeNoticeFilter {
  status?: NoticeStatus | "ALL";
  category?: NoticeCategory;
  priority?: NoticePriority;
  targetAudience?: NoticeAudience;
  search?: string;
  departmentId?: string;
  programmeId?: string;
}

export interface NoticeMetricsDTO {
  totalPublished: number;
  totalDrafts: number;
  totalArchived: number;
  awaitingAcknowledgement: number;
}

export interface NoticeRecipientCriteria {
  userId: string;
  role: string;
  departmentId?: string | null;
  programmeId?: string | null;
}

export interface NoticeDTO {
  id: string;
  noticeNumber: string | null;
  academicYearCode: string;
  title: string;
  content: string;
  category: string;
  priority: string;
  targetAudience: string;
  departmentId: string | null;
  departmentName?: string | null;
  programmeId: string | null;
  programmeName?: string | null;
  version: number;
  isLatest: boolean;
  rootNoticeId: string | null;
  predecessorId: string | null;
  revisionReason: string | null;
  status: string;
  authorUserId: string;
  authorNameSnapshot: string;
  authorTitleSnapshot: string | null;
  publishedAt: Date | null;
  publishedById: string | null;
  publisherNameSnapshot: string | null;
  publisherTitleSnapshot: string | null;
  archivedAt: Date | null;
  archivedById: string | null;
  archivalReason: string | null;
  expiresAt: Date | null;
  requiresAcknowledgement: boolean;
  createdAt: Date;
  updatedAt: Date;
  isRead?: boolean;
  readAt?: Date | null;
  isAcknowledged?: boolean;
  acknowledgedAt?: Date | null;
}

export interface RecipientStatusDTO {
  noticeId: string;
  userId: string;
  hasRead: boolean;
  readAt: Date | null;
  readVersion: number | null;
  hasAcknowledged: boolean;
  acknowledgedAt: Date | null;
  acknowledgedVersion: number | null;
}

export interface RecipientDetailItemDTO {
  userId: string;
  fullName: string;
  email: string;
  role: string;
  departmentName?: string | null;
  programmeName?: string | null;
  hasRead: boolean;
  readAt: Date | null;
  hasAcknowledged: boolean;
  acknowledgedAt: Date | null;
}

export interface AcknowledgementReportDTO {
  noticeId: string;
  noticeNumber: string | null;
  title: string;
  targetAudience: string;
  version: number;
  requiresAcknowledgement: boolean;
  eligibleRecipientCount: number;
  readReceiptCount: number;
  acknowledgedCount: number;
  pendingCount: number;
  recipients: RecipientDetailItemDTO[];
}

type NoticeRecord = InstitutionalNotice & {
  department?: { id: string; name: string; code: string } | null;
  programme?: { id: string; name: string; code: string } | null;
  readReceipts?: Array<{ userId: string; readAt: Date }>;
  acknowledgements?: Array<{ userId: string; acknowledgedAt: Date }>;
};

function mapNoticeToDTO(notice: NoticeRecord, userId?: string): NoticeDTO {
  let isRead = false;
  let readAt: Date | null = null;
  let isAcknowledged = false;
  let acknowledgedAt: Date | null = null;

  if (userId && notice.readReceipts && Array.isArray(notice.readReceipts)) {
    const rr = notice.readReceipts.find((r) => r.userId === userId);
    if (rr) {
      isRead = true;
      readAt = rr.readAt;
    }
  }

  if (userId && notice.acknowledgements && Array.isArray(notice.acknowledgements)) {
    const ack = notice.acknowledgements.find((a) => a.userId === userId);
    if (ack) {
      isAcknowledged = true;
      acknowledgedAt = ack.acknowledgedAt;
    }
  }

  return {
    id: notice.id,
    noticeNumber: notice.noticeNumber,
    academicYearCode: notice.academicYearCode,
    title: notice.title,
    content: notice.content,
    category: notice.category,
    priority: notice.priority,
    targetAudience: notice.targetAudience,
    departmentId: notice.departmentId,
    departmentName: notice.department?.name ?? null,
    programmeId: notice.programmeId,
    programmeName: notice.programme?.name ?? null,
    version: notice.version,
    isLatest: notice.isLatest,
    rootNoticeId: notice.rootNoticeId,
    predecessorId: notice.predecessorId,
    revisionReason: notice.revisionReason,
    status: notice.status,
    authorUserId: notice.authorUserId,
    authorNameSnapshot: notice.authorNameSnapshot,
    authorTitleSnapshot: notice.authorTitleSnapshot,
    publishedAt: notice.publishedAt,
    publishedById: notice.publishedById,
    publisherNameSnapshot: notice.publisherNameSnapshot,
    publisherTitleSnapshot: notice.publisherTitleSnapshot,
    archivedAt: notice.archivedAt,
    archivedById: notice.archivedById,
    archivalReason: notice.archivalReason,
    expiresAt: notice.expiresAt,
    requiresAcknowledgement: notice.requiresAcknowledgement,
    createdAt: notice.createdAt,
    updatedAt: notice.updatedAt,
    isRead,
    readAt,
    isAcknowledged,
    acknowledgedAt,
  };
}

export class NoticesRepository {
  // ==========================================================================
  // DRAFT OPERATIONS
  // ==========================================================================

  /**
   * Creates a new unpublished notice draft.
   */
  static async createDraft(dto: CreateDraftDTO): Promise<Result<NoticeDTO>> {
    try {
      const notice = await prisma.institutionalNotice.create({
        data: {
          academicYearCode: dto.academicYearCode,
          title: dto.title,
          content: dto.content,
          category: dto.category ?? "ADMINISTRATIVE",
          priority: dto.priority ?? "NORMAL",
          targetAudience: dto.targetAudience ?? "CAMPUS_WIDE",
          departmentId: dto.departmentId ?? null,
          programmeId: dto.programmeId ?? null,
          status: "DRAFT",
          version: 1,
          isLatest: true,
          authorUserId: dto.authorUserId,
          authorStaffId: dto.authorStaffId ?? null,
          authorNameSnapshot: dto.authorNameSnapshot,
          authorTitleSnapshot: dto.authorTitleSnapshot ?? null,
          expiresAt: dto.expiresAt ?? null,
          requiresAcknowledgement: dto.requiresAcknowledgement ?? false,
        },
        include: {
          department: true,
          programme: true,
        },
      });

      return { success: true, data: mapNoticeToDTO(notice) };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to create notice draft";
      return { success: false, error: message };
    }
  }

  /**
   * Retrieves any notice by its primary ID.
   */
  static async getNoticeById(id: string, userId?: string): Promise<Result<NoticeDTO>> {
    try {
      const notice = await prisma.institutionalNotice.findUnique({
        where: { id },
        include: {
          department: true,
          programme: true,
          readReceipts: userId ? { where: { userId } } : false,
          acknowledgements: userId ? { where: { userId } } : false,
        },
      });

      if (!notice) {
        return { success: false, error: "Notice not found", code: "NOT_FOUND" };
      }

      return { success: true, data: mapNoticeToDTO(notice, userId) };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to retrieve notice";
      return { success: false, error: message };
    }
  }

  /**
   * Updates an existing draft notice. Published notices are strictly rejected.
   */
  static async updateDraft(id: string, dto: UpdateDraftDTO): Promise<Result<NoticeDTO>> {
    try {
      const existing = await prisma.institutionalNotice.findUnique({ where: { id } });
      if (!existing) {
        return { success: false, error: "Draft not found", code: "NOT_FOUND" };
      }
      if (existing.status !== "DRAFT") {
        return {
          success: false,
          error: "Published, superseded, or archived circulars cannot be updated in-place.",
          code: "IMMUTABLE_PUBLISHED_NOTICE",
        };
      }

      const updated = await prisma.institutionalNotice.update({
        where: { id },
        data: {
          title: dto.title ?? existing.title,
          content: dto.content ?? existing.content,
          category: dto.category ?? existing.category,
          priority: dto.priority ?? existing.priority,
          targetAudience: dto.targetAudience ?? existing.targetAudience,
          departmentId: dto.departmentId !== undefined ? dto.departmentId : existing.departmentId,
          programmeId: dto.programmeId !== undefined ? dto.programmeId : existing.programmeId,
          expiresAt: dto.expiresAt !== undefined ? dto.expiresAt : existing.expiresAt,
          requiresAcknowledgement:
            dto.requiresAcknowledgement !== undefined
              ? dto.requiresAcknowledgement
              : existing.requiresAcknowledgement,
        },
        include: {
          department: true,
          programme: true,
        },
      });

      return { success: true, data: mapNoticeToDTO(updated) };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to update notice draft";
      return { success: false, error: message };
    }
  }

  /**
   * Lists drafts matching criteria.
   */
  static async listDrafts(filter?: NoticeDraftFilter): Promise<Result<NoticeDTO[]>> {
    try {
      const where: Prisma.InstitutionalNoticeWhereInput = {
        status: "DRAFT",
      };

      if (filter?.authorUserId) {
        where.authorUserId = filter.authorUserId;
      }
      if (filter?.departmentId) {
        where.departmentId = filter.departmentId;
      }
      if (filter?.programmeId) {
        where.programmeId = filter.programmeId;
      }
      if (filter?.category) {
        where.category = filter.category;
      }

      const drafts = await prisma.institutionalNotice.findMany({
        where,
        orderBy: { updatedAt: "desc" },
        include: {
          department: true,
          programme: true,
        },
      });

      return { success: true, data: drafts.map((d) => mapNoticeToDTO(d)) };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to list notice drafts";
      return { success: false, error: message };
    }
  }

  /**
   * Safely deletes an unpublished draft. Rejects deletion if notice is already published.
   */
  static async deleteDraft(id: string): Promise<Result<{ deleted: boolean }>> {
    try {
      const existing = await prisma.institutionalNotice.findUnique({ where: { id } });
      if (!existing) {
        return { success: false, error: "Draft not found", code: "NOT_FOUND" };
      }
      if (existing.status !== "DRAFT") {
        return {
          success: false,
          error: "Cannot delete notice: only unpublished drafts can be deleted.",
          code: "CANNOT_DELETE_PUBLISHED_NOTICE",
        };
      }

      await prisma.institutionalNotice.delete({ where: { id } });
      return { success: true, data: { deleted: true } };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to delete notice draft";
      return { success: false, error: message };
    }
  }

  // ==========================================================================
  // PUBLISHED & ACTIVE NOTICES RETRIEVAL
  // ==========================================================================

  /**
   * Retrieves a published notice by ID.
   */
  static async getPublishedNoticeById(id: string, userId?: string): Promise<Result<NoticeDTO>> {
    try {
      const notice = await prisma.institutionalNotice.findFirst({
        where: { id, status: "PUBLISHED" },
        include: {
          department: true,
          programme: true,
          readReceipts: userId ? { where: { userId } } : false,
          acknowledgements: userId ? { where: { userId } } : false,
        },
      });

      if (!notice) {
        return { success: false, error: "Published notice not found", code: "NOT_FOUND" };
      }

      return { success: true, data: mapNoticeToDTO(notice, userId) };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to retrieve published notice";
      return { success: false, error: message };
    }
  }

  /**
   * Lists active, published, latest notices tailored to recipient eligibility.
   * Excludes expired circulars automatically.
   */
  static async listActiveNoticesForRecipient(criteria: NoticeRecipientCriteria): Promise<Result<NoticeDTO[]>> {
    try {
      const now = new Date();
      const audienceConditions: Prisma.InstitutionalNoticeWhereInput[] = [
        { targetAudience: "CAMPUS_WIDE" },
      ];

      if (criteria.role === "STUDENT_VIEWER") {
        audienceConditions.push({ targetAudience: "STUDENTS_ONLY" });
        if (criteria.departmentId) {
          audienceConditions.push({
            targetAudience: "DEPARTMENT_SCOPED",
            departmentId: criteria.departmentId,
          });
        }
        if (criteria.programmeId) {
          audienceConditions.push({
            targetAudience: "PROGRAMME_SCOPED",
            programmeId: criteria.programmeId,
          });
        }
      } else if (criteria.role === "FACULTY_MEMBER") {
        audienceConditions.push({ targetAudience: "FACULTY_ONLY" });
        if (criteria.departmentId) {
          audienceConditions.push({
            targetAudience: "DEPARTMENT_SCOPED",
            departmentId: criteria.departmentId,
          });
        }
      } else if (criteria.role === "SYSTEM_ADMIN" || criteria.role === "ACADEMIC_ADMIN") {
        // Administrative users see all active circulars
        audienceConditions.push(
          { targetAudience: "STUDENTS_ONLY" },
          { targetAudience: "FACULTY_ONLY" },
          { targetAudience: "DEPARTMENT_SCOPED" },
          { targetAudience: "PROGRAMME_SCOPED" }
        );
      }

      const notices = await prisma.institutionalNotice.findMany({
        where: {
          status: "PUBLISHED",
          isLatest: true,
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
          AND: [{ OR: audienceConditions }],
        },
        orderBy: [{ priority: "desc" }, { publishedAt: "desc" }],
        include: {
          department: true,
          programme: true,
          readReceipts: { where: { userId: criteria.userId } },
          acknowledgements: { where: { userId: criteria.userId } },
        },
      });

      return {
        success: true,
        data: notices.map((n) => mapNoticeToDTO(n, criteria.userId)),
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to list active notices";
      return { success: false, error: message };
    }
  }

  /**
   * Retrieves notices by specific target audience.
   */
  static async listNoticesByAudience(audience: NoticeAudience): Promise<Result<NoticeDTO[]>> {
    try {
      const notices = await prisma.institutionalNotice.findMany({
        where: { targetAudience: audience, status: "PUBLISHED", isLatest: true },
        orderBy: { publishedAt: "desc" },
        include: { department: true, programme: true },
      });
      return { success: true, data: notices.map((n) => mapNoticeToDTO(n)) };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to list notices by audience";
      return { success: false, error: message };
    }
  }

  /**
   * Lists department-scoped notices.
   */
  static async listDepartmentScopedNotices(departmentId: string): Promise<Result<NoticeDTO[]>> {
    try {
      const notices = await prisma.institutionalNotice.findMany({
        where: { departmentId, targetAudience: "DEPARTMENT_SCOPED", status: "PUBLISHED", isLatest: true },
        orderBy: { publishedAt: "desc" },
        include: { department: true, programme: true },
      });
      return { success: true, data: notices.map((n) => mapNoticeToDTO(n)) };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to list department notices";
      return { success: false, error: message };
    }
  }

  /**
   * Lists programme-scoped notices.
   */
  static async listProgrammeScopedNotices(programmeId: string): Promise<Result<NoticeDTO[]>> {
    try {
      const notices = await prisma.institutionalNotice.findMany({
        where: { programmeId, targetAudience: "PROGRAMME_SCOPED", status: "PUBLISHED", isLatest: true },
        orderBy: { publishedAt: "desc" },
        include: { department: true, programme: true },
      });
      return { success: true, data: notices.map((n) => mapNoticeToDTO(n)) };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to list programme notices";
      return { success: false, error: message };
    }
  }

  /**
   * Retrieves complete revision history for a notice chain.
   */
  static async getRevisionHistory(rootNoticeIdOrId: string): Promise<Result<NoticeDTO[]>> {
    try {
      const target = await prisma.institutionalNotice.findUnique({
        where: { id: rootNoticeIdOrId },
        select: { id: true, rootNoticeId: true },
      });

      if (!target) {
        return { success: false, error: "Notice not found", code: "NOT_FOUND" };
      }

      const rootId = target.rootNoticeId || target.id;

      const chain = await prisma.institutionalNotice.findMany({
        where: {
          OR: [{ id: rootId }, { rootNoticeId: rootId }],
        },
        orderBy: { version: "asc" },
        include: { department: true, programme: true },
      });

      return { success: true, data: chain.map((n) => mapNoticeToDTO(n)) };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to retrieve revision history";
      return { success: false, error: message };
    }
  }

  // ==========================================================================
  // ADMINISTRATIVE & WORKSPACE OPERATIONS
  // ==========================================================================

  /**
   * Retrieves summary metrics across notices for the administrative workspace.
   */
  static async getNoticeMetrics(): Promise<Result<NoticeMetricsDTO>> {
    try {
      const [totalPublished, totalDrafts, totalArchived, awaitingAcknowledgement] = await Promise.all([
        prisma.institutionalNotice.count({ where: { status: "PUBLISHED", isLatest: true } }),
        prisma.institutionalNotice.count({ where: { status: "DRAFT" } }),
        prisma.institutionalNotice.count({ where: { status: "ARCHIVED" } }),
        prisma.institutionalNotice.count({
          where: { status: "PUBLISHED", isLatest: true, requiresAcknowledgement: true },
        }),
      ]);

      return {
        success: true,
        data: {
          totalPublished,
          totalDrafts,
          totalArchived,
          awaitingAcknowledgement,
        },
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to retrieve notice metrics";
      return { success: false, error: message };
    }
  }

  /**
   * Lists notices for administrative workspace with status, filter, and keyword search support.
   */
  static async listAdministrativeNotices(filter?: AdministrativeNoticeFilter): Promise<Result<NoticeDTO[]>> {
    try {
      const where: Prisma.InstitutionalNoticeWhereInput = {};

      if (filter?.status && filter.status !== "ALL") {
        if (filter.status === "PUBLISHED") {
          where.status = "PUBLISHED";
          where.isLatest = true;
        } else {
          where.status = filter.status;
        }
      } else {
        // By default ("ALL"), show all latest records (Drafts, Latest Published, Latest Archived)
        where.isLatest = true;
      }

      if (filter?.category) {
        where.category = filter.category;
      }
      if (filter?.priority) {
        where.priority = filter.priority;
      }
      if (filter?.targetAudience) {
        where.targetAudience = filter.targetAudience;
      }
      if (filter?.departmentId) {
        where.departmentId = filter.departmentId;
      }
      if (filter?.programmeId) {
        where.programmeId = filter.programmeId;
      }

      if (filter?.search && filter.search.trim().length > 0) {
        const q = filter.search.trim();
        where.OR = [
          { title: { contains: q } },
          { content: { contains: q } },
          { noticeNumber: { contains: q } },
          { authorNameSnapshot: { contains: q } },
        ];
      }

      const notices = await prisma.institutionalNotice.findMany({
        where,
        orderBy: [{ updatedAt: "desc" }],
        include: {
          department: true,
          programme: true,
        },
      });

      return { success: true, data: notices.map((n) => mapNoticeToDTO(n)) };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to list administrative notices";
      return { success: false, error: message };
    }
  }

  // ==========================================================================
  // HISTORICAL OPERATIONS
  // ==========================================================================

  /**
   * Lists archived notices for authorized audit.
   */
  static async listArchivedNotices(filter?: { departmentId?: string; academicYearCode?: string }): Promise<Result<NoticeDTO[]>> {
    try {
      const where: Prisma.InstitutionalNoticeWhereInput = {
        status: "ARCHIVED",
      };
      if (filter?.departmentId) where.departmentId = filter.departmentId;
      if (filter?.academicYearCode) where.academicYearCode = filter.academicYearCode;

      const archived = await prisma.institutionalNotice.findMany({
        where,
        orderBy: { archivedAt: "desc" },
        include: { department: true, programme: true },
      });
      return { success: true, data: archived.map((n) => mapNoticeToDTO(n)) };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to list archived notices";
      return { success: false, error: message };
    }
  }

  /**
   * Lists superseded versions of circulars.
   */
  static async getSupersededVersions(rootNoticeIdOrId: string): Promise<Result<NoticeDTO[]>> {
    try {
      const target = await prisma.institutionalNotice.findUnique({
        where: { id: rootNoticeIdOrId },
        select: { id: true, rootNoticeId: true },
      });

      if (!target) {
        return { success: false, error: "Notice not found", code: "NOT_FOUND" };
      }

      const rootId = target.rootNoticeId || target.id;
      const superseded = await prisma.institutionalNotice.findMany({
        where: {
          status: "SUPERSEDED",
          OR: [{ id: rootId }, { rootNoticeId: rootId }],
        },
        orderBy: { version: "desc" },
        include: { department: true, programme: true },
      });
      return { success: true, data: superseded.map((n) => mapNoticeToDTO(n)) };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to list superseded notices";
      return { success: false, error: message };
    }
  }

  /**
   * Retrieves expired notices for historical/compliance audit without deletion.
   */
  static async listExpiredNotices(filter?: { departmentId?: string; academicYearCode?: string }): Promise<Result<NoticeDTO[]>> {
    try {
      const now = new Date();
      const where: Prisma.InstitutionalNoticeWhereInput = {
        status: "PUBLISHED",
        expiresAt: { lte: now },
      };
      if (filter?.departmentId) where.departmentId = filter.departmentId;
      if (filter?.academicYearCode) where.academicYearCode = filter.academicYearCode;

      const expired = await prisma.institutionalNotice.findMany({
        where,
        orderBy: { expiresAt: "desc" },
        include: { department: true, programme: true },
      });
      return { success: true, data: expired.map((n) => mapNoticeToDTO(n)) };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to list expired notices";
      return { success: false, error: message };
    }
  }

  // ==========================================================================
  // SEQUENCE OPERATIONS
  // ==========================================================================

  /**
   * Atomically allocates the next sequential integer for an academic year.
   * Concurrency-safe: uses Prisma upsert with increment.
   */
  static async allocateNoticeSequence(
    academicYearCode: string,
    tx?: Prisma.TransactionClient
  ): Promise<Result<number>> {
    try {
      const client = tx ?? prisma;
      const seq = await client.noticeSequence.upsert({
        where: { academicYearCode },
        create: { academicYearCode, lastSequence: 1 },
        update: { lastSequence: { increment: 1 } },
      });

      return { success: true, data: seq.lastSequence };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to allocate notice sequence";
      return { success: false, error: message };
    }
  }

  // ==========================================================================
  // READ RECEIPT OPERATIONS
  // ==========================================================================

  /**
   * Retrieves a user's read receipt for a notice.
   */
  static async getReadReceipt(noticeId: string, userId: string): Promise<Result<NoticeReadReceipt | null>> {
    try {
      const receipt = await prisma.noticeReadReceipt.findUnique({
        where: { noticeId_userId: { noticeId, userId } },
      });
      return { success: true, data: receipt };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to retrieve read receipt";
      return { success: false, error: message };
    }
  }

  /**
   * Idempotently creates a NoticeReadReceipt record.
   * If a receipt already exists, returns the original record without modifying readAt.
   */
  static async createReadReceiptIdempotent(
    noticeId: string,
    userId: string,
    readVersion: number
  ): Promise<Result<{ record: NoticeReadReceipt; alreadyExisted: boolean }>> {
    try {
      // Standalone create with unique-constraint fallback
      try {
        const created = await prisma.noticeReadReceipt.create({
          data: { noticeId, userId, readVersion },
        });
        return { success: true, data: { record: created, alreadyExisted: false } };
      } catch (err: unknown) {
        const prismaErr = err as { code?: string; message?: string };
        if (prismaErr.code === "P2002" || prismaErr.message?.includes("UNIQUE constraint failed")) {
          const existing = await prisma.noticeReadReceipt.findUnique({
            where: { noticeId_userId: { noticeId, userId } },
          });
          if (existing) {
            return { success: true, data: { record: existing, alreadyExisted: true } };
          }
        }
        throw err;
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to record read receipt";
      return { success: false, error: message };
    }
  }

  // ==========================================================================
  // ACKNOWLEDGEMENT OPERATIONS
  // ==========================================================================

  /**
   * Retrieves a user's acknowledgement for a notice.
   */
  static async getAcknowledgement(noticeId: string, userId: string): Promise<Result<NoticeAcknowledgement | null>> {
    try {
      const ack = await prisma.noticeAcknowledgement.findUnique({
        where: { noticeId_userId: { noticeId, userId } },
      });
      return { success: true, data: ack };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to retrieve acknowledgement";
      return { success: false, error: message };
    }
  }

  /**
   * Idempotently creates a NoticeAcknowledgement record.
   * If an acknowledgement already exists, returns the original record with original timestamp.
   */
  static async createAcknowledgementIdempotent(
    noticeId: string,
    userId: string,
    acknowledgedVersion: number
  ): Promise<Result<{ record: NoticeAcknowledgement; alreadyExisted: boolean }>> {
    try {
      try {
        const created = await prisma.noticeAcknowledgement.create({
          data: { noticeId, userId, acknowledgedVersion },
        });
        return { success: true, data: { record: created, alreadyExisted: false } };
      } catch (err: unknown) {
        const prismaErr = err as { code?: string; message?: string };
        if (prismaErr.code === "P2002" || prismaErr.message?.includes("UNIQUE constraint failed")) {
          const existing = await prisma.noticeAcknowledgement.findUnique({
            where: { noticeId_userId: { noticeId, userId } },
          });
          if (existing) {
            return { success: true, data: { record: existing, alreadyExisted: true } };
          }
        }
        throw err;
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to record acknowledgement";
      return { success: false, error: message };
    }
  }

  /**
   * Retrieves a recipient's read and acknowledgement status on a specific circular.
   */
  static async getRecipientStatus(noticeId: string, userId: string): Promise<Result<RecipientStatusDTO>> {
    try {
      const [read, ack] = await Promise.all([
        prisma.noticeReadReceipt.findUnique({ where: { noticeId_userId: { noticeId, userId } } }),
        prisma.noticeAcknowledgement.findUnique({ where: { noticeId_userId: { noticeId, userId } } }),
      ]);

      return {
        success: true,
        data: {
          noticeId,
          userId,
          hasRead: Boolean(read),
          readAt: read?.readAt ?? null,
          readVersion: read?.readVersion ?? null,
          hasAcknowledged: Boolean(ack),
          acknowledgedAt: ack?.acknowledgedAt ?? null,
          acknowledgedVersion: ack?.acknowledgedVersion ?? null,
        },
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to retrieve recipient status";
      return { success: false, error: message };
    }
  }

  /**
   * Computes acknowledgement report with eligible cohort metrics.
   */
  static async getEligibleAcknowledgementReport(noticeId: string): Promise<Result<AcknowledgementReportDTO>> {
    try {
      const notice = await prisma.institutionalNotice.findUnique({
        where: { id: noticeId },
        include: {
          department: true,
          programme: true,
          readReceipts: true,
          acknowledgements: true,
        },
      });

      if (!notice) {
        return { success: false, error: "Notice not found", code: "NOT_FOUND" };
      }

      // Resolve eligible recipients based on targetAudience
      let eligibleUsers: Array<{
        id: string;
        fullName: string;
        email: string;
        role: string;
        staff?: { department?: { name: string } | null } | null;
        student?: { enrolments: Array<{ programme?: { name: string; department?: { name: string } | null } | null }> } | null;
      }> = [];

      if (notice.targetAudience === "CAMPUS_WIDE") {
        eligibleUsers = await prisma.userAccount.findMany({
          where: { isActive: true, role: { in: ["STUDENT_VIEWER", "FACULTY_MEMBER"] } },
          select: {
            id: true,
            fullName: true,
            email: true,
            role: true,
            staff: { select: { department: { select: { name: true } } } },
            student: {
              select: {
                enrolments: {
                  where: { status: "ENROLLED" },
                  take: 1,
                  select: { programme: { select: { name: true, department: { select: { name: true } } } } },
                },
              },
            },
          },
        });
      } else if (notice.targetAudience === "STUDENTS_ONLY") {
        eligibleUsers = await prisma.userAccount.findMany({
          where: { isActive: true, role: "STUDENT_VIEWER" },
          select: {
            id: true,
            fullName: true,
            email: true,
            role: true,
            student: {
              select: {
                enrolments: {
                  where: { status: "ENROLLED" },
                  take: 1,
                  select: { programme: { select: { name: true, department: { select: { name: true } } } } },
                },
              },
            },
          },
        });
      } else if (notice.targetAudience === "FACULTY_ONLY") {
        eligibleUsers = await prisma.userAccount.findMany({
          where: { isActive: true, role: "FACULTY_MEMBER" },
          select: {
            id: true,
            fullName: true,
            email: true,
            role: true,
            staff: { select: { department: { select: { name: true } } } },
          },
        });
      } else if (notice.targetAudience === "DEPARTMENT_SCOPED" && notice.departmentId) {
        // Staff of department + Students enrolled in programmes of this department
        eligibleUsers = await prisma.userAccount.findMany({
          where: {
            isActive: true,
            OR: [
              {
                role: "FACULTY_MEMBER",
                staff: { departmentId: notice.departmentId },
              },
              {
                role: "STUDENT_VIEWER",
                student: {
                  enrolments: {
                    some: {
                      status: "ENROLLED",
                      programme: { departmentId: notice.departmentId },
                    },
                  },
                },
              },
            ],
          },
          select: {
            id: true,
            fullName: true,
            email: true,
            role: true,
            staff: { select: { department: { select: { name: true } } } },
            student: {
              select: {
                enrolments: {
                  where: { status: "ENROLLED" },
                  take: 1,
                  select: { programme: { select: { name: true, department: { select: { name: true } } } } },
                },
              },
            },
          },
        });
      } else if (notice.targetAudience === "PROGRAMME_SCOPED" && notice.programmeId) {
        // Students enrolled in this specific programme
        eligibleUsers = await prisma.userAccount.findMany({
          where: {
            isActive: true,
            role: "STUDENT_VIEWER",
            student: {
              enrolments: {
                some: {
                  status: "ENROLLED",
                  programmeId: notice.programmeId,
                },
              },
            },
          },
          select: {
            id: true,
            fullName: true,
            email: true,
            role: true,
            student: {
              select: {
                enrolments: {
                  where: { status: "ENROLLED" },
                  take: 1,
                  select: { programme: { select: { name: true, department: { select: { name: true } } } } },
                },
              },
            },
          },
        });
      }

      const readMap = new Map<string, Date>();
      for (const rr of notice.readReceipts) {
        readMap.set(rr.userId, rr.readAt);
      }

      const ackMap = new Map<string, Date>();
      for (const ack of notice.acknowledgements) {
        ackMap.set(ack.userId, ack.acknowledgedAt);
      }

      let readReceiptCount = 0;
      let acknowledgedCount = 0;

      const recipients: RecipientDetailItemDTO[] = eligibleUsers.map((u) => {
        const hasRead = readMap.has(u.id);
        const readAt = readMap.get(u.id) ?? null;
        const hasAcknowledged = ackMap.has(u.id);
        const acknowledgedAt = ackMap.get(u.id) ?? null;

        if (hasRead) readReceiptCount++;
        if (hasAcknowledged) acknowledgedCount++;

        const deptName = u.staff?.department?.name ?? u.student?.enrolments[0]?.programme?.department?.name ?? null;
        const progName = u.student?.enrolments[0]?.programme?.name ?? null;

        return {
          userId: u.id,
          fullName: u.fullName,
          email: u.email,
          role: u.role,
          departmentName: deptName,
          programmeName: progName,
          hasRead,
          readAt,
          hasAcknowledged,
          acknowledgedAt,
        };
      });

      const eligibleRecipientCount = eligibleUsers.length;
      const pendingCount = eligibleRecipientCount - acknowledgedCount;

      return {
        success: true,
        data: {
          noticeId: notice.id,
          noticeNumber: notice.noticeNumber,
          title: notice.title,
          targetAudience: notice.targetAudience,
          version: notice.version,
          requiresAcknowledgement: notice.requiresAcknowledgement,
          eligibleRecipientCount,
          readReceiptCount,
          acknowledgedCount,
          pendingCount,
          recipients,
        },
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to generate acknowledgement report";
      return { success: false, error: message };
    }
  }
}
