"use server";

import { requireAuth } from "@/lib/auth/guards";
import { PlacementsRepository } from "@/lib/dal/placementsRepository";
import { revalidatePath } from "next/cache";

function isAdmin(role: string): boolean {
  return role === "SYSTEM_ADMIN" || role === "ACADEMIC_ADMIN";
}

export async function getPlacementsOverviewAction(academicYearCode?: string) {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  if (!isAdmin(auth.data.role)) {
    return { success: false as const, error: "Access denied. Administrative role required.", code: "FORBIDDEN" };
  }
  return PlacementsRepository.getOverview(academicYearCode);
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
  const res = await PlacementsRepository.updateApplicationStatus(input);
  if (res.success) revalidatePath("/modules/placements");
  return res;
}
