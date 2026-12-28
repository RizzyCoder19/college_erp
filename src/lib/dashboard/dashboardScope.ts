import type { Prisma } from "@prisma/client";
import type { AuthenticatedUser } from "@/lib/auth/session";
import prisma from "@/lib/db";
import { getProgrammeScope, scopeEnrolmentWhere, scopedInvoiceWhere, scopedStudentWhere, type ProgrammeScope } from "@/lib/auth/programmeScope";

export interface DashboardScopeFilters {
  scope: ProgrammeScope | null;
  student: Prisma.StudentWhereInput | undefined;
  programme: Prisma.ProgrammeWhereInput | undefined;
  division: Prisma.DivisionWhereInput | undefined;
  staff: Prisma.StaffWhereInput | undefined;
  enrolmentScope: Prisma.EnrolmentWhereInput | undefined;
  enrolment: Prisma.EnrolmentWhereInput | undefined;
  invoice: Prisma.StudentFeeInvoiceWhereInput | undefined;
  receipt: Prisma.FeeReceiptWhereInput | undefined;
  submission: Prisma.AssessmentDivisionSubmissionWhereInput | undefined;
  result: Prisma.ExamResultSummaryWhereInput | undefined;
  examSession: Prisma.ExamSessionWhereInput | undefined;
  attendanceSession: Prisma.AttendanceSessionWhereInput | undefined;
  attendanceRecord: Prisma.AttendanceRecordWhereInput | undefined;
  notice: Prisma.InstitutionalNoticeWhereInput | undefined;
  deletionRequest: Prisma.InstitutionalDeletionRequestWhereInput | undefined;
  departments: Prisma.DepartmentWhereInput | undefined;
}

/** Resolve dashboard data boundaries from the same persisted server-side scope used by student access. */
export async function getDashboardScopeFilters(
  user: Pick<AuthenticatedUser, "role">,
  academicYearId?: string,
): Promise<{ success: true; data: DashboardScopeFilters } | { success: false; error: string; code?: string }> {
  const resolved = await getProgrammeScope(user);
  if (!resolved.success) return { success: false, error: resolved.error ?? "Dashboard access scope is unavailable.", code: resolved.code };
  const scope = resolved.data;
  if (!scope) {
    return {
      success: true,
      data: {
        scope: null,
        student: undefined,
        programme: undefined,
        division: undefined,
        staff: undefined,
        enrolmentScope: undefined,
        enrolment: academicYearId ? { academicYearId } : undefined,
        invoice: undefined,
        receipt: undefined,
        submission: academicYearId ? { component: { examSession: { academicYearId } } } : undefined,
        result: academicYearId ? { examSession: { academicYearId } } : undefined,
        examSession: academicYearId ? { academicYearId } : undefined,
        attendanceSession: { status: "FINALIZED", ...(academicYearId ? { academicYearId } : {}) },
        attendanceRecord: { session: { status: "FINALIZED", ...(academicYearId ? { academicYearId } : {}) } },
        notice: { status: "PUBLISHED" },
        deletionRequest: { status: "PENDING" },
        departments: undefined,
      },
    };
  }

  const programmeIds = { in: scope.programmeIds };
  const studentIds = { in: scope.studentIds };
  const academicYear = academicYearId ? { academicYearId } : {};
  const enrolment = scopeEnrolmentWhere(scope);
  const invoice = scopedInvoiceWhere(scope);
  const programmeNoticeAudience: Prisma.InstitutionalNoticeWhereInput = {
    targetAudience: "PROGRAMME_SCOPED",
    programmeId: programmeIds,
  };
  const departmentRows = await prisma.programme.findMany({ where: { id: programmeIds }, select: { departmentId: true } });
  const departmentIds = [...new Set(departmentRows.map(row => row.departmentId))];

  return {
    success: true,
    data: {
      scope,
      student: scopedStudentWhere(scope),
      programme: { id: programmeIds },
      division: { semester: { programmeId: programmeIds } },
      staff: {
        teachingAssignments: {
          some: {
            ...(academicYearId ? { academicYearId } : {}),
            division: { semester: { programmeId: programmeIds } },
          },
        },
      },
      enrolmentScope: enrolment,
      enrolment: { AND: [enrolment, academicYear] },
      invoice,
      receipt: { invoice },
      submission: {
        component: {
          ...(academicYearId ? { examSession: { academicYearId } } : {}),
          subject: { semester: { programmeId: programmeIds } },
        },
      },
      result: {
        studentId: studentIds,
        semester: { programmeId: programmeIds },
        ...(academicYearId ? { examSession: { academicYearId } } : {}),
      },
      examSession: {
        ...(academicYearId ? { academicYearId } : {}),
        OR: [
          { assessmentComponents: { some: { subject: { semester: { programmeId: programmeIds } } } } },
          { examResultSummaries: { some: { semester: { programmeId: programmeIds }, studentId: studentIds } } },
        ],
      },
      attendanceSession: {
        status: "FINALIZED",
        ...(academicYearId ? { academicYearId } : {}),
        semester: { programmeId: programmeIds },
      },
      attendanceRecord: {
        session: {
          status: "FINALIZED",
          ...(academicYearId ? { academicYearId } : {}),
          semester: { programmeId: programmeIds },
        },
        studentId: studentIds,
      },
      notice: {
        status: "PUBLISHED",
        OR: [
          { targetAudience: { in: ["CAMPUS_WIDE", "STUDENTS_ONLY", "FACULTY_ONLY"] } },
          programmeNoticeAudience,
          ...(departmentIds.length ? [{ targetAudience: "DEPARTMENT_SCOPED", departmentId: { in: departmentIds } }] : []),
        ],
      },
      deletionRequest: { status: "PENDING", entityType: "STUDENT", targetRecordId: studentIds },
      departments: { id: { in: departmentIds } },
    },
  };
}
