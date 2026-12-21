import prisma from "@/lib/db";
import { Result } from "@/lib/dal/types";
import { AcademicEvent, Prisma } from "@prisma/client";

export type EventType =
  | "ACADEMIC_TERM"
  | "HOLIDAY"
  | "EXAMINATION"
  | "CULINARY_WORKSHOP"
  | "GUEST_LECTURE"
  | "INSTITUTIONAL_EVENT"
  | "SPORTS_CULTURAL";

export type EventStatus = "DRAFT" | "PUBLISHED" | "CANCELLED" | "ARCHIVED";
export type TargetAudience = "CAMPUS_WIDE" | "DEPARTMENT_SCOPED";

export interface CreateAcademicEventDTO {
  academicYearId?: string;
  academicTermId?: string | null;
  departmentId?: string | null;
  targetAudience: TargetAudience;
  eventType: EventType;
  title: string;
  description?: string | null;
  location?: string | null;
  startDate: Date | string;
  endDate: Date | string;
  isAllDay?: boolean;
  status?: EventStatus;
}

export interface UpdateAcademicEventDTO {
  academicYearId?: string;
  academicTermId?: string | null;
  departmentId?: string | null;
  targetAudience?: TargetAudience;
  eventType?: EventType;
  title?: string;
  description?: string | null;
  location?: string | null;
  startDate?: Date | string;
  endDate?: Date | string;
  isAllDay?: boolean;
  status?: EventStatus;
}

export interface CalendarWindowFilter {
  windowStart: Date | string;
  windowEnd: Date | string;
  academicYearId?: string;
  academicTermId?: string;
  departmentId?: string;
  eventType?: EventType;
  includeAllStatus?: boolean;
  authorizedDepartmentIds?: string[];
  isAdministrative?: boolean;
}

export type AcademicEventWithRelations = Prisma.AcademicEventGetPayload<{
  include: {
    department: true;
    academicYear: true;
    academicTerm: true;
    createdBy: { select: { id: true; fullName: true; role: true } };
    cancelledBy: { select: { id: true; fullName: true; role: true } };
  };
}>;

export class CalendarRepository {
  /**
   * Queries events intersecting a half-open window: [windowStart, windowEnd)
   * Formula: event.startDate < windowEnd AND event.endDate > windowStart
   */
  static async findEventsInWindow(
    filter: CalendarWindowFilter
  ): Promise<Result<AcademicEventWithRelations[]>> {
    try {
      const windowStart = new Date(filter.windowStart);
      const windowEnd = new Date(filter.windowEnd);

      const where: Prisma.AcademicEventWhereInput = {
        startDate: { lt: windowEnd },
        endDate: { gt: windowStart },
      };

      if (filter.academicYearId) {
        where.academicYearId = filter.academicYearId;
      }
      if (filter.academicTermId) {
        where.academicTermId = filter.academicTermId;
      }
      if (filter.eventType) {
        where.eventType = filter.eventType;
      }

      // Status Scoping: Non-administrators only see PUBLISHED events
      if (!filter.isAdministrative) {
        where.status = "PUBLISHED";
      } else if (!filter.includeAllStatus) {
        where.status = { in: ["DRAFT", "PUBLISHED", "CANCELLED"] };
      }

      // Audience Scoping
      if (!filter.isAdministrative) {
        const authorizedDeptIds = filter.authorizedDepartmentIds || [];
        where.OR = [
          { targetAudience: "CAMPUS_WIDE" },
          {
            targetAudience: "DEPARTMENT_SCOPED",
            departmentId: { in: authorizedDeptIds },
          },
        ];
      } else if (filter.departmentId) {
        where.departmentId = filter.departmentId;
      }

      const events = await prisma.academicEvent.findMany({
        where,
        include: {
          department: true,
          academicYear: true,
          academicTerm: true,
          createdBy: { select: { id: true, fullName: true, role: true } },
          cancelledBy: { select: { id: true, fullName: true, role: true } },
        },
        orderBy: [{ startDate: "asc" }, { isAllDay: "desc" }, { createdAt: "asc" }],
      });

      return { success: true, data: events };
    } catch (error: unknown) {
      console.error("[CalendarRepository.findEventsInWindow Error]", error);
      return { success: false, error: "Failed to fetch calendar events.", code: "QUERY_FAILED" };
    }
  }

  /**
   * Fetches an event by ID with related entities.
   */
  static async findById(id: string): Promise<Result<AcademicEventWithRelations | null>> {
    try {
      const event = await prisma.academicEvent.findUnique({
        where: { id },
        include: {
          department: true,
          academicYear: true,
          academicTerm: true,
          createdBy: { select: { id: true, fullName: true, role: true } },
          cancelledBy: { select: { id: true, fullName: true, role: true } },
        },
      });

      return { success: true, data: event };
    } catch (error: unknown) {
      console.error("[CalendarRepository.findById Error]", error);
      return { success: false, error: "Failed to retrieve calendar event.", code: "NOT_FOUND" };
    }
  }

  /**
   * Creates a new academic event.
   */
  static async createEvent(
    dto: CreateAcademicEventDTO,
    actorId: string
  ): Promise<Result<AcademicEvent>> {
    try {
      if (!dto.academicYearId) {
        return { success: false, error: "Academic year ID is required.", code: "MISSING_ACADEMIC_YEAR" };
      }

      const created = await prisma.academicEvent.create({
        data: {
          academicYearId: dto.academicYearId,
          academicTermId: dto.academicTermId || null,
          departmentId: dto.departmentId || null,
          targetAudience: dto.targetAudience,
          eventType: dto.eventType,
          title: dto.title.trim(),
          description: dto.description?.trim() || null,
          location: dto.location?.trim() || null,
          startDate: new Date(dto.startDate),
          endDate: new Date(dto.endDate),
          isAllDay: Boolean(dto.isAllDay),
          status: dto.status || "PUBLISHED",
          createdById: actorId,
        },
      });

      return { success: true, data: created };
    } catch (error: unknown) {
      console.error("[CalendarRepository.createEvent Error]", error);
      return { success: false, error: "Failed to create academic calendar event.", code: "CREATE_FAILED" };
    }
  }

  /**
   * Updates an existing academic event.
   */
  static async updateEvent(
    id: string,
    dto: UpdateAcademicEventDTO,
    actorId: string
  ): Promise<Result<AcademicEvent>> {
    try {
      const data: Prisma.AcademicEventUpdateInput = {
        updatedBy: { connect: { id: actorId } },
      };

      if (dto.academicYearId) data.academicYear = { connect: { id: dto.academicYearId } };
      if (dto.academicTermId !== undefined) {
        data.academicTerm = dto.academicTermId ? { connect: { id: dto.academicTermId } } : { disconnect: true };
      }
      if (dto.departmentId !== undefined) {
        data.department = dto.departmentId ? { connect: { id: dto.departmentId } } : { disconnect: true };
      }
      if (dto.targetAudience) data.targetAudience = dto.targetAudience;
      if (dto.eventType) data.eventType = dto.eventType;
      if (dto.title !== undefined) data.title = dto.title.trim();
      if (dto.description !== undefined) data.description = dto.description?.trim() || null;
      if (dto.location !== undefined) data.location = dto.location?.trim() || null;
      if (dto.startDate) data.startDate = new Date(dto.startDate);
      if (dto.endDate) data.endDate = new Date(dto.endDate);
      if (dto.isAllDay !== undefined) data.isAllDay = dto.isAllDay;
      if (dto.status) data.status = dto.status;

      const updated = await prisma.academicEvent.update({
        where: { id },
        data,
      });

      return { success: true, data: updated };
    } catch (error: unknown) {
      console.error("[CalendarRepository.updateEvent Error]", error);
      return { success: false, error: "Failed to update calendar event.", code: "UPDATE_FAILED" };
    }
  }

  /**
   * Cancels an event with mandatory justification and actor attribution.
   */
  static async cancelEvent(
    id: string,
    reason: string,
    actorId: string
  ): Promise<Result<AcademicEvent>> {
    try {
      const cancelled = await prisma.academicEvent.update({
        where: { id },
        data: {
          status: "CANCELLED",
          cancellationReason: reason.trim(),
          cancelledAt: new Date(),
          cancelledBy: { connect: { id: actorId } },
        },
      });

      return { success: true, data: cancelled };
    } catch (error: unknown) {
      console.error("[CalendarRepository.cancelEvent Error]", error);
      return { success: false, error: "Failed to cancel calendar event.", code: "CANCEL_FAILED" };
    }
  }

  /**
   * Archives an event.
   */
  static async archiveEvent(
    id: string,
    actorId: string
  ): Promise<Result<AcademicEvent>> {
    try {
      const archived = await prisma.academicEvent.update({
        where: { id },
        data: {
          status: "ARCHIVED",
          updatedBy: { connect: { id: actorId } },
        },
      });

      return { success: true, data: archived };
    } catch (error: unknown) {
      console.error("[CalendarRepository.archiveEvent Error]", error);
      return { success: false, error: "Failed to archive calendar event.", code: "ARCHIVE_FAILED" };
    }
  }

  /**
   * Permanently hard-deletes an event from the database.
   * Exclusively invoked by SYSTEM_ADMIN (Principal) or Principal-approved deletion request.
   */
  static async deleteEvent(id: string): Promise<Result<boolean>> {
    try {
      await prisma.academicEvent.delete({
        where: { id },
      });
      return { success: true, data: true };
    } catch (error: unknown) {
      console.error("[CalendarRepository.deleteEvent Error]", error);
      return { success: false, error: "Failed to permanently delete calendar event.", code: "DELETE_FAILED" };
    }
  }
}
