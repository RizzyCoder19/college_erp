import prisma from "@/lib/db";
import { Result } from "./types";

export interface FacilitiesOverviewDTO {
  counts: {
    resources: number;
    available: number;
    pendingBookings: number;
    approvedBookings: number;
    openMaintenance: number;
  };
  resources: Array<{
    id: string;
    code: string;
    name: string;
    category: string;
    location: string | null;
    capacity: number | null;
    status: string;
    notes: string | null;
    bookingCount: number;
    openMaintenanceCount: number;
  }>;
  bookings: Array<{
    id: string;
    resourceId: string;
    resourceCode: string;
    resourceName: string;
    purpose: string;
    requestedByName: string;
    approvedByName: string | null;
    startTime: Date;
    endTime: Date;
    status: string;
    decisionNotes: string | null;
    createdAt: Date;
  }>;
  maintenances: Array<{
    id: string;
    resourceId: string;
    resourceCode: string;
    resourceName: string;
    title: string;
    description: string | null;
    status: string;
    reportedByName: string;
    scheduledDate: Date | null;
    resolvedAt: Date | null;
    createdAt: Date;
  }>;
}

const VALID_CATEGORIES = [
  "CLASSROOM",
  "KITCHEN_LAB",
  "TRAINING_RESTAURANT",
  "COMPUTER_LAB",
  "AUDITORIUM",
  "MEETING_ROOM",
  "OTHER",
] as const;

const VALID_RESOURCE_STATUSES = ["AVAILABLE", "MAINTENANCE", "RETIRED"] as const;
const VALID_MAINTENANCE_STATUSES = ["OPEN", "IN_PROGRESS", "RESOLVED"] as const;

export class FacilitiesRepository {
  static async getOverview(): Promise<Result<FacilitiesOverviewDTO>> {
    try {
      const [resources, bookings, maintenances] = await Promise.all([
        prisma.campusResource.findMany({
          include: {
            _count: { select: { bookings: true } },
            maintenances: { where: { status: { in: ["OPEN", "IN_PROGRESS"] } }, select: { id: true } },
          },
          orderBy: { code: "asc" },
        }),
        prisma.resourceBooking.findMany({
          include: {
            resource: { select: { code: true, name: true } },
            requestedByUser: { select: { fullName: true } },
            approvedByUser: { select: { fullName: true } },
          },
          orderBy: { startTime: "desc" },
        }),
        prisma.resourceMaintenance.findMany({
          include: {
            resource: { select: { code: true, name: true } },
            reportedByUser: { select: { fullName: true } },
          },
          orderBy: { createdAt: "desc" },
        }),
      ]);

      return {
        success: true,
        data: {
          counts: {
            resources: resources.length,
            available: resources.filter((r) => r.status === "AVAILABLE").length,
            pendingBookings: bookings.filter((b) => b.status === "PENDING").length,
            approvedBookings: bookings.filter((b) => b.status === "APPROVED").length,
            openMaintenance: maintenances.filter((m) => m.status !== "RESOLVED").length,
          },
          resources: resources.map((r) => ({
            id: r.id,
            code: r.code,
            name: r.name,
            category: r.category,
            location: r.location,
            capacity: r.capacity,
            status: r.status,
            notes: r.notes,
            bookingCount: r._count.bookings,
            openMaintenanceCount: r.maintenances.length,
          })),
          bookings: bookings.map((b) => ({
            id: b.id,
            resourceId: b.resourceId,
            resourceCode: b.resource.code,
            resourceName: b.resource.name,
            purpose: b.purpose,
            requestedByName: b.requestedByUser.fullName,
            approvedByName: b.approvedByUser?.fullName ?? null,
            startTime: b.startTime,
            endTime: b.endTime,
            status: b.status,
            decisionNotes: b.decisionNotes,
            createdAt: b.createdAt,
          })),
          maintenances: maintenances.map((m) => ({
            id: m.id,
            resourceId: m.resourceId,
            resourceCode: m.resource.code,
            resourceName: m.resource.name,
            title: m.title,
            description: m.description,
            status: m.status,
            reportedByName: m.reportedByUser.fullName,
            scheduledDate: m.scheduledDate,
            resolvedAt: m.resolvedAt,
            createdAt: m.createdAt,
          })),
        },
      };
    } catch (err) {
      console.error("[FacilitiesRepository.getOverview]", err);
      return { success: false, error: "Failed to load facilities data.", code: "DATABASE_ERROR" };
    }
  }

  static async createResource(input: {
    code: string;
    name: string;
    category?: string;
    location?: string;
    capacity?: number | null;
    notes?: string;
    status?: string;
  }): Promise<Result<{ id: string; code: string; name: string }>> {
    const code = input.code?.trim().toUpperCase();
    const name = input.name?.trim();
    if (!code || !name) {
      return { success: false, error: "Resource code and name are required.", code: "VALIDATION_ERROR" };
    }
    const category = (input.category || "CLASSROOM").toUpperCase();
    if (!(VALID_CATEGORIES as readonly string[]).includes(category)) {
      return { success: false, error: `Invalid category '${category}'.`, code: "VALIDATION_ERROR" };
    }
    const status = (input.status || "AVAILABLE").toUpperCase();
    if (!(VALID_RESOURCE_STATUSES as readonly string[]).includes(status)) {
      return { success: false, error: `Invalid status '${status}'.`, code: "VALIDATION_ERROR" };
    }
    if (input.capacity !== undefined && input.capacity !== null && input.capacity < 0) {
      return { success: false, error: "Capacity cannot be negative.", code: "VALIDATION_ERROR" };
    }
    try {
      const existing = await prisma.campusResource.findUnique({ where: { code } });
      if (existing) {
        return { success: false, error: `Resource code '${code}' already exists.`, code: "DUPLICATE" };
      }
      const created = await prisma.campusResource.create({
        data: {
          code,
          name,
          category,
          location: input.location?.trim() || null,
          capacity: input.capacity ?? null,
          status,
          notes: input.notes?.trim() || null,
        },
        select: { id: true, code: true, name: true },
      });
      return { success: true, data: created };
    } catch (err) {
      console.error("[FacilitiesRepository.createResource]", err);
      return { success: false, error: "Failed to create campus resource.", code: "DATABASE_ERROR" };
    }
  }

  static async createBookingRequest(input: {
    resourceId: string;
    requestedByUserId: string;
    purpose: string;
    startTime: Date;
    endTime: Date;
    academicYearCode?: string;
  }): Promise<Result<{ id: string; status: string }>> {
    const purpose = input.purpose?.trim();
    if (!input.resourceId || !purpose) {
      return { success: false, error: "Resource and purpose are required.", code: "VALIDATION_ERROR" };
    }
    if (!(input.startTime instanceof Date) || !(input.endTime instanceof Date) || input.endTime <= input.startTime) {
      return { success: false, error: "Booking end time must be after start time.", code: "VALIDATION_ERROR" };
    }
    try {
      const resource = await prisma.campusResource.findUnique({ where: { id: input.resourceId } });
      if (!resource) return { success: false, error: "Resource not found.", code: "NOT_FOUND" };
      if (resource.status === "RETIRED") {
        return { success: false, error: "Retired resources cannot be booked.", code: "INVALID_STATE" };
      }

      // Check conflict against existing APPROVED bookings
      const conflict = await prisma.resourceBooking.findFirst({
        where: {
          resourceId: input.resourceId,
          status: "APPROVED",
          startTime: { lt: input.endTime },
          endTime: { gt: input.startTime },
        },
        select: { id: true, startTime: true, endTime: true },
      });
      if (conflict) {
        return {
          success: false,
          error: "This resource already has an approved booking overlapping that time slot.",
          code: "BOOKING_CONFLICT",
        };
      }

      let academicYearId: string | null = null;
      if (input.academicYearCode) {
        const ay = await prisma.academicYear.findUnique({ where: { code: input.academicYearCode }, select: { id: true } });
        academicYearId = ay?.id ?? null;
      }

      const created = await prisma.resourceBooking.create({
        data: {
          resourceId: input.resourceId,
          academicYearId,
          requestedByUserId: input.requestedByUserId,
          purpose,
          startTime: input.startTime,
          endTime: input.endTime,
          status: "PENDING",
        },
        select: { id: true, status: true },
      });
      return { success: true, data: created };
    } catch (err) {
      console.error("[FacilitiesRepository.createBookingRequest]", err);
      return { success: false, error: "Failed to submit booking request.", code: "DATABASE_ERROR" };
    }
  }

  static async decideBooking(input: {
    bookingId: string;
    approverUserId: string;
    decision: "APPROVED" | "REJECTED" | "CANCELLED";
    decisionNotes?: string;
  }): Promise<Result<{ id: string; status: string }>> {
    try {
      const booking = await prisma.resourceBooking.findUnique({ where: { id: input.bookingId } });
      if (!booking) return { success: false, error: "Booking not found.", code: "NOT_FOUND" };

      // Lifecycle guards (Batch 3 Workstream B1)
      if (booking.status === "CANCELLED") {
        if (input.decision === "CANCELLED") {
          // Idempotent repeat cancellation — preserve original audit metadata
          return { success: true, data: { id: booking.id, status: "CANCELLED" } };
        }
        return {
          success: false,
          error: "Cancelled bookings cannot be approved or modified.",
          code: "INVALID_STATE",
        };
      }
      if (booking.status === "REJECTED" && input.decision === "CANCELLED") {
        return {
          success: false,
          error: "Rejected bookings cannot be cancelled.",
          code: "INVALID_STATE",
        };
      }

      if (input.decision === "APPROVED") {
        const conflict = await prisma.resourceBooking.findFirst({
          where: {
            id: { not: booking.id },
            resourceId: booking.resourceId,
            status: "APPROVED",
            startTime: { lt: booking.endTime },
            endTime: { gt: booking.startTime },
          },
          select: { id: true },
        });
        if (conflict) {
          return {
            success: false,
            error: "Cannot approve: another approved booking overlaps this time window.",
            code: "BOOKING_CONFLICT",
          };
        }
      }

      const updated = await prisma.resourceBooking.update({
        where: { id: booking.id },
        data: {
          status: input.decision,
          approvedByUserId: input.approverUserId,
          decisionNotes: input.decisionNotes?.trim() || null,
        },
        select: { id: true, status: true },
      });
      return { success: true, data: updated };
    } catch (err) {
      console.error("[FacilitiesRepository.decideBooking]", err);
      return { success: false, error: "Failed to update booking decision.", code: "DATABASE_ERROR" };
    }
  }

  static async createMaintenanceRecord(input: {
    resourceId: string;
    reportedByUserId: string;
    title: string;
    description?: string;
    scheduledDate?: Date | null;
  }): Promise<Result<{ id: string; status: string }>> {
    const title = input.title?.trim();
    if (!input.resourceId || !title) {
      return { success: false, error: "Resource and maintenance title are required.", code: "VALIDATION_ERROR" };
    }
    try {
      const resource = await prisma.campusResource.findUnique({ where: { id: input.resourceId }, select: { id: true, status: true } });
      if (!resource) {
        return { success: false, error: "Resource not found.", code: "NOT_FOUND" };
      }
      if (resource.status === "RETIRED") {
        return { success: false, error: "Cannot log maintenance for a retired resource.", code: "INVALID_STATE" };
      }

      const created = await prisma.resourceMaintenance.create({
        data: {
          resourceId: input.resourceId,
          reportedByUserId: input.reportedByUserId,
          title,
          description: input.description?.trim() || null,
          scheduledDate: input.scheduledDate ?? null,
          status: "OPEN",
        },
        select: { id: true, status: true },
      });
      return { success: true, data: created };
    } catch (err) {
      console.error("[FacilitiesRepository.createMaintenanceRecord]", err);
      return { success: false, error: "Failed to log maintenance record.", code: "DATABASE_ERROR" };
    }
  }

  static async updateResourceStatus(input: {
    resourceId: string;
    status: string;
  }): Promise<Result<{ id: string; status: string }>> {
    const status = (input.status || "").toUpperCase();
    if (!(VALID_RESOURCE_STATUSES as readonly string[]).includes(status)) {
      return { success: false, error: `Invalid status '${status}'.`, code: "VALIDATION_ERROR" };
    }
    try {
      const updated = await prisma.campusResource.update({
        where: { id: input.resourceId },
        data: { status },
        select: { id: true, status: true },
      });
      return { success: true, data: updated };
    } catch (err) {
      console.error("[FacilitiesRepository.updateResourceStatus]", err);
      return { success: false, error: "Failed to update resource status.", code: "DATABASE_ERROR" };
    }
  }

  static async updateMaintenanceStatus(input: {
    maintenanceId: string;
    status: string;
  }): Promise<Result<{ id: string; status: string }>> {
    const status = (input.status || "").toUpperCase();
    if (!(VALID_MAINTENANCE_STATUSES as readonly string[]).includes(status)) {
      return { success: false, error: `Invalid maintenance status '${status}'.`, code: "VALIDATION_ERROR" };
    }
    try {
      const existing = await prisma.resourceMaintenance.findUnique({
        where: { id: input.maintenanceId },
        select: { id: true, status: true },
      });
      if (!existing) {
        return { success: false, error: "Maintenance record not found.", code: "NOT_FOUND" };
      }
      if (existing.status === "RESOLVED" && status !== "RESOLVED") {
        return {
          success: false,
          error: "Resolved maintenance records cannot be reopened. Log a new maintenance ticket instead.",
          code: "INVALID_STATE",
        };
      }

      const updated = await prisma.resourceMaintenance.update({
        where: { id: input.maintenanceId },
        data: {
          status,
          resolvedAt: status === "RESOLVED" ? new Date() : null,
        },
        select: { id: true, status: true },
      });
      return { success: true, data: updated };
    } catch (err) {
      console.error("[FacilitiesRepository.updateMaintenanceStatus]", err);
      return { success: false, error: "Failed to update maintenance status.", code: "DATABASE_ERROR" };
    }
  }
}
