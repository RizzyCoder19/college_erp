import crypto from "crypto";
import prisma from "@/lib/db";
import {
  getDocumentStorageProvider,
  getStorageStatus,
  generateSafeStorageKey,
  generateSafeStaffPhotoStorageKey,
} from "@/lib/storage";
import { validateProfilePhotoFile } from "@/lib/storage/validation";
import { Result } from "./types";

function classifyStorageError(err: unknown): { code: string; userMessage: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const cause = (err as { cause?: { code?: string } } | null)?.cause?.code || "";
  const combined = `${raw} ${cause}`.toLowerCase();

  if (
    combined.includes("enotfound") ||
    combined.includes("econnrefused") ||
    combined.includes("etimedout") ||
    combined.includes("fetch failed")
  ) {
    return {
      code: "STORAGE_UNREACHABLE",
      userMessage:
        "Private photograph storage is currently unreachable (network or host configuration issue). Please contact your system administrator.",
    };
  }
  if (combined.includes("status:401") || combined.includes("status:403") || combined.includes("unauthorized") || combined.includes("invalid jwt")) {
    return {
      code: "STORAGE_AUTH_ERROR",
      userMessage:
        "Private photograph storage rejected the server credentials. Please ask your system administrator to check storage configuration.",
    };
  }
  if (combined.includes("bucket not found") || combined.includes("status:404")) {
    return {
      code: "STORAGE_BUCKET_NOT_FOUND",
      userMessage:
        "The configured private photograph storage bucket was not found. Please ask your system administrator to verify the bucket setup.",
    };
  }
  return {
    code: "STORAGE_UPLOAD_FAILED",
    userMessage: "Unable to save photograph to private storage at this time.",
  };
}

export type ProfilePhotoStatus =
  | "NONE"
  | "PENDING_VERIFICATION"
  | "VERIFIED"
  | "REJECTED"
  | "SUPERSEDED"
  | "UNAVAILABLE";

export interface ProfilePhotoStateDTO {
  status: ProfilePhotoStatus;
  verifiedPhotoId: string | null;
  latestPhotoId: string | null;
  verifiedPhotoUrl: string | null;
  mimeType: string | null;
  fileSize: number | null;
  version: number | null;
  verifiedAt: Date | null;
  rejectionReason: string | null;
}

export interface UploadProfilePhotoInput {
  entityId: string; // studentId or staffId
  buffer: Buffer;
  originalFileName: string;
  reportedMimeType?: string;
  uploadedByUserId: string;
}

export interface VerifyProfilePhotoInput {
  photoId: string;
  reviewerUserId: string;
  decision: "VERIFIED" | "REJECTED";
  reason?: string;
}

export class ProfilePhotoRepository {
  /**
   * Uploads a student profile photograph as a PENDING_VERIFICATION StudentDocument (category PHOTOGRAPH).
   * Never marks the photograph as verified and never overwrites Student.photoDocumentId until approved.
   */
  static async uploadStudentProfilePhoto(
    input: UploadProfilePhotoInput
  ): Promise<Result<{ id: string; status: string; version: number; mimeType: string; fileSize: number }>> {
    const { entityId: studentId, buffer, originalFileName, reportedMimeType, uploadedByUserId } = input;

    const student = await prisma.student.findUnique({ where: { id: studentId }, select: { id: true } });
    if (!student) {
      return { success: false, error: "Student record not found.", code: "NOT_FOUND" };
    }

    const validation = validateProfilePhotoFile(buffer, originalFileName, reportedMimeType);
    if (!validation.isValid || !validation.mimeType || !validation.extension || !validation.checksum || !validation.sanitizedOriginalName) {
      return {
        success: false,
        error: validation.error || "Invalid profile photograph.",
        code: validation.code || "VALIDATION_FAILED",
      };
    }

    const storageStatus = getStorageStatus();
    if (!storageStatus.available) {
      return {
        success: false,
        error: storageStatus.message || "Photograph storage is currently unavailable.",
        code: "STORAGE_UNAVAILABLE",
      };
    }

    const latestExisting = await prisma.studentDocument.findFirst({
      where: { studentId, category: "PHOTOGRAPH", isArchived: false },
      orderBy: { version: "desc" },
    });

    const nextVersion = latestExisting ? latestExisting.version + 1 : 1;
    const storageKey = generateSafeStorageKey(studentId, "PHOTOGRAPH", validation.extension);

    const requestId = crypto.randomUUID().slice(0, 8);
    let storage;
    try {
      storage = getDocumentStorageProvider();
      await storage.storeDocument(storageKey, buffer, validation.mimeType);
    } catch (err) {
      const classified = classifyStorageError(err);
      console.error(
        "[PHOTO_STORAGE_UPLOAD_ERROR]",
        JSON.stringify({
          requestId,
          stage: "STORAGE_UPLOAD",
          entityType: "STUDENT",
          provider: storageStatus.providerType,
          code: classified.code,
          reason: err instanceof Error ? err.message : "Unknown error",
        })
      );
      return {
        success: false,
        error: `${classified.userMessage} (Ref: ${requestId})`,
        code: classified.code,
      };
    }

    try {
      const created = await prisma.studentDocument.create({
        data: {
          studentId,
          category: "PHOTOGRAPH",
          originalFileName: validation.sanitizedOriginalName,
          mimeType: validation.mimeType,
          fileSize: buffer.length,
          storageProvider: storageStatus.providerType,
          storageKey,
          checksum: validation.checksum,
          status: "PENDING_VERIFICATION",
          version: nextVersion,
          isArchived: false,
          uploadedByUserId,
          replacedDocumentId: latestExisting?.id ?? null,
        },
      });

      return {
        success: true,
        data: {
          id: created.id,
          status: created.status,
          version: created.version,
          mimeType: created.mimeType,
          fileSize: created.fileSize,
        },
      };
    } catch (err) {
      // Compensating delete so orphan files do not linger in private storage
      try {
        await storage.deleteDocument(storageKey);
      } catch { /* ignore cleanup error */ }
      console.error("[PHOTO_DB_ERROR]", err instanceof Error ? err.message : "Unknown error");
      return {
        success: false,
        error: "Failed to record uploaded photograph metadata.",
        code: "DATABASE_ERROR",
      };
    }
  }

  /**
   * Verifies or rejects a student PHOTOGRAPH document inside a transaction.
   * Only VERIFIED photographs are linked to Student.photoDocumentId.
   * Previous verified photographs are preserved in history and marked SUPERSEDED.
   */
  static async verifyStudentProfilePhoto(
    input: VerifyProfilePhotoInput
  ): Promise<Result<{ id: string; status: string; linkedToProfile: boolean }>> {
    const { photoId, reviewerUserId, decision, reason } = input;

    if (decision === "REJECTED" && (!reason || reason.trim().length < 3)) {
      return {
        success: false,
        error: "A clear rejection reason (at least 3 characters) is required when rejecting a photograph.",
        code: "REASON_REQUIRED",
      };
    }

    const doc = await prisma.studentDocument.findUnique({
      where: { id: photoId },
      include: { student: { select: { id: true, photoDocumentId: true } } },
    });

    if (!doc || doc.category !== "PHOTOGRAPH") {
      return { success: false, error: "Student photograph record not found.", code: "NOT_FOUND" };
    }

    if (doc.status === "SUPERSEDED" || doc.isArchived) {
      return {
        success: false,
        error: "Archived or superseded photographs cannot be re-verified.",
        code: "INVALID_STATE",
      };
    }

    try {
      const result = await prisma.$transaction(async (tx) => {
        const prevVerifiedId = doc.student.photoDocumentId;

        await tx.studentDocumentVerification.create({
          data: {
            documentId: doc.id,
            reviewerUserId,
            previousStatus: doc.status,
            newStatus: decision,
            reason: reason?.trim() || null,
          },
        });

        const updated = await tx.studentDocument.update({
          where: { id: doc.id },
          data: { status: decision },
        });

        let linkedToProfile = false;
        if (decision === "VERIFIED") {
          // Supersede previously verified photo (preserving full history)
          if (prevVerifiedId && prevVerifiedId !== doc.id) {
            await tx.studentDocument.update({
              where: { id: prevVerifiedId },
              data: { status: "SUPERSEDED", isArchived: true },
            });
          }
          await tx.student.update({
            where: { id: doc.studentId },
            data: { photoDocumentId: doc.id },
          });
          linkedToProfile = true;
        } else if (prevVerifiedId === doc.id) {
          await tx.student.update({
            where: { id: doc.studentId },
            data: { photoDocumentId: null },
          });
        }

        return { id: updated.id, status: updated.status, linkedToProfile };
      });

      return { success: true, data: result };
    } catch (err) {
      console.error("[PHOTO_VERIFY_ERROR]", err instanceof Error ? err.message : "Unknown error");
      return { success: false, error: "Failed to record photograph verification decision.", code: "DATABASE_ERROR" };
    }
  }

  /**
   * Returns the student's profile photograph state.
   * Exposes verifiedPhotoUrl ONLY when Student.photoDocumentId points to a VERIFIED PHOTOGRAPH.
   */
  static async getStudentProfilePhotoState(studentId: string): Promise<Result<ProfilePhotoStateDTO>> {
    const student = await prisma.student.findUnique({
      where: { id: studentId },
      select: {
        id: true,
        photoDocumentId: true,
        photoDocument: {
          select: { id: true, status: true, mimeType: true, fileSize: true, version: true, updatedAt: true },
        },
        documents: {
          where: { category: "PHOTOGRAPH" },
          orderBy: { version: "desc" },
          take: 1,
          select: {
            id: true,
            status: true,
            mimeType: true,
            fileSize: true,
            version: true,
            verifications: {
              orderBy: { createdAt: "desc" },
              take: 1,
              select: { reason: true, createdAt: true },
            },
          },
        },
      },
    });

    if (!student) {
      return { success: false, error: "Student record not found.", code: "NOT_FOUND" };
    }

    const verifiedDoc =
      student.photoDocument && student.photoDocument.status === "VERIFIED"
        ? student.photoDocument
        : null;
    const latestDoc = student.documents[0] ?? null;

    if (verifiedDoc) {
      return {
        success: true,
        data: {
          status: "VERIFIED",
          verifiedPhotoId: verifiedDoc.id,
          latestPhotoId: latestDoc?.id ?? verifiedDoc.id,
          verifiedPhotoUrl: `/api/students/${student.id}/photo`,
          mimeType: verifiedDoc.mimeType,
          fileSize: verifiedDoc.fileSize,
          version: verifiedDoc.version,
          verifiedAt: verifiedDoc.updatedAt,
          rejectionReason: null,
        },
      };
    }

    if (!latestDoc) {
      return {
        success: true,
        data: {
          status: "NONE",
          verifiedPhotoId: null,
          latestPhotoId: null,
          verifiedPhotoUrl: null,
          mimeType: null,
          fileSize: null,
          version: null,
          verifiedAt: null,
          rejectionReason: null,
        },
      };
    }

    const status = (["PENDING_VERIFICATION", "REJECTED", "SUPERSEDED"].includes(latestDoc.status)
      ? latestDoc.status
      : "NONE") as ProfilePhotoStatus;

    return {
      success: true,
      data: {
        status,
        verifiedPhotoId: null,
        latestPhotoId: latestDoc.id,
        verifiedPhotoUrl: null,
        mimeType: latestDoc.mimeType,
        fileSize: latestDoc.fileSize,
        version: latestDoc.version,
        verifiedAt: null,
        rejectionReason: status === "REJECTED" ? latestDoc.verifications[0]?.reason ?? null : null,
      },
    };
  }

  /**
   * Uploads a staff/faculty profile photograph as PENDING_VERIFICATION.
   * Preserves full version chain and never marks it verified automatically.
   */
  static async uploadStaffProfilePhoto(
    input: UploadProfilePhotoInput
  ): Promise<Result<{ id: string; status: string; version: number; mimeType: string; fileSize: number }>> {
    const { entityId: staffId, buffer, originalFileName, reportedMimeType, uploadedByUserId } = input;

    const staff = await prisma.staff.findUnique({ where: { id: staffId }, select: { id: true } });
    if (!staff) {
      return { success: false, error: "Staff record not found.", code: "NOT_FOUND" };
    }

    const validation = validateProfilePhotoFile(buffer, originalFileName, reportedMimeType);
    if (!validation.isValid || !validation.mimeType || !validation.extension || !validation.checksum || !validation.sanitizedOriginalName) {
      return {
        success: false,
        error: validation.error || "Invalid profile photograph.",
        code: validation.code || "VALIDATION_FAILED",
      };
    }

    const storageStatus = getStorageStatus();
    if (!storageStatus.available) {
      return {
        success: false,
        error: storageStatus.message || "Photograph storage is currently unavailable.",
        code: "STORAGE_UNAVAILABLE",
      };
    }

    const latestExisting = await prisma.staffProfilePhoto.findFirst({
      where: { staffId, isArchived: false },
      orderBy: { version: "desc" },
    });

    const nextVersion = latestExisting ? latestExisting.version + 1 : 1;
    const storageKey = generateSafeStaffPhotoStorageKey(staffId, validation.extension);

    const requestId = crypto.randomUUID().slice(0, 8);
    let storage;
    try {
      storage = getDocumentStorageProvider();
      await storage.storeDocument(storageKey, buffer, validation.mimeType);
    } catch (err) {
      const classified = classifyStorageError(err);
      console.error(
        "[STAFF_PHOTO_STORAGE_UPLOAD_ERROR]",
        JSON.stringify({
          requestId,
          stage: "STORAGE_UPLOAD",
          entityType: "STAFF",
          provider: storageStatus.providerType,
          code: classified.code,
          reason: err instanceof Error ? err.message : "Unknown error",
        })
      );
      return {
        success: false,
        error: `${classified.userMessage} (Ref: ${requestId})`,
        code: classified.code,
      };
    }

    try {
      const created = await prisma.staffProfilePhoto.create({
        data: {
          staffId,
          originalFileName: validation.sanitizedOriginalName,
          mimeType: validation.mimeType,
          fileSize: buffer.length,
          storageProvider: storageStatus.providerType,
          storageKey,
          checksum: validation.checksum,
          status: "PENDING_VERIFICATION",
          version: nextVersion,
          isArchived: false,
          uploadedByUserId,
          replacedPhotoId: latestExisting?.id ?? null,
        },
      });

      return {
        success: true,
        data: {
          id: created.id,
          status: created.status,
          version: created.version,
          mimeType: created.mimeType,
          fileSize: created.fileSize,
        },
      };
    } catch (err) {
      try {
        await storage.deleteDocument(storageKey);
      } catch { /* ignore cleanup error */ }
      console.error("[STAFF_PHOTO_DB_ERROR]", err instanceof Error ? err.message : "Unknown error");
      return {
        success: false,
        error: "Failed to record uploaded staff photograph metadata.",
        code: "DATABASE_ERROR",
      };
    }
  }

  /**
   * Verifies or rejects a staff profile photograph inside a transaction.
   * Only VERIFIED photographs are linked to Staff.photoDocumentId.
   */
  static async verifyStaffProfilePhoto(
    input: VerifyProfilePhotoInput
  ): Promise<Result<{ id: string; status: string; linkedToProfile: boolean }>> {
    const { photoId, reviewerUserId, decision, reason } = input;

    if (decision === "REJECTED" && (!reason || reason.trim().length < 3)) {
      return {
        success: false,
        error: "A clear rejection reason (at least 3 characters) is required when rejecting a photograph.",
        code: "REASON_REQUIRED",
      };
    }

    const photo = await prisma.staffProfilePhoto.findUnique({
      where: { id: photoId },
      include: { staff: { select: { id: true, photoDocumentId: true } } },
    });

    if (!photo) {
      return { success: false, error: "Staff photograph record not found.", code: "NOT_FOUND" };
    }

    if (photo.status === "SUPERSEDED" || photo.isArchived) {
      return {
        success: false,
        error: "Archived or superseded photographs cannot be re-verified.",
        code: "INVALID_STATE",
      };
    }

    try {
      const result = await prisma.$transaction(async (tx) => {
        const prevVerifiedId = photo.staff.photoDocumentId;

        const updated = await tx.staffProfilePhoto.update({
          where: { id: photo.id },
          data: {
            status: decision,
            verifiedByUserId: reviewerUserId,
            verifiedAt: new Date(),
            rejectionReason: decision === "REJECTED" ? reason!.trim() : null,
          },
        });

        let linkedToProfile = false;
        if (decision === "VERIFIED") {
          if (prevVerifiedId && prevVerifiedId !== photo.id) {
            await tx.staffProfilePhoto.update({
              where: { id: prevVerifiedId },
              data: { status: "SUPERSEDED", isArchived: true },
            });
          }
          await tx.staff.update({
            where: { id: photo.staffId },
            data: { photoDocumentId: photo.id },
          });
          linkedToProfile = true;
        } else if (prevVerifiedId === photo.id) {
          await tx.staff.update({
            where: { id: photo.staffId },
            data: { photoDocumentId: null },
          });
        }

        return { id: updated.id, status: updated.status, linkedToProfile };
      });

      return { success: true, data: result };
    } catch (err) {
      console.error("[STAFF_PHOTO_VERIFY_ERROR]", err instanceof Error ? err.message : "Unknown error");
      return { success: false, error: "Failed to record staff photograph verification decision.", code: "DATABASE_ERROR" };
    }
  }

  /**
   * Returns a staff member's profile photograph state.
   * Exposes verifiedPhotoUrl ONLY when Staff.photoDocumentId points to a VERIFIED StaffProfilePhoto.
   */
  static async getStaffProfilePhotoState(staffId: string): Promise<Result<ProfilePhotoStateDTO>> {
    const staff = await prisma.staff.findUnique({
      where: { id: staffId },
      select: {
        id: true,
        photoDocumentId: true,
        photoDocument: {
          select: { id: true, status: true, mimeType: true, fileSize: true, version: true, verifiedAt: true },
        },
        profilePhotos: {
          orderBy: { version: "desc" },
          take: 1,
          select: {
            id: true,
            status: true,
            mimeType: true,
            fileSize: true,
            version: true,
            verifiedAt: true,
            rejectionReason: true,
          },
        },
      },
    });

    if (!staff) {
      return { success: false, error: "Staff record not found.", code: "NOT_FOUND" };
    }

    const verifiedDoc =
      staff.photoDocument && staff.photoDocument.status === "VERIFIED"
        ? staff.photoDocument
        : null;
    const latestDoc = staff.profilePhotos[0] ?? null;

    if (verifiedDoc) {
      return {
        success: true,
        data: {
          status: "VERIFIED",
          verifiedPhotoId: verifiedDoc.id,
          latestPhotoId: latestDoc?.id ?? verifiedDoc.id,
          verifiedPhotoUrl: `/api/faculty/${staff.id}/photo`,
          mimeType: verifiedDoc.mimeType,
          fileSize: verifiedDoc.fileSize,
          version: verifiedDoc.version,
          verifiedAt: verifiedDoc.verifiedAt,
          rejectionReason: null,
        },
      };
    }

    if (!latestDoc) {
      return {
        success: true,
        data: {
          status: "NONE",
          verifiedPhotoId: null,
          latestPhotoId: null,
          verifiedPhotoUrl: null,
          mimeType: null,
          fileSize: null,
          version: null,
          verifiedAt: null,
          rejectionReason: null,
        },
      };
    }

    const status = (["PENDING_VERIFICATION", "REJECTED", "SUPERSEDED"].includes(latestDoc.status)
      ? latestDoc.status
      : "NONE") as ProfilePhotoStatus;

    return {
      success: true,
      data: {
        status,
        verifiedPhotoId: null,
        latestPhotoId: latestDoc.id,
        verifiedPhotoUrl: null,
        mimeType: latestDoc.mimeType,
        fileSize: latestDoc.fileSize,
        version: latestDoc.version,
        verifiedAt: latestDoc.verifiedAt,
        rejectionReason: status === "REJECTED" ? latestDoc.rejectionReason ?? null : null,
      },
    };
  }
}
