"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth/guards";
import { AdmissionsRepository } from "@/lib/dal/admissionsRepository";
import type { AdmissionStage } from "@/lib/utils/admissionsFunnel";
import type { Role } from "@/lib/auth/roles";

function safeRevalidateAdmissions() {
  try {
    revalidatePath("/modules/students");
    revalidatePath("/");
  } catch {
    // Allow CLI tests outside Next request context
  }
}

export async function getAdmissionsFormOptionsAction() {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) {
    return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  }
  return AdmissionsRepository.getFormOptions({
    id: auth.data.id,
    role: auth.data.role as Role,
    name: auth.data.fullName,
  });
}

export async function listAdmissionsAction(filters?: {
  stage?: string;
  programmeId?: string;
  query?: string;
}) {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) {
    return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  }
  return AdmissionsRepository.listApplications(
    { id: auth.data.id, role: auth.data.role as Role, name: auth.data.fullName },
    filters
  );
}

export async function registerAdmissionProspectAction(input: {
  fullName: string;
  email?: string;
  phone?: string;
  guardianName?: string;
  guardianPhone?: string;
  sourceChannel?: string;
  programmeId: string;
  academicYearId: string;
  notes?: string;
}) {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) {
    return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  }
  const res = await AdmissionsRepository.registerProspectAndApplication(
    { id: auth.data.id, role: auth.data.role as Role, name: auth.data.fullName },
    input
  );
  if (res.success) safeRevalidateAdmissions();
  return res;
}

export async function transitionAdmissionStageAction(input: {
  applicationId: string;
  toStage: AdmissionStage;
  notes?: string;
}) {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) {
    return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  }
  try {
    const res = await AdmissionsRepository.transitionStage(
      { id: auth.data.id, role: auth.data.role as Role, name: auth.data.fullName },
      input.applicationId,
      input.toStage,
      input.notes
    );
    if (res.success) safeRevalidateAdmissions();
    return res;
  } catch (err) {
    if (err instanceof Error && err.message === "CONCURRENT_MODIFICATION") {
      return {
        success: false as const,
        error: "Application stage changed concurrently. Refresh and try again.",
        code: "CONFLICT",
      };
    }
    throw err;
  }
}

export async function updateAdmissionVerificationAction(input: {
  applicationId: string;
  documentsVerified?: boolean;
  followUpIso?: string | null;
  notes?: string;
}) {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) {
    return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  }
  const res = await AdmissionsRepository.updateDocumentsAndFollowUp(
    { id: auth.data.id, role: auth.data.role as Role, name: auth.data.fullName },
    input.applicationId,
    input
  );
  if (res.success) safeRevalidateAdmissions();
  return res;
}

export async function convertAdmissionToStudentAction(input: {
  applicationId: string;
  semesterId: string;
  divisionId: string;
  dobIso: string;
}) {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) {
    return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  }
  const res = await AdmissionsRepository.convertToStudentAndEnrolment(
    { id: auth.data.id, role: auth.data.role as Role, name: auth.data.fullName },
    input.applicationId,
    { semesterId: input.semesterId, divisionId: input.divisionId, dobIso: input.dobIso }
  );
  if (res.success) safeRevalidateAdmissions();
  return res;
}
