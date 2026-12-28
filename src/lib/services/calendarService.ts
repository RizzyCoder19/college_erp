import prisma from "@/lib/db";
import { Result } from "@/lib/dal/types";
import {
  CalendarRepository,
  CreateAcademicEventDTO,
  UpdateAcademicEventDTO,
  AcademicEventWithRelations,
  CalendarWindowFilter,
  EventType,
  TargetAudience,
} from "@/lib/dal/calendarRepository";

export const VALID_EVENT_TYPES = new Set<string>([
  "ACADEMIC_TERM",
  "HOLIDAY",
  "EXAMINATION",
  "CULINARY_WORKSHOP",
  "GUEST_LECTURE",
  "INSTITUTIONAL_EVENT",
  "SPORTS_CULTURAL",
]);

export const VALID_AUDIENCE_TYPES = new Set<string>([
  "CAMPUS_WIDE",
  "DEPARTMENT_SCOPED",
]);

export interface CalendarActor {
  id: string;
  role: string;
  fullName?: string;
  staffId?: string | null;
  studentId?: string | null;
}

export class CalendarService {
  /**
   * Normalizes an ISO date or Date object to midnight (00:00:00.000) in Asia/Kolkata timezone.
   */
  static normalizeToMidnightIST(dateInput: Date | string): Date {
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) {
      throw new Error("Invalid date input");
    }

    // Format to YYYY-MM-DD in Asia/Kolkata
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const istDateString = formatter.format(d); // "YYYY-MM-DD"
    // Create UTC Date representing midnight IST (which is previous day 18:30:00 UTC)
    return new Date(`${istDateString}T00:00:00.000+05:30`);
  }

  /**
   * Formats a Date to YYYY-MM-DD in Asia/Kolkata timezone.
   */
  static getISTDateString(date: Date): string {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  }

  /**
   * Adds calendar days in Asia/Kolkata calendar space (pure calendar date arithmetic).
   */
  static addDaysIST(baseDate: Date, days: number): Date {
    const istDateString = this.getISTDateString(baseDate);
    const [y, m, d] = istDateString.split("-").map(Number);
    const target = new Date(Date.UTC(y, m - 1, d + days));
    const ty = target.getUTCFullYear();
    const tm = String(target.getUTCMonth() + 1).padStart(2, "0");
    const td = String(target.getUTCDate()).padStart(2, "0");
    return new Date(`${ty}-${tm}-${td}T00:00:00.000+05:30`);
  }

  /**
   * Subtracts calendar days in Asia/Kolkata calendar space (pure calendar date arithmetic).
   */
  static subtractDaysIST(baseDate: Date, days: number): Date {
    return this.addDaysIST(baseDate, -days);
  }

  /**
   * Formats the final occupied day for UI display in Asia/Kolkata.
   * End is exclusive, so the final occupied day is (exclusiveEndDate minus 1 calendar day in IST).
   */
  static formatFinalOccupiedDayIST(exclusiveEndDate: Date | string): string {
    const end = new Date(exclusiveEndDate);
    const finalDay = this.subtractDaysIST(end, 1);
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(finalDay);
  }

  /**
   * Validates date intervals and computes exact half-open boundaries.
   * In all-day mode, startDateInput is the first occupied day (inclusive),
   * and endDateInput is the final occupied day (inclusive).
   * Persisted endDate is midnight IST on the calendar day immediately following (exclusive).
   */
  static validateAndNormalizeDates(
    startDateInput: Date | string,
    endDateInput: Date | string,
    isAllDay: boolean
  ): Result<{ startDate: Date; endDate: Date }> {
    try {
      let start = new Date(startDateInput);
      let end = new Date(endDateInput);

      if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        return { success: false, error: "Invalid date format provided.", code: "INVALID_DATE_FORMAT" };
      }

      if (isAllDay) {
        // Start is normalized to midnight IST on the start date
        start = this.normalizeToMidnightIST(start);

        // Normalize user-facing inclusive end date to midnight IST
        const normalizedEnd = this.normalizeToMidnightIST(end);

        // Fail-closed validation: end date cannot precede start date
        if (normalizedEnd.getTime() < start.getTime()) {
          return {
            success: false,
            error: "Event end date cannot precede start date.",
            code: "INVALID_DATE_INTERVAL",
          };
        }

        // Half-open interval convention [start, exclusiveEnd):
        // Persisted exclusive end date is midnight IST on the day after the final occupied day.
        end = this.addDaysIST(normalizedEnd, 1);
      } else {
        // Timed event: must satisfy start < end
        if (end.getTime() <= start.getTime()) {
          return {
            success: false,
            error: "Event end date and time must be strictly after start date and time.",
            code: "INVALID_DATE_INTERVAL",
          };
        }
      }

      return { success: true, data: { startDate: start, endDate: end } };
    } catch {
      return { success: false, error: "Failed to evaluate date interval.", code: "DATE_EVAL_ERROR" };
    }
  }

  /**
   * Validates audience and department invariants fail-closed.
   */
  static validateAudienceAndDepartment(
    targetAudience: string,
    departmentId?: string | null
  ): Result<{ targetAudience: TargetAudience; departmentId: string | null }> {
    if (!VALID_AUDIENCE_TYPES.has(targetAudience)) {
      return {
        success: false,
        error: `Invalid audience type: '${targetAudience}'. Must be CAMPUS_WIDE or DEPARTMENT_SCOPED.`,
        code: "INVALID_AUDIENCE_TYPE",
      };
    }

    if (targetAudience === "CAMPUS_WIDE") {
      if (departmentId !== null && departmentId !== undefined && departmentId !== "") {
        return {
          success: false,
          error: "Campus-wide events must not specify a department ID. Set department to null.",
          code: "INVALID_AUDIENCE_CONFIGURATION",
        };
      }
      return { success: true, data: { targetAudience: "CAMPUS_WIDE", departmentId: null } };
    }

    if (targetAudience === "DEPARTMENT_SCOPED") {
      if (!departmentId || departmentId.trim() === "") {
        return {
          success: false,
          error: "Department-scoped events require a valid department ID.",
          code: "DEPARTMENT_REQUIRED_FOR_SCOPED_EVENT",
        };
      }
      return { success: true, data: { targetAudience: "DEPARTMENT_SCOPED", departmentId: departmentId.trim() } };
    }

    return { success: false, error: "Unknown audience configuration.", code: "INVALID_AUDIENCE" };
  }

  /**
   * Resolves authorized department IDs for an authenticated actor strictly fail-closed.
   * - SYSTEM_ADMIN: All institutional departments.
   * - ACADEMIC_ADMIN (HOD): Department of the linked staff profile.
   * - FACULTY_MEMBER: Linked staff department plus any departments associated with teaching assignments.
   * - STUDENT_VIEWER: All departments associated with the student's active/enrolled programmes.
   */
  static async getAuthorizedDepartmentIdsForActor(actor: CalendarActor): Promise<string[]> {
    const deptIds: string[] = [];

    if (actor.role === "SYSTEM_ADMIN") {
      const allDepts = await prisma.department.findMany({ select: { id: true } });
      return allDepts.map((d) => d.id);
    }

    if (actor.role === "ACADEMIC_ADMIN") {
      if (actor.staffId) {
        const staff = await prisma.staff.findUnique({
          where: { id: actor.staffId },
          select: { departmentId: true },
        });
        if (staff?.departmentId) {
          deptIds.push(staff.departmentId);
        }
      }
      return deptIds;
    }

    if (actor.role === "FACULTY_MEMBER") {
      if (actor.staffId) {
        const staff = await prisma.staff.findUnique({
          where: { id: actor.staffId },
          include: {
            department: true,
            teachingAssignments: {
              include: {
                subject: {
                  include: {
                    semester: {
                      include: { programme: true },
                    },
                  },
                },
              },
            },
          },
        });

        if (staff?.departmentId && !deptIds.includes(staff.departmentId)) {
          deptIds.push(staff.departmentId);
        }
        staff?.teachingAssignments?.forEach((ta) => {
          const dId = ta.subject?.semester?.programme?.departmentId;
          if (dId && !deptIds.includes(dId)) {
            deptIds.push(dId);
          }
        });
      }
      return deptIds;
    }

    if (actor.role === "STUDENT_VIEWER") {
      if (actor.studentId) {
        const student = await prisma.student.findUnique({
          where: { id: actor.studentId },
          include: {
            enrolments: {
              include: { programme: true },
            },
          },
        });

        student?.enrolments?.forEach((e) => {
          const dId = e.programme?.departmentId;
          if (dId && !deptIds.includes(dId)) {
            deptIds.push(dId);
          }
        });
      }
      return deptIds;
    }

    return deptIds;
  }

  /**
   * Retrieves events for the active user with strict role-scoped visibility.
   */
  static async getEventsForActor(
    actor: CalendarActor,
    options: {
      windowStart: Date | string;
      windowEnd: Date | string;
      academicYearId?: string;
      academicTermId?: string;
      departmentId?: string;
      eventType?: EventType;
    }
  ): Promise<Result<AcademicEventWithRelations[]>> {
    try {
      const isAdministrative =
        actor.role === "SYSTEM_ADMIN" || actor.role === "ACADEMIC_ADMIN";

      const filter: CalendarWindowFilter = {
        windowStart: options.windowStart,
        windowEnd: options.windowEnd,
        academicYearId: options.academicYearId,
        academicTermId: options.academicTermId,
        eventType: options.eventType,
        isAdministrative,
      };

      if (isAdministrative) {
        if (options.departmentId) {
          filter.departmentId = options.departmentId;
        }
      } else {
        filter.authorizedDepartmentIds = await this.getAuthorizedDepartmentIdsForActor(actor);
      }

      return await CalendarRepository.findEventsInWindow(filter);
    } catch (error: unknown) {
      console.error("[CalendarService.getEventsForActor Error]", error);
      return { success: false, error: "Failed to retrieve calendar events.", code: "SERVICE_ERROR" };
    }
  }

  /**
   * Retrieves a single event by ID with strict role-based and audience authorization scoping.
   * - Administrators can access draft and published events.
   * - Students & Faculty can only view PUBLISHED events.
   * - Department-scoped events require matching authorized department membership.
   */
  static async getEventByIdForActor(
    actor: CalendarActor,
    id: string
  ): Promise<Result<AcademicEventWithRelations>> {
    try {
      if (!id || typeof id !== "string") {
        return { success: false, error: "Event ID is required.", code: "INVALID_ID" };
      }

      const res = await CalendarRepository.findById(id);
      if (!res.success || !res.data) {
        return { success: false, error: "Event not found.", code: "NOT_FOUND" };
      }

      const event = res.data;
      const isAdministrative =
        actor.role === "SYSTEM_ADMIN" || actor.role === "ACADEMIC_ADMIN";

      // Non-administrative users can only see PUBLISHED events
      if (!isAdministrative && event.status !== "PUBLISHED") {
        return { success: false, error: "Event not found.", code: "NOT_FOUND" };
      }

      // Campus-wide events are accessible to all authenticated actors
      if (event.targetAudience === "CAMPUS_WIDE") {
        return { success: true, data: event };
      }

      // Department-scoped events require authorized department matching
      if (event.targetAudience === "DEPARTMENT_SCOPED") {
        if (actor.role === "SYSTEM_ADMIN") {
          return { success: true, data: event };
        }

        const authorizedDeptIds = await this.getAuthorizedDepartmentIdsForActor(actor);
        if (event.departmentId && authorizedDeptIds.includes(event.departmentId)) {
          return { success: true, data: event };
        }

        return {
          success: false,
          error: "Access denied. You are not authorized to view this department event.",
          code: "FORBIDDEN",
        };
      }

      return { success: true, data: event };
    } catch (error: unknown) {
      console.error("[CalendarService.getEventByIdForActor Error]", error);
      return { success: false, error: "Failed to retrieve calendar event.", code: "SERVICE_ERROR" };
    }
  }

  /**
   * Creates a new academic event.
   */
  static async createEvent(
    actor: CalendarActor,
    input: CreateAcademicEventDTO
  ): Promise<Result<AcademicEventWithRelations>> {
    try {
      if (actor.role !== "SYSTEM_ADMIN" && actor.role !== "ACADEMIC_ADMIN") {
        return {
          success: false,
          error: "Access denied. Only administrators can create academic calendar events.",
          code: "FORBIDDEN",
        };
      }

      if (!input.title || input.title.trim().length < 3) {
        return { success: false, error: "Event title must be at least 3 characters.", code: "INVALID_TITLE" };
      }

      if (!VALID_EVENT_TYPES.has(input.eventType)) {
        return { success: false, error: `Invalid event type: '${input.eventType}'.`, code: "INVALID_EVENT_TYPE" };
      }

      const audienceRes = this.validateAudienceAndDepartment(input.targetAudience, input.departmentId);
      if (!audienceRes.success || !audienceRes.data) {
        return { success: false, error: audienceRes.error, code: audienceRes.code };
      }

      if (audienceRes.data.departmentId) {
        const deptExists = await prisma.department.findUnique({ where: { id: audienceRes.data.departmentId } });
        if (!deptExists) {
          return { success: false, error: "Referenced department does not exist.", code: "DEPARTMENT_NOT_FOUND" };
        }
      }

      const dateRes = this.validateAndNormalizeDates(input.startDate, input.endDate, Boolean(input.isAllDay));
      if (!dateRes.success || !dateRes.data) {
        return { success: false, error: dateRes.error, code: dateRes.code };
      }

      let resolvedAcademicYearId = input.academicYearId;
      if (!resolvedAcademicYearId) {
        const activeYear = (await prisma.academicYear.findFirst({
          where: { isCurrent: true },
        })) || (await prisma.academicYear.findFirst({
          orderBy: { startDate: "desc" },
        }));
        if (activeYear) {
          resolvedAcademicYearId = activeYear.id;
        } else {
          return { success: false, error: "No active academic year found in institution.", code: "NO_ACADEMIC_YEAR" };
        }
      }

      const createRes = await CalendarRepository.createEvent(
        {
          academicYearId: resolvedAcademicYearId,
          academicTermId: input.academicTermId,
          departmentId: audienceRes.data.departmentId,
          targetAudience: audienceRes.data.targetAudience,
          eventType: input.eventType,
          title: input.title,
          description: input.description,
          location: input.location,
          startDate: dateRes.data.startDate,
          endDate: dateRes.data.endDate,
          isAllDay: Boolean(input.isAllDay),
          status: input.status || "PUBLISHED",
        },
        actor.id
      );

      if (!createRes.success || !createRes.data) {
        return { success: false, error: createRes.error, code: createRes.code };
      }

      const fullEvent = await CalendarRepository.findById(createRes.data.id);
      if (!fullEvent.success || !fullEvent.data) {
        return { success: false, error: "Created event could not be retrieved.", code: "NOT_FOUND" };
      }

      return { success: true, data: fullEvent.data };
    } catch (error: unknown) {
      console.error("[CalendarService.createEvent Error]", error);
      return { success: false, error: "Failed to create academic event.", code: "CREATE_ERROR" };
    }
  }

  /**
   * Updates an existing academic event.
   */
  static async updateEvent(
    actor: CalendarActor,
    id: string,
    input: UpdateAcademicEventDTO
  ): Promise<Result<AcademicEventWithRelations>> {
    try {
      if (actor.role !== "SYSTEM_ADMIN" && actor.role !== "ACADEMIC_ADMIN") {
        return { success: false, error: "Access denied. Only administrators can update calendar events.", code: "FORBIDDEN" };
      }

      const existingRes = await CalendarRepository.findById(id);
      if (!existingRes.success || !existingRes.data) {
        return { success: false, error: "Event not found.", code: "NOT_FOUND" };
      }

      const existing = existingRes.data;
      if (existing.status === "ARCHIVED") {
        return { success: false, error: "Archived events cannot be modified.", code: "EVENT_ARCHIVED" };
      }

      if (input.eventType !== undefined && !VALID_EVENT_TYPES.has(input.eventType)) {
        return { success: false, error: `Invalid event type: '${input.eventType}'.`, code: "INVALID_EVENT_TYPE" };
      }

      let audience = existing.targetAudience as TargetAudience;
      let departmentId = existing.departmentId;

      if (input.targetAudience !== undefined || input.departmentId !== undefined) {
        const targetAud = input.targetAudience || existing.targetAudience;
        const targetDept = input.departmentId !== undefined ? input.departmentId : existing.departmentId;
        const audienceRes = this.validateAudienceAndDepartment(targetAud, targetDept);
        if (!audienceRes.success || !audienceRes.data) {
          return { success: false, error: audienceRes.error, code: audienceRes.code };
        }
        if (audienceRes.data.departmentId) {
          const deptExists = await prisma.department.findUnique({ where: { id: audienceRes.data.departmentId } });
          if (!deptExists) {
            return { success: false, error: "Referenced department does not exist.", code: "DEPARTMENT_NOT_FOUND" };
          }
        }
        audience = audienceRes.data.targetAudience;
        departmentId = audienceRes.data.departmentId;
      }

      let start = existing.startDate;
      let end = existing.endDate;
      const allDay = input.isAllDay !== undefined ? input.isAllDay : existing.isAllDay;

      // Only re-evaluate dates if dates or isAllDay actually changed
      const datesOrAllDayChanged =
        input.startDate !== undefined ||
        input.endDate !== undefined ||
        (input.isAllDay !== undefined && input.isAllDay !== existing.isAllDay);

      if (datesOrAllDayChanged) {
        const startInput = input.startDate !== undefined ? input.startDate : existing.startDate;

        let endInput: Date | string;
        if (input.endDate !== undefined) {
          endInput = input.endDate;
        } else if (existing.isAllDay && allDay) {
          // Fallback to existing inclusive end date: subtract 1 calendar day from persisted exclusive end
          endInput = this.subtractDaysIST(existing.endDate, 1);
        } else {
          endInput = existing.endDate;
        }

        const dateRes = this.validateAndNormalizeDates(startInput, endInput, allDay);
        if (!dateRes.success || !dateRes.data) {
          return { success: false, error: dateRes.error, code: dateRes.code };
        }
        start = dateRes.data.startDate;
        end = dateRes.data.endDate;
      }

      const updateRes = await CalendarRepository.updateEvent(
        id,
        {
          academicYearId: input.academicYearId,
          academicTermId: input.academicTermId,
          departmentId,
          targetAudience: audience,
          eventType: input.eventType,
          title: input.title,
          description: input.description,
          location: input.location,
          startDate: start,
          endDate: end,
          isAllDay: allDay,
          status: input.status,
        },
        actor.id
      );

      if (!updateRes.success || !updateRes.data) {
        return { success: false, error: updateRes.error, code: updateRes.code };
      }

      const fullEvent = await CalendarRepository.findById(id);
      return { success: true, data: fullEvent.data! };
    } catch (error: unknown) {
      console.error("[CalendarService.updateEvent Error]", error);
      return { success: false, error: "Failed to update academic event.", code: "UPDATE_ERROR" };
    }
  }

  /**
   * Cancels an event with mandatory justification note.
   */
  static async cancelEvent(
    actor: CalendarActor,
    id: string,
    reason: string
  ): Promise<Result<AcademicEventWithRelations>> {
    try {
      if (actor.role !== "SYSTEM_ADMIN" && actor.role !== "ACADEMIC_ADMIN") {
        return { success: false, error: "Access denied. Only administrators can cancel events.", code: "FORBIDDEN" };
      }

      if (!reason || reason.trim().length < 5) {
        return {
          success: false,
          error: "Cancellation reason is required and must be at least 5 characters.",
          code: "REASON_REQUIRED",
        };
      }

      const existingRes = await CalendarRepository.findById(id);
      if (!existingRes.success || !existingRes.data) {
        return { success: false, error: "Event not found.", code: "NOT_FOUND" };
      }

      if (existingRes.data.status === "ARCHIVED") {
        return { success: false, error: "Archived events cannot be cancelled.", code: "EVENT_ARCHIVED" };
      }

      if (existingRes.data.status === "CANCELLED") {
        return { success: false, error: "Event is already cancelled.", code: "ALREADY_CANCELLED" };
      }

      const cancelRes = await CalendarRepository.cancelEvent(id, reason.trim(), actor.id);
      if (!cancelRes.success) {
        return { success: false, error: cancelRes.error, code: cancelRes.code };
      }

      const fullEvent = await CalendarRepository.findById(id);
      return { success: true, data: fullEvent.data! };
    } catch (error: unknown) {
      console.error("[CalendarService.cancelEvent Error]", error);
      return { success: false, error: "Failed to cancel event.", code: "CANCEL_ERROR" };
    }
  }

  /**
   * Direct permanent deletion (strictly restricted to Principal SYSTEM_ADMIN).
   */
  static async deleteEventDirect(
    actor: CalendarActor,
    id: string
  ): Promise<Result<boolean>> {
    try {
      if (actor.role !== "SYSTEM_ADMIN") {
        return {
          success: false,
          error: "Access denied. Only the Principal (SYSTEM_ADMIN) can permanently delete calendar events. HODs must submit a deletion request or cancel the event.",
          code: "FORBIDDEN_INSUFFICIENT_ROLE",
        };
      }

      const existingRes = await CalendarRepository.findById(id);
      if (!existingRes.success || !existingRes.data) {
        return { success: false, error: "Event not found.", code: "NOT_FOUND" };
      }

      const event = existingRes.data;
      if (event.status === "PUBLISHED" && new Date(event.startDate).getTime() < Date.now()) {
        return {
          success: false,
          error: "Published calendar events that have already occurred are preserved as institutional history.",
          code: "RETENTION_BLOCKED",
        };
      }

      return await CalendarRepository.deleteEvent(id);
    } catch (error: unknown) {
      console.error("[CalendarService.deleteEventDirect Error]", error);
      return { success: false, error: "Failed to delete event.", code: "DELETE_ERROR" };
    }
  }
}
