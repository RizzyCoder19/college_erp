"use server";

import { requireAuth } from "@/lib/auth/guards";
import { Result } from "@/lib/dal/types";
import {
  CalendarService,
} from "@/lib/services/calendarService";
import {
  AcademicEventWithRelations,
  CreateAcademicEventDTO,
  UpdateAcademicEventDTO,
  EventType,
} from "@/lib/dal/calendarRepository";

export interface GetCalendarEventsOptions {
  windowStart: string | Date;
  windowEnd: string | Date;
  academicYearId?: string;
  academicTermId?: string;
  departmentId?: string;
  eventType?: EventType;
}

/**
 * Retrieves academic calendar events for the active authenticated user.
 * Audience scoping and status filtering are enforced strictly server-side.
 */
export async function getCalendarEventsAction(
  options: GetCalendarEventsOptions
): Promise<Result<AcademicEventWithRelations[]>> {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) {
    return auth as Result<never>;
  }

  return CalendarService.getEventsForActor(auth.data, options);
}

/**
 * Retrieves a single calendar event by ID for the active authenticated user.
 * Strictly verifies audience and status permissions server-side.
 */
export async function getCalendarEventByIdAction(
  id: string
): Promise<Result<AcademicEventWithRelations>> {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) {
    return auth as Result<never>;
  }

  return CalendarService.getEventByIdForActor(auth.data, id);
}

/**
 * Creates a new academic calendar event.
 * Restricted to Principal (SYSTEM_ADMIN) and HODs (ACADEMIC_ADMIN).
 */
export async function createCalendarEventAction(
  input: CreateAcademicEventDTO
): Promise<Result<AcademicEventWithRelations>> {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) {
    return auth as Result<never>;
  }

  return CalendarService.createEvent(auth.data, input);
}

/**
 * Updates an existing academic calendar event.
 * Restricted to Principal (SYSTEM_ADMIN) and HODs (ACADEMIC_ADMIN).
 */
export async function updateCalendarEventAction(
  id: string,
  input: UpdateAcademicEventDTO
): Promise<Result<AcademicEventWithRelations>> {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) {
    return auth as Result<never>;
  }

  return CalendarService.updateEvent(auth.data, id, input);
}

/**
 * Cancels a calendar event with mandatory justification note.
 * Retains full audit history and attribution.
 */
export async function cancelCalendarEventAction(
  id: string,
  reason: string
): Promise<Result<AcademicEventWithRelations>> {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) {
    return auth as Result<never>;
  }

  return CalendarService.cancelEvent(auth.data, id, reason);
}

/**
 * Permanently deletes a calendar event.
 * Strictly restricted to Principal (SYSTEM_ADMIN).
 * HODs must submit an InstitutionalDeletionRequest.
 */
export async function deleteCalendarEventAction(
  id: string
): Promise<Result<boolean>> {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) {
    return auth as Result<never>;
  }

  return CalendarService.deleteEventDirect(auth.data, id);
}
