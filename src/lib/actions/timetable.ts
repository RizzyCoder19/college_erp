"use server";

import {
  TimetableRepository,
  CreateTimetableEntryDTO,
  UpdateTimetableEntryDTO,
  TimetableFilter,
} from "@/lib/dal/timetableRepository";
import { requireAuth, requirePermission } from "@/lib/auth/guards";
import { Result } from "@/lib/dal/types";
import prisma from "@/lib/db";
import { getProgrammeScope, requireScopedAcademicEntity, scopeDenied } from "@/lib/auth/programmeScope";

export async function getTimetableAction(filter: TimetableFilter = {}): Promise<Result<unknown[]>> {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) return guard as Result<never>;
  const user = guard.data;
  if (user.role === "FACULTY_MEMBER") {
    if (!user.staffId) return scopeDenied();
    filter = { ...filter, staffId: user.staffId };
  }
  if (user.role === "STUDENT_VIEWER") {
    if (!user.studentId) return scopeDenied();
    const placements = await prisma.enrolment.findMany({ where: { studentId: user.studentId, status: "ENROLLED",
      academicYear: { isCurrent: true, status: "ACTIVE" } }, select: { semesterId: true, divisionId: true, academicYearId: true }, take: 2 });
    if (placements.length !== 1) return scopeDenied();
    const p = placements[0];
    if ((filter.semesterId && filter.semesterId !== p.semesterId) || (filter.divisionId && filter.divisionId !== p.divisionId) ||
      (filter.academicYearId && filter.academicYearId !== p.academicYearId)) return scopeDenied();
    filter = { ...filter, semesterId: p.semesterId, divisionId: p.divisionId, academicYearId: p.academicYearId };
  }
  const scope = await getProgrammeScope(user);
  if (!scope.success) return scopeDenied();
  return TimetableRepository.getTimetable(filter, scope.data ?? undefined);
}

export async function createTimetableEntryAction(dto: CreateTimetableEntryDTO): Promise<Result<unknown>> {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (!(await requireScopedAcademicEntity(guard.data, "Semester", dto.semesterId)).success ||
    !(await requireScopedAcademicEntity(guard.data, "Subject", dto.subjectId)).success) return scopeDenied();
  return TimetableRepository.createTimetableEntry(dto);
}

export async function updateTimetableEntryAction(id: string, dto: UpdateTimetableEntryDTO): Promise<Result<unknown>> {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (!(await requireTimetableScope(guard.data, id)).success ||
    (dto.semesterId && !(await requireScopedAcademicEntity(guard.data, "Semester", dto.semesterId)).success) ||
    (dto.subjectId && !(await requireScopedAcademicEntity(guard.data, "Subject", dto.subjectId)).success)) return scopeDenied();
  return TimetableRepository.updateTimetableEntry(id, dto);
}

export async function cancelTimetableEntryAction(id: string): Promise<Result<{ id: string; status: string }>> {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (!(await requireTimetableScope(guard.data, id)).success) return scopeDenied();
  return TimetableRepository.cancelTimetableEntry(id);
}

async function requireTimetableScope(user: { role: string }, id: string) {
  const scope = await getProgrammeScope(user);
  if (!scope.success) return scopeDenied();
  if (!scope.data) return { success: true };
  const row = await prisma.timetableEntry.findUnique({ where: { id }, select: { semesterId: true } });
  return row ? requireScopedAcademicEntity(user, "Semester", row.semesterId) : scopeDenied();
}
