import prisma from "@/lib/db";
import type { AuthenticatedUser } from "@/lib/auth/session";
import type { Result } from "@/lib/dal/types";
import type { Prisma } from "@prisma/client";

// Provisional development scope. Institutional approval is still pending.
export const HOD_PROGRAMME_CODES = ["ADM", "TC", "BSCDS-AI", "BSCIT", "BSCCS"] as const;

export interface ProgrammeScope {
  programmeIds: string[];
  studentIds: string[];
}

export function scopeDenied(): Result<never> {
  return { success: false, error: "Access denied for the requested academic scope.", code: "FORBIDDEN" };
}

/** Resolve current persisted placements before applying any client filters. */
export async function getProgrammeScope(user: Pick<AuthenticatedUser, "role">): Promise<Result<ProgrammeScope | null>> {
  if (user.role !== "ACADEMIC_ADMIN") return { success: true, data: null };
  const years = await prisma.academicYear.findMany({ where: { isCurrent: true, status: "ACTIVE" }, select: { id: true }, take: 2 });
  if (years.length !== 1) return scopeDenied();
  const programmes = await prisma.programme.findMany({
    where: { code: { in: [...HOD_PROGRAMME_CODES] } }, select: { id: true },
  });
  const programmeIds = programmes.map(p => p.id);
  const placements = await prisma.enrolment.findMany({
    where: { academicYearId: years[0].id, status: "ENROLLED" },
    select: { studentId: true, programmeId: true, semester: { select: { programmeId: true } },
      division: { select: { semesterId: true } }, semesterId: true },
  });
  const byStudent = new Map<string, typeof placements>();
  for (const p of placements) byStudent.set(p.studentId, [...(byStudent.get(p.studentId) || []), p]);
  const studentIds = [...byStudent.entries()].filter(([, rows]) => {
    const p = rows[0];
    return rows.length === 1 && programmeIds.includes(p.programmeId) &&
      p.semester.programmeId === p.programmeId && p.division.semesterId === p.semesterId;
  }).map(([id]) => id);
  return { success: true, data: { programmeIds, studentIds } };
}

export async function requireScopedStudent(user: Pick<AuthenticatedUser, "role">, identifier: string): Promise<Result<string>> {
  const scope = await getProgrammeScope(user);
  if (!scope.success) return scope as Result<never>;
  const rows = await prisma.student.findMany({
    where: { OR: [{ id: identifier }, { prn: identifier }, { rollNumber: identifier }] },
    select: { id: true }, take: 2,
  });
  if (rows.length !== 1 || (scope.data && !scope.data.studentIds.includes(rows[0].id))) return scopeDenied();
  return { success: true, data: rows[0].id };
}

export async function requireScopedProgramme(user: Pick<AuthenticatedUser, "role">, programmeId: string): Promise<Result<true>> {
  const scope = await getProgrammeScope(user);
  if (!scope.success) return scope as Result<never>;
  if (scope.data && !scope.data.programmeIds.includes(programmeId)) return scopeDenied();
  if (!(await prisma.programme.findUnique({ where: { id: programmeId }, select: { id: true } }))) return scopeDenied();
  return { success: true, data: true };
}

export function scopedStudentWhere(scope: ProgrammeScope): Prisma.StudentWhereInput {
  return { id: { in: scope.studentIds } };
}

export function scopeEnrolmentWhere(scope: ProgrammeScope): Prisma.EnrolmentWhereInput {
  return { studentId: { in: scope.studentIds }, programmeId: { in: scope.programmeIds },
    semester: { programmeId: { in: scope.programmeIds } },
    division: { semester: { programmeId: { in: scope.programmeIds } } } };
}

export function scopedInvoiceWhere(scope: ProgrammeScope): Prisma.StudentFeeInvoiceWhereInput {
  return { studentId: { in: scope.studentIds }, feeStructure: { programmeId: { in: scope.programmeIds } },
    enrolment: { programmeId: { in: scope.programmeIds } } };
}

export async function requireScopedInvoice(user: Pick<AuthenticatedUser, "role">, id: string): Promise<Result<true>> {
  const scope = await getProgrammeScope(user);
  if (!scope.success) return scopeDenied();
  if (!scope.data) return { success: true, data: true };
  const invoice = await prisma.studentFeeInvoice.findFirst({
    where: { AND: [{ id }, scopedInvoiceWhere(scope.data)] }, select: { id: true },
  });
  return invoice ? { success: true, data: true } : scopeDenied();
}

export async function requireScopedSemester(user: Pick<AuthenticatedUser, "role">, id: string): Promise<Result<true>> {
  const scope = await getProgrammeScope(user);
  if (!scope.success) return scopeDenied();
  if (!scope.data) return { success: true, data: true };
  const semester = await prisma.semester.findFirst({
    where: { id, programmeId: { in: scope.data.programmeIds } }, select: { id: true },
  });
  return semester ? { success: true, data: true } : scopeDenied();
}

export async function requireScopedSession(user: Pick<AuthenticatedUser, "role">, id: string): Promise<Result<true>> {
  const scope = await getProgrammeScope(user);
  if (!scope.success) return scopeDenied();
  if (!scope.data) return { success: true, data: true };
  const session = await prisma.attendanceSession.findFirst({
    where: { id, semester: { programmeId: { in: scope.data.programmeIds } },
      subject: { semester: { programmeId: { in: scope.data.programmeIds } } } }, select: { id: true },
  });
  return session ? { success: true, data: true } : scopeDenied();
}

export async function requireScopedComponent(user: Pick<AuthenticatedUser, "role">, componentId: string, divisionId?: string): Promise<Result<true>> {
  const scope = await getProgrammeScope(user);
  if (!scope.success) return scopeDenied();
  if (!scope.data) return { success: true, data: true };
  const component = await prisma.assessmentComponent.findFirst({
    where: { id: componentId, subject: { semester: { programmeId: { in: scope.data.programmeIds } } } },
    select: { subject: { select: { semesterId: true } } },
  });
  if (!component) return scopeDenied();
  if (divisionId) {
    const division = await prisma.division.findFirst({ where: { id: divisionId, semesterId: component.subject.semesterId }, select: { id: true } });
    if (!division) return scopeDenied();
  }
  return { success: true, data: true };
}

export async function requireScopedExamSession(user: Pick<AuthenticatedUser, "role">, id: string): Promise<Result<true>> {
  const scope = await getProgrammeScope(user);
  if (!scope.success) return scopeDenied();
  if (!scope.data) return { success: true, data: true };
  const session = await prisma.examSession.findUnique({ where: { id }, select: {
    assessmentComponents: { select: { subject: { select: { semester: { select: { programmeId: true } } } } } },
    examResultSummaries: { select: { semester: { select: { programmeId: true } } } },
  } });
  if (!session || !session.assessmentComponents.length ||
    session.assessmentComponents.some(c => !scope.data!.programmeIds.includes(c.subject.semester.programmeId)) ||
    session.examResultSummaries.some(r => !scope.data!.programmeIds.includes(r.semester.programmeId))) return scopeDenied();
  return { success: true, data: true };
}

export async function requireScopedAcademicEntity(user: Pick<AuthenticatedUser, "role">, kind: string, id: string): Promise<Result<true>> {
  const scope = await getProgrammeScope(user);
  if (!scope.success) return scopeDenied();
  if (!scope.data) return { success: true, data: true };
  const ids = scope.data.programmeIds;
  let found: { id: string } | null = null;
  if (kind === "Programme") return ids.includes(id) ? { success: true, data: true } : scopeDenied();
  else if (kind === "Semester") return requireScopedSemester(user, id);
  else if (kind === "Subject") found = await prisma.subject.findFirst({ where: { id, semester: { programmeId: { in: ids } } }, select: { id: true } });
  else if (kind === "Division") found = await prisma.division.findFirst({ where: { id, semester: { programmeId: { in: ids } } }, select: { id: true } });
  return found ? { success: true, data: true } : scopeDenied();
}
