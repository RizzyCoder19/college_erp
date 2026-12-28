"use server";

import { requireAuth } from "@/lib/auth/guards";
import { PlacementsRepository } from "@/lib/dal/placementsRepository";
import { revalidatePath } from "next/cache";
import prisma from "@/lib/db";
import { getProgrammeScope, requireScopedStudent, scopeDenied } from "@/lib/auth/programmeScope";

function isAdmin(role: string): boolean {
  return role === "SYSTEM_ADMIN" || role === "ACADEMIC_ADMIN";
}

export async function getPlacementsOverviewAction(academicYearCode?: string) {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  if (!isAdmin(auth.data.role)) {
    return { success: false as const, error: "Access denied. Administrative role required.", code: "FORBIDDEN" };
  }
  const scope = await getProgrammeScope(auth.data);
  if (!scope.success) return scopeDenied();
  return PlacementsRepository.getOverview(academicYearCode, scope.data ?? undefined);
}

export async function createEmployerAction(input: Parameters<typeof PlacementsRepository.createEmployer>[0]) {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  if (!isAdmin(auth.data.role)) {
    return { success: false as const, error: "Only administrators can manage employers.", code: "FORBIDDEN" };
  }
  const res = await PlacementsRepository.createEmployer(input);
  if (res.success) revalidatePath("/modules/placements");
  return res;
}

export async function createPlacementDriveAction(input: Parameters<typeof PlacementsRepository.createDrive>[0]) {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  if (!isAdmin(auth.data.role)) {
    return { success: false as const, error: "Only administrators can manage placement drives.", code: "FORBIDDEN" };
  }
  const res = await PlacementsRepository.createDrive(input);
  if (res.success) revalidatePath("/modules/placements");
  return res;
}

export async function createPlacementApplicationAction(input: Parameters<typeof PlacementsRepository.createApplication>[0]) {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  if (!isAdmin(auth.data.role)) {
    return { success: false as const, error: "Only administrators can record student applications here.", code: "FORBIDDEN" };
  }
  if (!(await requireScopedStudent(auth.data, input.studentId)).success) return scopeDenied();
  const res = await PlacementsRepository.createApplication(input);
  if (res.success) revalidatePath("/modules/placements");
  return res;
}

export async function updatePlacementApplicationStatusAction(
  input: Parameters<typeof PlacementsRepository.updateApplicationStatus>[0]
) {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  if (!isAdmin(auth.data.role)) {
    return { success: false as const, error: "Only administrators can update placement outcomes.", code: "FORBIDDEN" };
  }
  if (auth.data.role === "ACADEMIC_ADMIN") {
    const application = await prisma.placementApplication.findUnique({ where: { id: input.applicationId }, select: { studentId: true } });
    if (!application || !(await requireScopedStudent(auth.data, application.studentId)).success) return scopeDenied();
  }
  const res = await PlacementsRepository.updateApplicationStatus(input);
  if (res.success) revalidatePath("/modules/placements");
  return res;
}

export async function updatePlacementDriveStatusAction(
  input: Parameters<typeof PlacementsRepository.updateDriveStatus>[0]
) {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  if (!isAdmin(auth.data.role)) {
    return { success: false as const, error: "Only administrators can update placement drive status.", code: "FORBIDDEN" };
  }
  const res = await PlacementsRepository.updateDriveStatus(input);
  if (res.success) revalidatePath("/modules/placements");
  return res;
}

export async function updateEmployerStatusAction(
  input: Parameters<typeof PlacementsRepository.updateEmployerStatus>[0]
) {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  if (!isAdmin(auth.data.role)) {
    return { success: false as const, error: "Only administrators can update employer status.", code: "FORBIDDEN" };
  }
  const res = await PlacementsRepository.updateEmployerStatus(input);
  if (res.success) revalidatePath("/modules/placements");
  return res;
}

export async function listPlacementStudentOptionsAction(query?: string) {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  if (!isAdmin(auth.data.role)) {
    return { success: false as const, error: "Only administrators can browse student records for placement mapping.", code: "FORBIDDEN" };
  }
  const scope = await getProgrammeScope(auth.data);
  if (!scope.success) return scopeDenied();
  return PlacementsRepository.listStudentOptions(query, scope.data ?? undefined);
}
