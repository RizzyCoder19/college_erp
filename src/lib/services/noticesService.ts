import prisma from "@/lib/db";
import { AuthenticatedUser } from "@/lib/auth/session";
import { AcademicRepository } from "@/lib/dal/academicRepository";
import {
  NoticesRepository,
  NoticeCategory,
  NoticePriority,
  NoticeAudience,
  NoticeDTO,
  AcknowledgementReportDTO,
  AdministrativeNoticeFilter,
  NoticeMetricsDTO,
} from "@/lib/dal/noticesRepository";
import { Result } from "@/lib/dal/types";

export interface CreateNoticeInput {
  title: string;
  content: string;
  category?: NoticeCategory;
  priority?: NoticePriority;
  targetAudience?: NoticeAudience;
  departmentId?: string | null;
  programmeId?: string | null;
  expiresAt?: Date | null;
  requiresAcknowledgement?: boolean;
}

export interface UpdateNoticeInput {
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

export interface CreateRevisionInput {
  title: string;
  content: string;
  revisionReason: string;
  category?: NoticeCategory;
  priority?: NoticePriority;
  targetAudience?: NoticeAudience;
  departmentId?: string | null;
  programmeId?: string | null;
  expiresAt?: Date | null;
  requiresAcknowledgement?: boolean;
}

export interface ArchiveNoticeInput {
  reason: string;
}

export interface UserAffiliation {
  userId: string;
  role: string;
  staffId: string | null;
  studentId: string | null;
  departmentId: string | null;
  programmeId: string | null;
}

export class NoticesService {
  // ==========================================================================
  // HELPER METHODS: AUTHENTICATION, ATTRIBUTION & ELIGIBILITY
  // ==========================================================================

  /**
   * Resolves the author's verified institutional name and title.
   * If a Staff record exists, uses its designation.
   * If no Staff record exists, leaves title null (no invented titles).
   */
  private static async resolveAttributionSnapshots(actor: AuthenticatedUser): Promise<{
    nameSnapshot: string;
    titleSnapshot: string | null;
    staffId: string | null;
  }> {
    if (actor.staffId) {
      const staff = await prisma.staff.findUnique({
        where: { id: actor.staffId },
        select: { id: true, fullName: true, designation: true },
      });
      if (staff) {
        return {
          nameSnapshot: staff.fullName,
          titleSnapshot: staff.designation ?? null,
          staffId: staff.id,
        };
      }
    }

    return {
      nameSnapshot: actor.fullName,
      titleSnapshot: null,
      staffId: null,
    };
  }

  /**
   * Resolves a user's verified institutional relationships (Student -> Enrolment -> Programme/Dept, Staff -> Dept).
   */
  static async resolveUserAffiliation(userId: string): Promise<UserAffiliation> {
    const user = await prisma.userAccount.findUnique({
      where: { id: userId },
      select: {
        id: true,
        role: true,
        staffId: true,
        studentId: true,
        staff: {
          select: { id: true, departmentId: true },
        },
        student: {
          select: {
            id: true,
            enrolments: {
              where: { status: "ENROLLED" },
              orderBy: { enrolledAt: "desc" },
              take: 1,
              select: {
                programmeId: true,
                programme: { select: { departmentId: true } },
              },
            },
          },
        },
      },
    });

    if (!user) {
      return {
        userId,
        role: "STUDENT_VIEWER",
        staffId: null,
        studentId: null,
        departmentId: null,
        programmeId: null,
      };
    }

    let departmentId: string | null = null;
    let programmeId: string | null = null;

    if (user.staff) {
      departmentId = user.staff.departmentId;
    } else if (user.student && user.student.enrolments.length > 0) {
      const activeEnrolment = user.student.enrolments[0];
      programmeId = activeEnrolment.programmeId;
      departmentId = activeEnrolment.programme?.departmentId ?? null;
    }

    return {
      userId: user.id,
      role: user.role,
      staffId: user.staffId,
      studentId: user.studentId,
      departmentId,
      programmeId,
    };
  }

  /**
   * Validates target audience scope combinations.
   */
  private static validateAudienceScope(
    audience: NoticeAudience,
    departmentId?: string | null,
    programmeId?: string | null
  ): Result<{ valid: boolean }> {
    if (audience === "CAMPUS_WIDE" || audience === "STUDENTS_ONLY" || audience === "FACULTY_ONLY") {
      if (departmentId || programmeId) {
        return {
          success: false,
          error: `${audience} notices cannot be restricted to a specific department or programme.`,
          code: "INVALID_AUDIENCE_SCOPE",
        };
      }
    } else if (audience === "DEPARTMENT_SCOPED") {
      if (!departmentId) {
        return {
          success: false,
          error: "Department-scoped notices must specify a valid departmentId.",
          code: "MISSING_DEPARTMENT_ID",
        };
      }
      if (programmeId) {
        return {
          success: false,
          error: "Department-scoped notices cannot specify a programmeId.",
          code: "INVALID_AUDIENCE_SCOPE",
        };
      }
    } else if (audience === "PROGRAMME_SCOPED") {
      if (!programmeId) {
        return {
          success: false,
          error: "Programme-scoped notices must specify a valid programmeId.",
          code: "MISSING_PROGRAMME_ID",
        };
      }
      if (departmentId) {
        return {
          success: false,
          error: "Programme-scoped notices cannot specify a departmentId.",
          code: "INVALID_AUDIENCE_SCOPE",
        };
      }
    }

    return { success: true, data: { valid: true } };
  }

  /**
   * Checks whether a user is an eligible recipient for viewing a notice.
   */
  static checkRecipientEligibility(affiliation: UserAffiliation, notice: NoticeDTO): boolean {
    if (affiliation.role === "SYSTEM_ADMIN" || affiliation.role === "ACADEMIC_ADMIN") {
      return true;
    }

    if (notice.targetAudience === "CAMPUS_WIDE") {
      return true;
    }

    if (affiliation.role === "STUDENT_VIEWER") {
      if (notice.targetAudience === "STUDENTS_ONLY") return true;
      if (notice.targetAudience === "DEPARTMENT_SCOPED" && affiliation.departmentId && notice.departmentId === affiliation.departmentId) {
        return true;
      }
      if (notice.targetAudience === "PROGRAMME_SCOPED" && affiliation.programmeId && notice.programmeId === affiliation.programmeId) {
        return true;
      }
      return false;
    }

    if (affiliation.role === "FACULTY_MEMBER") {
      if (notice.targetAudience === "FACULTY_ONLY") return true;
      if (notice.targetAudience === "DEPARTMENT_SCOPED" && affiliation.departmentId && notice.departmentId === affiliation.departmentId) {
        return true;
      }
      return false;
    }

    return false;
  }

  /**
   * Evaluates whether an authenticated user is an eligible recipient subject to
   * circular acknowledgement obligations.
   * Administrative accounts (SYSTEM_ADMIN, ACADEMIC_ADMIN) are governance issuers
   * and are strictly excluded from recipient acknowledgement obligations.
   */
  static checkAcknowledgementEligibility(affiliation: UserAffiliation, notice: NoticeDTO): boolean {
    if (affiliation.role === "SYSTEM_ADMIN" || affiliation.role === "ACADEMIC_ADMIN") {
      return false;
    }

    if (notice.targetAudience === "CAMPUS_WIDE") {
      return affiliation.role === "STUDENT_VIEWER" || affiliation.role === "FACULTY_MEMBER";
    }

    if (affiliation.role === "STUDENT_VIEWER") {
      if (notice.targetAudience === "STUDENTS_ONLY") return true;
      if (notice.targetAudience === "DEPARTMENT_SCOPED" && affiliation.departmentId && notice.departmentId === affiliation.departmentId) {
        return true;
      }
      if (notice.targetAudience === "PROGRAMME_SCOPED" && affiliation.programmeId && notice.programmeId === affiliation.programmeId) {
        return true;
      }
      return false;
    }

    if (affiliation.role === "FACULTY_MEMBER") {
      if (notice.targetAudience === "FACULTY_ONLY") return true;
      if (notice.targetAudience === "DEPARTMENT_SCOPED" && affiliation.departmentId && notice.departmentId === affiliation.departmentId) {
        return true;
      }
      return false;
    }

    return false;
  }

  // ==========================================================================
  // DRAFT CREATION, EDITING & DELETION
  // ==========================================================================

  /**
   * Creates a new institutional notice draft.
   */
  static async createDraft(actor: AuthenticatedUser, input: CreateNoticeInput): Promise<Result<NoticeDTO>> {
    // 1. Authorization: only SYSTEM_ADMIN or ACADEMIC_ADMIN
    if (actor.role !== "SYSTEM_ADMIN" && actor.role !== "ACADEMIC_ADMIN") {
      return {
        success: false,
        error: "Access denied. Only institutional administrators can create notice drafts.",
        code: "FORBIDDEN",
      };
    }

    // 2. Input validation
    if (!input.title || input.title.trim().length < 3) {
      return { success: false, error: "Notice title must be at least 3 characters.", code: "INVALID_TITLE" };
    }
    if (!input.content || input.content.trim().length < 10) {
      return { success: false, error: "Notice content must be at least 10 characters.", code: "INVALID_CONTENT" };
    }

    const audience = input.targetAudience ?? "CAMPUS_WIDE";
    const scopeCheck = this.validateAudienceScope(audience, input.departmentId, input.programmeId);
    if (!scopeCheck.success) {
      return { success: false, error: scopeCheck.error, code: scopeCheck.code };
    }

    if (input.expiresAt && input.expiresAt.getTime() <= Date.now()) {
      return { success: false, error: "Notice expiry date must be in the future.", code: "INVALID_EXPIRY_DATE" };
    }

    // 3. Resolve academic year
    const ayRes = await AcademicRepository.getCurrentAcademicYear();
    if (!ayRes.success || !ayRes.data) {
      return { success: false, error: "No active academic year found for circular draft.", code: "NO_ACTIVE_ACADEMIC_YEAR" };
    }
    const academicYearCode = ayRes.data.code;

    // 4. Resolve verified attribution
    const attribution = await this.resolveAttributionSnapshots(actor);

    // 5. Create draft via repository
    return NoticesRepository.createDraft({
      academicYearCode,
      title: input.title.trim(),
      content: input.content.trim(),
      category: input.category ?? "ADMINISTRATIVE",
      priority: input.priority ?? "NORMAL",
      targetAudience: audience,
      departmentId: input.departmentId ?? null,
      programmeId: input.programmeId ?? null,
      authorUserId: actor.id,
      authorStaffId: attribution.staffId,
      authorNameSnapshot: attribution.nameSnapshot,
      authorTitleSnapshot: attribution.titleSnapshot,
      expiresAt: input.expiresAt ?? null,
      requiresAcknowledgement: input.requiresAcknowledgement ?? false,
    });
  }

  /**
   * Updates an existing draft notice.
   */
  static async updateDraft(actor: AuthenticatedUser, noticeId: string, input: UpdateNoticeInput): Promise<Result<NoticeDTO>> {
    if (actor.role !== "SYSTEM_ADMIN" && actor.role !== "ACADEMIC_ADMIN") {
      return { success: false, error: "Access denied.", code: "FORBIDDEN" };
    }

    const existingRes = await NoticesRepository.getNoticeById(noticeId);
    if (!existingRes.success || !existingRes.data) {
      return { success: false, error: "Notice not found.", code: "NOT_FOUND" };
    }
    const existing = existingRes.data;

    if (existing.status !== "DRAFT") {
      return {
        success: false,
        error: "Cannot edit notice: published circulars are immutable.",
        code: "IMMUTABLE_PUBLISHED_NOTICE",
      };
    }

    const audience = input.targetAudience ?? (existing.targetAudience as NoticeAudience);
    const deptId = input.departmentId !== undefined ? input.departmentId : existing.departmentId;
    const progId = input.programmeId !== undefined ? input.programmeId : existing.programmeId;

    const scopeCheck = this.validateAudienceScope(audience, deptId, progId);
    if (!scopeCheck.success) {
      return { success: false, error: scopeCheck.error, code: scopeCheck.code };
    }

    if (input.expiresAt && input.expiresAt.getTime() <= Date.now()) {
      return { success: false, error: "Notice expiry date must be in the future.", code: "INVALID_EXPIRY_DATE" };
    }

    return NoticesRepository.updateDraft(noticeId, {
      title: input.title?.trim(),
      content: input.content?.trim(),
      category: input.category,
      priority: input.priority,
      targetAudience: audience,
      departmentId: deptId,
      programmeId: progId,
      expiresAt: input.expiresAt,
      requiresAcknowledgement: input.requiresAcknowledgement,
    });
  }

  /**
   * Deletes an unpublished draft notice.
   */
  static async deleteDraft(actor: AuthenticatedUser, noticeId: string): Promise<Result<{ deleted: boolean }>> {
    if (actor.role !== "SYSTEM_ADMIN" && actor.role !== "ACADEMIC_ADMIN") {
      return { success: false, error: "Access denied.", code: "FORBIDDEN" };
    }

    const existingRes = await NoticesRepository.getNoticeById(noticeId);
    if (!existingRes.success || !existingRes.data) {
      return { success: false, error: "Notice not found.", code: "NOT_FOUND" };
    }
    const existing = existingRes.data;

    if (existing.status !== "DRAFT") {
      return {
        success: false,
        error: "Cannot delete notice: only unpublished drafts can be deleted.",
        code: "CANNOT_DELETE_PUBLISHED_NOTICE",
      };
    }

    // Only author or SYSTEM_ADMIN can delete the draft
    if (existing.authorUserId !== actor.id && actor.role !== "SYSTEM_ADMIN") {
      return {
        success: false,
        error: "Access denied. Only the author or a System Administrator can delete this draft.",
        code: "FORBIDDEN",
      };
    }

    return NoticesRepository.deleteDraft(noticeId);
  }

  // ==========================================================================
  // PUBLICATION
  // ==========================================================================

  /**
   * Atomically publishes a draft notice: allocates sequence and freezes publication metadata.
   */
  static async publishNotice(actor: AuthenticatedUser, noticeId: string): Promise<Result<NoticeDTO>> {
    if (actor.role !== "SYSTEM_ADMIN" && actor.role !== "ACADEMIC_ADMIN") {
      return { success: false, error: "Access denied. Only administrators can publish notices.", code: "FORBIDDEN" };
    }

    const existingRes = await NoticesRepository.getNoticeById(noticeId);
    if (!existingRes.success || !existingRes.data) {
      return { success: false, error: "Notice not found.", code: "NOT_FOUND" };
    }
    const notice = existingRes.data;

    if (notice.status !== "DRAFT") {
      return {
        success: false,
        error: `Cannot publish notice: current status is ${notice.status}. Only DRAFT notices can be published.`,
        code: "INVALID_STATUS_FOR_PUBLICATION",
      };
    }

    if (notice.expiresAt && notice.expiresAt.getTime() <= Date.now()) {
      return {
        success: false,
        error: "Cannot publish notice: expiry date is in the past.",
        code: "INVALID_EXPIRY_DATE",
      };
    }

    // Validate audience scope before publication
    const scopeCheck = this.validateAudienceScope(
      notice.targetAudience as NoticeAudience,
      notice.departmentId,
      notice.programmeId
    );
    if (!scopeCheck.success) {
      return { success: false, error: scopeCheck.error, code: scopeCheck.code };
    }

    // Resolve publisher attribution
    const publisherAttribution = await this.resolveAttributionSnapshots(actor);

    // Atomic publication transaction with DRAFT state guard to prevent double-publish races
    try {
      await prisma.$transaction(async (tx) => {
        // Allocate sequence atomically
        const seqRes = await NoticesRepository.allocateNoticeSequence(notice.academicYearCode, tx);
        if (!seqRes.success || seqRes.data === undefined) {
          throw new Error(seqRes.error || "Failed to allocate publication sequence");
        }
        const seq = seqRes.data;
        const noticeNumber = `RPIHM/NOTICES/${notice.academicYearCode}/${String(seq).padStart(4, "0")}`;

        const updateResult = await tx.institutionalNotice.updateMany({
          where: { id: noticeId, status: "DRAFT" },
          data: {
            status: "PUBLISHED",
            noticeNumber,
            publishedAt: new Date(),
            publishedById: actor.id,
            publisherNameSnapshot: publisherAttribution.nameSnapshot,
            publisherTitleSnapshot: publisherAttribution.titleSnapshot,
            isLatest: true,
            version: 1,
          },
        });

        if (updateResult.count === 0) {
          throw new Error("CONFLICT_ALREADY_PUBLISHED");
        }
      });

      return NoticesRepository.getPublishedNoticeById(noticeId);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to publish notice transactionally";
      if (message === "CONFLICT_ALREADY_PUBLISHED") {
        return {
          success: false,
          error: "Notice was already published or its status changed concurrently.",
          code: "INVALID_STATUS_FOR_PUBLICATION",
        };
      }
      return { success: false, error: message };
    }
  }

  // ==========================================================================
  // REVISION (CORRIGENDUM & SUCCESSIVE VERSIONS)
  // ==========================================================================

  /**
   * Creates an official revision of an existing published circular.
   * Enforces linear chain integrity and partial unique expression index collision prevention.
   */
  static async createRevision(
    actor: AuthenticatedUser,
    predecessorNoticeId: string,
    input: CreateRevisionInput
  ): Promise<Result<NoticeDTO>> {
    if (actor.role !== "SYSTEM_ADMIN" && actor.role !== "ACADEMIC_ADMIN") {
      return { success: false, error: "Access denied. Only administrators can revise circulars.", code: "FORBIDDEN" };
    }

    if (!input.revisionReason || input.revisionReason.trim().length < 5) {
      return {
        success: false,
        error: "Revision reason (corrigendum justification) must be at least 5 characters.",
        code: "INVALID_REVISION_REASON",
      };
    }

    const predecessorRes = await NoticesRepository.getNoticeById(predecessorNoticeId);
    if (!predecessorRes.success || !predecessorRes.data) {
      return { success: false, error: "Predecessor notice not found.", code: "NOT_FOUND" };
    }
    const predecessor = predecessorRes.data;

    if (predecessor.status === "SUPERSEDED") {
      return {
        success: false,
        error: "Cannot create revision: notice has already been superseded by a newer version.",
        code: "CONFLICT_PREDECESSOR_SUPERSEDED",
      };
    }
    if (predecessor.status === "ARCHIVED") {
      return {
        success: false,
        error: "Cannot create revision: notice is archived.",
        code: "CONFLICT_PREDECESSOR_ARCHIVED",
      };
    }
    if (predecessor.status !== "PUBLISHED" || !predecessor.isLatest) {
      return {
        success: false,
        error: "Cannot create revision: predecessor is not the active published version.",
        code: "CONFLICT_NOT_LATEST_VERSION",
      };
    }

    const audience = input.targetAudience ?? (predecessor.targetAudience as NoticeAudience);
    const deptId = input.departmentId !== undefined ? input.departmentId : predecessor.departmentId;
    const progId = input.programmeId !== undefined ? input.programmeId : predecessor.programmeId;

    const scopeCheck = this.validateAudienceScope(audience, deptId, progId);
    if (!scopeCheck.success) {
      return { success: false, error: scopeCheck.error, code: scopeCheck.code };
    }

    const rootNoticeId = predecessor.rootNoticeId || predecessor.id;
    const nextVersion = predecessor.version + 1;
    const authorAttribution = await this.resolveAttributionSnapshots(actor);

    try {
      const newRevision = await prisma.$transaction(async (tx) => {
        // Conditional update of predecessor to prevent concurrent revision race
        const updateResult = await tx.institutionalNotice.updateMany({
          where: {
            id: predecessor.id,
            isLatest: true,
            status: "PUBLISHED",
          },
          data: {
            isLatest: false,
            status: "SUPERSEDED",
          },
        });

        if (updateResult.count === 0) {
          throw new Error("PREDECESSOR_CONCURRENTLY_MODIFIED");
        }

        // Notice number retains base circular number with explicit revision suffix for uniqueness
        const revisionNoticeNumber = predecessor.noticeNumber
          ? `${predecessor.noticeNumber}-R${nextVersion}`
          : null;

        // Insert new revision version
        const created = await tx.institutionalNotice.create({
          data: {
            noticeNumber: revisionNoticeNumber,
            academicYearCode: predecessor.academicYearCode,
            title: input.title.trim(),
            content: input.content.trim(),
            category: input.category ?? (predecessor.category as NoticeCategory),
            priority: input.priority ?? (predecessor.priority as NoticePriority),
            targetAudience: audience,
            departmentId: deptId,
            programmeId: progId,
            version: nextVersion,
            isLatest: true,
            rootNoticeId,
            predecessorId: predecessor.id,
            revisionReason: input.revisionReason.trim(),
            status: "PUBLISHED",
            authorUserId: actor.id,
            authorStaffId: authorAttribution.staffId,
            authorNameSnapshot: authorAttribution.nameSnapshot,
            authorTitleSnapshot: authorAttribution.titleSnapshot,
            publishedAt: new Date(),
            publishedById: actor.id,
            publisherNameSnapshot: authorAttribution.nameSnapshot,
            publisherTitleSnapshot: authorAttribution.titleSnapshot,
            expiresAt: input.expiresAt !== undefined ? input.expiresAt : predecessor.expiresAt,
            requiresAcknowledgement:
              input.requiresAcknowledgement !== undefined
                ? input.requiresAcknowledgement
                : predecessor.requiresAcknowledgement,
          },
          include: {
            department: true,
            programme: true,
          },
        });

        return created;
      });

      return NoticesRepository.getPublishedNoticeById(newRevision.id);
    } catch (err: unknown) {
      const errorObj = err as { code?: string; message?: string };
      if (errorObj.message === "PREDECESSOR_CONCURRENTLY_MODIFIED") {
        return {
          success: false,
          error: "Revision conflict: the circular was concurrently revised or archived by another administrator.",
          code: "CONFLICT_CONCURRENT_REVISION",
        };
      }
      if (errorObj.code === "P2002" || errorObj.message?.includes("UNIQUE constraint failed")) {
        return {
          success: false,
          error: "Uniqueness collision: only one latest version can exist in a circular revision chain.",
          code: "CONFLICT_LATEST_VERSION_COLLISION",
        };
      }
      const message = err instanceof Error ? err.message : "Failed to create revision";
      return {
        success: false,
        error: message,
      };
    }
  }

  // ==========================================================================
  // ARCHIVAL
  // ==========================================================================

  /**
   * Archives a published notice for compliance/audit preservation.
   */
  static async archiveNotice(
    actor: AuthenticatedUser,
    noticeId: string,
    input: ArchiveNoticeInput
  ): Promise<Result<NoticeDTO>> {
    if (actor.role !== "SYSTEM_ADMIN" && actor.role !== "ACADEMIC_ADMIN") {
      return { success: false, error: "Access denied. Only administrators can archive circulars.", code: "FORBIDDEN" };
    }

    if (!input.reason || input.reason.trim().length < 5) {
      return {
        success: false,
        error: "Archival reason must be at least 5 characters.",
        code: "INVALID_ARCHIVAL_REASON",
      };
    }

    const updated = await prisma.institutionalNotice.updateMany({
      where: {
        id: noticeId,
        status: "PUBLISHED",
        isLatest: true,
      },
      data: {
        status: "ARCHIVED",
        archivedAt: new Date(),
        archivedById: actor.id,
        archivalReason: input.reason.trim(),
      },
    });

    if (updated.count === 0) {
      return {
        success: false,
        error: "Notice cannot be archived: it is not an active published circular (it may be already archived, superseded, or in draft).",
        code: "CONFLICT_NOTICE_STATE_MODIFIED",
      };
    }

    return NoticesRepository.getNoticeById(noticeId);
  }

  // ==========================================================================
  // READ RECEIPTS & ACKNOWLEDGEMENTS
  // ==========================================================================

  /**
   * Records a read receipt when a user explicitly opens the notice detail view.
   * Pure idempotent operation preserving original read timestamp.
   */
  static async recordReadReceipt(actor: AuthenticatedUser, noticeId: string): Promise<Result<{ alreadyExisted: boolean }>> {
    const noticeRes = await NoticesRepository.getNoticeById(noticeId);
    if (!noticeRes.success || !noticeRes.data) {
      return { success: false, error: "Notice not found.", code: "NOT_FOUND" };
    }
    const notice = noticeRes.data;

    if (notice.status !== "PUBLISHED" || !notice.isLatest) {
      return {
        success: false,
        error: "Cannot record read receipt: notice is not an active published circular.",
        code: "NOTICE_NOT_PUBLISHED",
      };
    }

    if (notice.expiresAt && notice.expiresAt.getTime() <= Date.now()) {
      return {
        success: false,
        error: "Cannot record read receipt: circular has expired.",
        code: "NOTICE_EXPIRED",
      };
    }

    // Check recipient eligibility
    const affiliation = await this.resolveUserAffiliation(actor.id);
    const eligible = this.checkRecipientEligibility(affiliation, notice);
    if (!eligible) {
      return {
        success: false,
        error: "Access denied. You are not an authorized recipient of this notice.",
        code: "FORBIDDEN_RECIPIENT",
      };
    }

    const receiptRes = await NoticesRepository.createReadReceiptIdempotent(noticeId, actor.id, notice.version);
    if (!receiptRes.success) {
      return { success: false, error: receiptRes.error, code: receiptRes.code };
    }

    return {
      success: true,
      data: { alreadyExisted: receiptRes.data!.alreadyExisted },
    };
  }

  /**
   * Records an explicit user acknowledgement for a circular.
   * Validates eligibility, racing state changes, and preserves original acknowledgement timestamp.
   */
  static async acknowledgeNotice(
    actor: AuthenticatedUser,
    noticeId: string
  ): Promise<Result<{ alreadyExisted: boolean; acknowledgedAt: Date }>> {
    const noticeRes = await NoticesRepository.getNoticeById(noticeId);
    if (!noticeRes.success || !noticeRes.data) {
      return { success: false, error: "Notice not found.", code: "NOT_FOUND" };
    }
    const notice = noticeRes.data;

    // 1. Must be published and latest
    if (notice.status !== "PUBLISHED" || !notice.isLatest) {
      return {
        success: false,
        error: "Cannot acknowledge: notice is no longer the active circular version (it may have been superseded or archived).",
        code: "NOTICE_NOT_ACTIVE_FOR_ACKNOWLEDGEMENT",
      };
    }

    // 2. Administrators are governance issuers, not circular acknowledgement recipients
    if (actor.role === "SYSTEM_ADMIN" || actor.role === "ACADEMIC_ADMIN") {
      return {
        success: false,
        error: "Administrative accounts are governance issuers and are excluded from recipient circular acknowledgement obligations.",
        code: "ADMINISTRATOR_EXCLUDED_FROM_ACKNOWLEDGEMENT",
      };
    }

    // 3. Check recipient eligibility (security & privacy boundary)
    const affiliation = await this.resolveUserAffiliation(actor.id);
    const eligible = this.checkAcknowledgementEligibility(affiliation, notice);
    if (!eligible) {
      return {
        success: false,
        error: "Access denied. You do not hold recipient eligibility for this circular.",
        code: "FORBIDDEN_RECIPIENT",
      };
    }

    // 3. Expiry check
    if (notice.expiresAt && notice.expiresAt.getTime() <= Date.now()) {
      return {
        success: false,
        error: "Cannot acknowledge: circular has expired.",
        code: "NOTICE_EXPIRED",
      };
    }

    // 4. Requires acknowledgement check
    if (!notice.requiresAcknowledgement) {
      return {
        success: false,
        error: "This notice does not require explicit acknowledgement.",
        code: "ACKNOWLEDGEMENT_NOT_REQUIRED",
      };
    }

    // Idempotent standalone create
    const ackRes = await NoticesRepository.createAcknowledgementIdempotent(noticeId, actor.id, notice.version);
    if (!ackRes.success || !ackRes.data) {
      return { success: false, error: ackRes.error, code: ackRes.code };
    }

    return {
      success: true,
      data: {
        alreadyExisted: ackRes.data.alreadyExisted,
        acknowledgedAt: ackRes.data.record.acknowledgedAt,
      },
    };
  }

  // ==========================================================================
  // RECIPIENT FEED & REPORTING
  // ==========================================================================

  /**
   * Retrieves active notices tailored to the authenticated user's institutional eligibility.
   */
  static async getActiveNoticesForUser(actor: AuthenticatedUser): Promise<Result<NoticeDTO[]>> {
    const affiliation = await this.resolveUserAffiliation(actor.id);
    return NoticesRepository.listActiveNoticesForRecipient({
      userId: actor.id,
      role: actor.role,
      departmentId: affiliation.departmentId,
      programmeId: affiliation.programmeId,
    });
  }

  /**
   * Retrieves notice details along with read & ack status for the viewer.
   * Strictly enforces publication status, expiry rules, revision state, and recipient eligibility for non-admin viewers.
   */
  static async getNoticeDetailsForUser(actor: AuthenticatedUser, noticeId: string): Promise<Result<NoticeDTO>> {
    const noticeRes = await NoticesRepository.getNoticeById(noticeId, actor.id);
    if (!noticeRes.success || !noticeRes.data) {
      return noticeRes;
    }
    const notice = noticeRes.data;

    // Non-administrative recipients (STUDENT_VIEWER, FACULTY_MEMBER) must only access active, published circulars
    if (actor.role === "STUDENT_VIEWER" || actor.role === "FACULTY_MEMBER") {
      if (!notice.isLatest || notice.status === "SUPERSEDED") {
        return {
          success: false,
          error: "This version of the circular has been superseded by a newer revision.",
          code: "CIRCULAR_SUPERSEDED",
        };
      }
      if (notice.status !== "PUBLISHED") {
        return {
          success: false,
          error: "Circular not found or not published.",
          code: "NOT_FOUND",
        };
      }
      if (notice.expiresAt && notice.expiresAt.getTime() <= Date.now()) {
        return {
          success: false,
          error: "This circular has expired.",
          code: "CIRCULAR_EXPIRED",
        };
      }
    }

    // Check eligibility
    const affiliation = await this.resolveUserAffiliation(actor.id);
    const eligible = this.checkRecipientEligibility(affiliation, notice);
    if (!eligible) {
      return {
        success: false,
        error: "Access denied. You do not hold recipient eligibility for this circular.",
        code: "FORBIDDEN_RECIPIENT",
      };
    }

    return { success: true, data: notice };
  }

  /**
   * Validates whether an ACADEMIC_ADMIN (HOD) is authorized to view acknowledgement
   * reports for a given notice based on confirmed institutional responsibilities:
   * 1. Administrative & Student Affairs (ADM)
   * 2. Technology & Computing (TC)
   * 3. All B.Sc. programmes under her HOD oversight (e.g. BSCDS-AI, BSCIT, BSCCS under TC)
   * Strictly rejects access to unrelated departments (e.g. CUL) and unrelated hospitality programmes.
   */
  static async validateHodReportingScope(
    actor: AuthenticatedUser,
    notice: NoticeDTO
  ): Promise<Result<{ authorized: boolean }>> {
    // Campus-wide, student-wide, and faculty-wide circulars are general institutional broadcasts
    if (
      notice.targetAudience === "CAMPUS_WIDE" ||
      notice.targetAudience === "STUDENTS_ONLY" ||
      notice.targetAudience === "FACULTY_ONLY"
    ) {
      return { success: true, data: { authorized: true } };
    }

    // Resolve actor's linked staff and institutional HOD profile
    const user = await prisma.userAccount.findUnique({
      where: { id: actor.id },
      include: {
        staff: {
          include: {
            department: true,
          },
        },
      },
    });

    if (!user || !user.staff) {
      return {
        success: false,
        error: "Access denied. Academic Administrator does not have a verified Staff relationship.",
        code: "FORBIDDEN_UNLINKED_HOD",
      };
    }

    const staff = user.staff;

    // Resolve authorized department IDs dynamically without hardcoding UUIDs
    const [techDept, admDept] = await Promise.all([
      prisma.department.findFirst({
        where: {
          OR: [{ code: "TC" }, { name: { contains: "Technology" } }],
        },
      }),
      prisma.department.findFirst({
        where: {
          OR: [{ code: "ADM" }, { name: { contains: "Administrative" } }],
        },
      }),
    ]);

    const authorizedDeptIds = new Set<string>();
    if (staff.departmentId) {
      authorizedDeptIds.add(staff.departmentId);
    }
    if (admDept) {
      authorizedDeptIds.add(admDept.id);
    }

    // Check if this staff member is Khushali Sharma or an HOD with Technology oversight
    const isKhushaliOrTechHod =
      staff.fullName.toLowerCase().includes("khushali") ||
      staff.employeeId === "RPIHM-FAC-999" ||
      (techDept ? techDept.hodStaffId === staff.id : false);

    if (isKhushaliOrTechHod && techDept) {
      authorizedDeptIds.add(techDept.id);
    }

    // 1. Department-scoped notice
    if (notice.targetAudience === "DEPARTMENT_SCOPED") {
      if (!notice.departmentId || !authorizedDeptIds.has(notice.departmentId)) {
        return {
          success: false,
          error: "Access denied. Academic Administrator does not hold HOD authority over this department.",
          code: "FORBIDDEN_DEPARTMENT_BOUNDARY",
        };
      }
      return { success: true, data: { authorized: true } };
    }

    // 2. Programme-scoped notice
    if (notice.targetAudience === "PROGRAMME_SCOPED") {
      if (!notice.programmeId) {
        return {
          success: false,
          error: "Programme-scoped notice lacks a programme ID.",
          code: "MISSING_PROGRAMME_ID",
        };
      }

      const programme = await prisma.programme.findUnique({
        where: { id: notice.programmeId },
        include: { department: true },
      });

      if (!programme) {
        return {
          success: false,
          error: "Target programme not found.",
          code: "NOT_FOUND",
        };
      }

      // Validate the programme's actual department and its relationship to the HOD's approved responsibility scope.
      // She has oversight across all B.Sc. programmes under her institutional responsibility (in Technology).
      // She must NOT receive access to unrelated hospitality programmes (e.g. BSC-HS, BA-CUL in Culinary).
      const isDeptAuthorized = authorizedDeptIds.has(programme.departmentId);
      const isBscProgramme =
        programme.code.toUpperCase().startsWith("BSC") ||
        programme.name.toLowerCase().startsWith("b.sc.");

      if (isDeptAuthorized && isBscProgramme) {
        return { success: true, data: { authorized: true } };
      }

      return {
        success: false,
        error: "Access denied. Academic Administrator does not hold HOD oversight over this programme or its department.",
        code: "FORBIDDEN_PROGRAMME_BOUNDARY",
      };
    }

    return { success: true, data: { authorized: true } };
  }

  /**
   * Retrieves recipient acknowledgement report for authorized administrators.
   */
  static async getNoticeAcknowledgementReport(
    actor: AuthenticatedUser,
    noticeId: string
  ): Promise<Result<AcknowledgementReportDTO>> {
    if (actor.role !== "SYSTEM_ADMIN" && actor.role !== "ACADEMIC_ADMIN") {
      return {
        success: false,
        error: "Access denied. Only administrators can view acknowledgement reports.",
        code: "FORBIDDEN",
      };
    }

    const noticeRes = await NoticesRepository.getNoticeById(noticeId);
    if (!noticeRes.success || !noticeRes.data) {
      return { success: false, error: "Notice not found.", code: "NOT_FOUND" };
    }
    const notice = noticeRes.data;

    // SYSTEM_ADMIN retains global reporting access across all notices.
    if (actor.role === "SYSTEM_ADMIN") {
      return NoticesRepository.getEligibleAcknowledgementReport(noticeId);
    }

    // ACADEMIC_ADMIN (HOD) reporting scope evaluation
    if (actor.role === "ACADEMIC_ADMIN") {
      const scopeCheck = await this.validateHodReportingScope(actor, notice);
      if (!scopeCheck.success) {
        return {
          success: false,
          error: scopeCheck.error,
          code: scopeCheck.code,
        };
      }
    }

    return NoticesRepository.getEligibleAcknowledgementReport(noticeId);
  }

  // ==========================================================================
  // ADMINISTRATIVE WORKSPACE OPERATIONS
  // ==========================================================================

  /**
   * Retrieves summary metrics across notices for the administrative workspace.
   */
  static async getNoticeMetrics(actor: AuthenticatedUser): Promise<Result<NoticeMetricsDTO>> {
    if (actor.role !== "SYSTEM_ADMIN" && actor.role !== "ACADEMIC_ADMIN") {
      return {
        success: false,
        error: "Access denied. Only administrators can view notice metrics.",
        code: "FORBIDDEN",
      };
    }
    return NoticesRepository.getNoticeMetrics();
  }

  /**
   * Lists notices for the administrative workspace with status and search filters.
   */
  static async listAdministrativeNotices(
    actor: AuthenticatedUser,
    filter?: AdministrativeNoticeFilter
  ): Promise<Result<NoticeDTO[]>> {
    if (actor.role !== "SYSTEM_ADMIN" && actor.role !== "ACADEMIC_ADMIN") {
      return {
        success: false,
        error: "Access denied. Only administrators can list administrative notices.",
        code: "FORBIDDEN",
      };
    }
    return NoticesRepository.listAdministrativeNotices(filter);
  }

  /**
   * Retrieves any notice by ID for an administrator.
   */
  static async getNoticeByIdForAdmin(actor: AuthenticatedUser, noticeId: string): Promise<Result<NoticeDTO>> {
    if (actor.role !== "SYSTEM_ADMIN" && actor.role !== "ACADEMIC_ADMIN") {
      return {
        success: false,
        error: "Access denied. Only administrators can view this notice.",
        code: "FORBIDDEN",
      };
    }
    return NoticesRepository.getNoticeById(noticeId, actor.id);
  }

  /**
   * Retrieves the revision history for a notice chain for an administrator.
   */
  static async getRevisionHistory(actor: AuthenticatedUser, noticeId: string): Promise<Result<NoticeDTO[]>> {
    if (actor.role !== "SYSTEM_ADMIN" && actor.role !== "ACADEMIC_ADMIN") {
      return {
        success: false,
        error: "Access denied. Only administrators can view revision history.",
        code: "FORBIDDEN",
      };
    }
    return NoticesRepository.getRevisionHistory(noticeId);
  }

  /**
   * Lists archived notices for an administrator.
   */
  static async listArchivedNotices(
    actor: AuthenticatedUser,
    filter?: { departmentId?: string; academicYearCode?: string }
  ): Promise<Result<NoticeDTO[]>> {
    if (actor.role !== "SYSTEM_ADMIN" && actor.role !== "ACADEMIC_ADMIN") {
      return {
        success: false,
        error: "Access denied. Only administrators can list archived notices.",
        code: "FORBIDDEN",
      };
    }
    return NoticesRepository.listArchivedNotices(filter);
  }
}
