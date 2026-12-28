"use server";

import { requireAuth } from "@/lib/auth/guards";
import { FacilitiesRepository } from "@/lib/dal/facilitiesRepository";
import { revalidatePath } from "next/cache";

function isAdmin(role: string): boolean {
  return role === "SYSTEM_ADMIN" || role === "ACADEMIC_ADMIN";
}

function safeRevalidateFacilities() {
  try {
    revalidatePath("/modules/facilities");
  } catch {
    // Allow direct server-action invocation in CLI integration tests outside Next request scope
  }
}

export async function getFacilitiesOverviewAction() {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  if (!isAdmin(auth.data.role)) {
    return { success: false as const, error: "Access denied. Administrative role required.", code: "FORBIDDEN" };
  }
  return FacilitiesRepository.getOverview();
}

export async function createCampusResourceAction(input: Parameters<typeof FacilitiesRepository.createResource>[0]) {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  if (!isAdmin(auth.data.role)) {
    return { success: false as const, error: "Only administrators can add campus resources.", code: "FORBIDDEN" };
  }
  const res = await FacilitiesRepository.createResource(input);
  if (res.success) safeRevalidateFacilities();
  return res;
}

export async function createResourceBookingAction(input: {
  resourceId: string;
  purpose: string;
  startTimeIso: string;
  endTimeIso: string;
  academicYearCode?: string;
}) {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  if (!isAdmin(auth.data.role)) {
    return { success: false as const, error: "Only administrators can create bookings here.", code: "FORBIDDEN" };
  }
  const startTime = new Date(input.startTimeIso);
  const endTime = new Date(input.endTimeIso);
  if (Number.isNaN(startTime.getTime()) || Number.isNaN(endTime.getTime())) {
    return { success: false as const, error: "Invalid booking date/time.", code: "VALIDATION_ERROR" };
  }
  const res = await FacilitiesRepository.createBookingRequest({
    resourceId: input.resourceId,
    requestedByUserId: auth.data.id,
    purpose: input.purpose,
    startTime,
    endTime,
    academicYearCode: input.academicYearCode,
  });
  if (res.success) safeRevalidateFacilities();
  return res;
}

export async function decideResourceBookingAction(input: {
  bookingId: string;
  decision: "APPROVED" | "REJECTED" | "CANCELLED";
  decisionNotes?: string;
}) {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  if (!isAdmin(auth.data.role)) {
    return { success: false as const, error: "Only administrators can approve or reject bookings.", code: "FORBIDDEN" };
  }
  const res = await FacilitiesRepository.decideBooking({
    bookingId: input.bookingId,
    approverUserId: auth.data.id,
    decision: input.decision,
    decisionNotes: input.decisionNotes,
  });
  if (res.success) safeRevalidateFacilities();
  return res;
}

export async function cancelResourceBookingAction(input: {
  bookingId: string;
  reason?: string;
}) {
  return decideResourceBookingAction({
    bookingId: input.bookingId,
    decision: "CANCELLED",
    decisionNotes: input.reason,
  });
}

export async function createMaintenanceRecordAction(input: {
  resourceId: string;
  title: string;
  description?: string;
}) {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  if (!isAdmin(auth.data.role)) {
    return { success: false as const, error: "Only administrators can log maintenance records.", code: "FORBIDDEN" };
  }
  const res = await FacilitiesRepository.createMaintenanceRecord({
    resourceId: input.resourceId,
    reportedByUserId: auth.data.id,
    title: input.title,
    description: input.description,
  });
  if (res.success) safeRevalidateFacilities();
  return res;
}

export async function updateCampusResourceStatusAction(input: {
  resourceId: string;
  status: "AVAILABLE" | "MAINTENANCE" | "RETIRED";
}) {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  if (!isAdmin(auth.data.role)) {
    return { success: false as const, error: "Only administrators can update campus resource status.", code: "FORBIDDEN" };
  }
  const res = await FacilitiesRepository.updateResourceStatus(input);
  if (res.success) safeRevalidateFacilities();
  return res;
}

export async function updateMaintenanceStatusAction(input: {
  maintenanceId: string;
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED";
}) {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  if (!isAdmin(auth.data.role)) {
    return { success: false as const, error: "Only administrators can update maintenance status.", code: "FORBIDDEN" };
  }
  const res = await FacilitiesRepository.updateMaintenanceStatus(input);
  if (res.success) safeRevalidateFacilities();
  return res;
}
