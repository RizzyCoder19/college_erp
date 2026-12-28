"use server";

import { getCurrentUser } from "@/lib/auth/guards";
import { hasPermission } from "@/lib/auth/roles";
import { requireScopedStudent, scopeDenied } from "@/lib/auth/programmeScope";
import prisma from "@/lib/db";
import {
  ProfilePhotoRepository,
  ProfilePhotoStateDTO,
} from "@/lib/dal/profilePhotoRepository";
import { Result } from "@/lib/dal/types";

/**
 * Upload a student profile photograph.
 * - SYSTEM_ADMIN / ACADEMIC_ADMIN (with UPLOAD_STUDENT_DOCUMENTS) may upload for any student.
 * - STUDENT_VIEWER may upload ONLY for their own linked studentId.
 * - Uploaded photographs always start as PENDING_VERIFICATION (never auto-approved).
 */
export async function uploadStudentProfilePhotoAction(
  studentId: string,
  formData: FormData
): Promise<Result<{ id: string; status: string; version: number; mimeType: string; fileSize: number }>> {
  const user = await getCurrentUser();
  if (!user) {
    return { success: false, error: "Authentication required.", code: "UNAUTHORIZED" };
  }

  if (!studentId || typeof studentId !== "string" || !studentId.trim()) {
    return { success: false, error: "A valid student identifier is required.", code: "INVALID_ARGUMENT" };
  }

  if (user.role === "STUDENT_VIEWER") {
    if (!user.studentId || user.studentId !== studentId) {
      return {
        success: false,
        error: "Access denied. You may only upload a photograph for your own student profile.",
        code: "FORBIDDEN",
      };
    }
  } else if (!hasPermission(user.role, "UPLOAD_STUDENT_DOCUMENTS")) {
    return {
      success: false,
      error: "Access denied. Insufficient permission to upload student photographs.",
      code: "FORBIDDEN",
    };
  } else if (user.role === "ACADEMIC_ADMIN") {
    const scopeCheck = await requireScopedStudent(user, studentId.trim());
    if (!scopeCheck.success) return scopeDenied();
  }

  const file = formData.get("file");
  if (!file || !(file instanceof File)) {
    return { success: false, error: "Please select a JPEG or PNG photograph to upload.", code: "VALIDATION_FAILED" };
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  return ProfilePhotoRepository.uploadStudentProfilePhoto({
    entityId: studentId.trim(),
    buffer,
    originalFileName: file.name,
    reportedMimeType: file.type,
    uploadedByUserId: user.id,
  });
}

/**
 * Verify or reject a student profile photograph.
 * Restricted strictly to roles with VERIFY_STUDENT_DOCUMENTS (SYSTEM_ADMIN / ACADEMIC_ADMIN).
 */
export async function verifyStudentProfilePhotoAction(
  photoId: string,
  decision: "VERIFIED" | "REJECTED",
  reason?: string
): Promise<Result<{ id: string; status: string; linkedToProfile: boolean }>> {
  const user = await getCurrentUser();
  if (!user) {
    return { success: false, error: "Authentication required.", code: "UNAUTHORIZED" };
  }

  if (!hasPermission(user.role, "VERIFY_STUDENT_DOCUMENTS")) {
    return {
      success: false,
      error: "Access denied. Only authorized administrators may verify or reject photographs.",
      code: "FORBIDDEN",
    };
  }

  if (!photoId || (decision !== "VERIFIED" && decision !== "REJECTED")) {
    return { success: false, error: "Invalid verification request.", code: "INVALID_ARGUMENT" };
  }

  if (user.role === "ACADEMIC_ADMIN") {
    const doc = await prisma.studentDocument.findUnique({
      where: { id: photoId.trim() },
      select: { studentId: true, category: true },
    });
    if (!doc || doc.category !== "PHOTOGRAPH") {
      return scopeDenied();
    }
    const scopeCheck = await requireScopedStudent(user, doc.studentId);
    if (!scopeCheck.success) return scopeDenied();
  }

  return ProfilePhotoRepository.verifyStudentProfilePhoto({
    photoId: photoId.trim(),
    reviewerUserId: user.id,
    decision,
    reason,
  });
}

/**
 * Retrieve a student's profile photograph state.
 * - STUDENT_VIEWER: own profile only.
 * - SYSTEM_ADMIN / ACADEMIC_ADMIN: permitted institutional access.
 * - Others: FORBIDDEN (never leaks whether another student has a photograph).
 */
export async function getStudentProfilePhotoStateAction(
  studentId: string
): Promise<Result<ProfilePhotoStateDTO>> {
  const user = await getCurrentUser();
  if (!user) {
    return { success: false, error: "Authentication required.", code: "UNAUTHORIZED" };
  }

  if (!studentId || typeof studentId !== "string" || !studentId.trim()) {
    return { success: false, error: "A valid student identifier is required.", code: "INVALID_ARGUMENT" };
  }

  if (user.role === "STUDENT_VIEWER") {
    if (!user.studentId || user.studentId !== studentId) {
      return { success: false, error: "Access denied.", code: "FORBIDDEN" };
    }
  } else if (!hasPermission(user.role, "VERIFY_STUDENT_DOCUMENTS")) {
    return { success: false, error: "Access denied.", code: "FORBIDDEN" };
  } else if (user.role === "ACADEMIC_ADMIN") {
    const scopeCheck = await requireScopedStudent(user, studentId.trim());
    if (!scopeCheck.success) return scopeDenied();
  }

  return ProfilePhotoRepository.getStudentProfilePhotoState(studentId.trim());
}

/**
 * Upload a faculty/staff profile photograph.
 * - SYSTEM_ADMIN / ACADEMIC_ADMIN (with WRITE_FACULTY) may upload for any staff profile.
 * - FACULTY_MEMBER may upload ONLY for their own linked staffId.
 * - Uploaded photographs always start as PENDING_VERIFICATION.
 */
export async function uploadStaffProfilePhotoAction(
  staffId: string,
  formData: FormData
): Promise<Result<{ id: string; status: string; version: number; mimeType: string; fileSize: number }>> {
  const user = await getCurrentUser();
  if (!user) {
    return { success: false, error: "Authentication required.", code: "UNAUTHORIZED" };
  }

  if (!staffId || typeof staffId !== "string" || !staffId.trim()) {
    return { success: false, error: "A valid staff identifier is required.", code: "INVALID_ARGUMENT" };
  }

  if (user.role === "FACULTY_MEMBER") {
    if (!user.staffId || user.staffId !== staffId) {
      return {
        success: false,
        error: "Access denied. You may only upload a photograph for your own faculty profile.",
        code: "FORBIDDEN",
      };
    }
  } else if (!hasPermission(user.role, "WRITE_FACULTY")) {
    return {
      success: false,
      error: "Access denied. Insufficient permission to upload faculty photographs.",
      code: "FORBIDDEN",
    };
  }

  const file = formData.get("file");
  if (!file || !(file instanceof File)) {
    return { success: false, error: "Please select a JPEG or PNG photograph to upload.", code: "VALIDATION_FAILED" };
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  return ProfilePhotoRepository.uploadStaffProfilePhoto({
    entityId: staffId.trim(),
    buffer,
    originalFileName: file.name,
    reportedMimeType: file.type,
    uploadedByUserId: user.id,
  });
}

/**
 * Verify or reject a faculty/staff profile photograph.
 * Restricted strictly to roles with WRITE_FACULTY (SYSTEM_ADMIN / ACADEMIC_ADMIN).
 */
export async function verifyStaffProfilePhotoAction(
  photoId: string,
  decision: "VERIFIED" | "REJECTED",
  reason?: string
): Promise<Result<{ id: string; status: string; linkedToProfile: boolean }>> {
  const user = await getCurrentUser();
  if (!user) {
    return { success: false, error: "Authentication required.", code: "UNAUTHORIZED" };
  }

  if (!hasPermission(user.role, "WRITE_FACULTY")) {
    return {
      success: false,
      error: "Access denied. Only authorized administrators may verify or reject faculty photographs.",
      code: "FORBIDDEN",
    };
  }

  if (!photoId || (decision !== "VERIFIED" && decision !== "REJECTED")) {
    return { success: false, error: "Invalid verification request.", code: "INVALID_ARGUMENT" };
  }

  return ProfilePhotoRepository.verifyStaffProfilePhoto({
    photoId: photoId.trim(),
    reviewerUserId: user.id,
    decision,
    reason,
  });
}

/**
 * Retrieve a faculty/staff member's profile photograph state.
 * - FACULTY_MEMBER: own profile only.
 * - SYSTEM_ADMIN / ACADEMIC_ADMIN: permitted institutional access.
 * - Others: FORBIDDEN.
 */
export async function getStaffProfilePhotoStateAction(
  staffId: string
): Promise<Result<ProfilePhotoStateDTO>> {
  const user = await getCurrentUser();
  if (!user) {
    return { success: false, error: "Authentication required.", code: "UNAUTHORIZED" };
  }

  if (!staffId || typeof staffId !== "string" || !staffId.trim()) {
    return { success: false, error: "A valid staff identifier is required.", code: "INVALID_ARGUMENT" };
  }

  if (user.role === "FACULTY_MEMBER") {
    if (!user.staffId || user.staffId !== staffId) {
      return { success: false, error: "Access denied.", code: "FORBIDDEN" };
    }
  } else if (!hasPermission(user.role, "WRITE_FACULTY")) {
    return { success: false, error: "Access denied.", code: "FORBIDDEN" };
  }

  return ProfilePhotoRepository.getStaffProfilePhotoState(staffId.trim());
}
