import prisma from "@/lib/db";
import { Prisma } from "@prisma/client";
import { Result } from "./types";
import { fromPaise, sumPaise, toPaise } from "@/lib/utils/money";
import { scopedInvoiceWhere, type ProgrammeScope } from "@/lib/auth/programmeScope";

export interface ReportFilterOptions {
  academicYears: Array<{ id: string; code: string; name: string; isCurrent: boolean }>;
  programmes: Array<{ id: string; code: string; name: string }>;
  semesters: Array<{ id: string; semesterNumber: number; programmeId: string }>;
  divisions: Array<{ id: string; name: string; semesterId: string }>;
  examSessions: Array<{ id: string; sessionCode: string; name: string }>;
}

export interface ReportFilterParams {
  academicYearId?: string;
  programmeId?: string;
  semesterId?: string;
  divisionId?: string;
  examSessionId?: string;
}

export interface ReportAssignedPair {
  subjectId: string;
  divisionId: string | null;
  semesterId: string;
  programmeId: string;
}

export interface ReportAccessScope {
  mode: "INSTITUTION_WIDE" | "FACULTY_SCOPED" | "STUDENT_SELF" | "PROGRAMME_SCOPED";
  programmeScope?: ProgrammeScope;
  staffId?: string;
  studentId?: string;
  assignedPairs?: ReportAssignedPair[];
  assignedDivisionIds?: string[];
  assignedSemesterIds?: string[];
  assignedProgrammeIds?: string[];
  assignedSubjectIds?: string[];
}

export interface AttendanceSummaryItem {
  programmeCode: string;
  programmeName: string;
  semesterNumber: number;
  divisionName: string;
  subjectCode: string;
  subjectTitle: string;
  facultyName: string;
  totalSessions: number;
  totalMarksCount: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  excusedCount: number;
  averageAttendanceRate: number;
}

export interface StudentAttendanceRegisterItem {
  studentId: string;
  rollNumber: string;
  prn: string;
  fullName: string;
  programmeCode: string;
  semesterNumber: number;
  divisionName: string;
  totalSessionsHeld: number;
  sessionsAttended: number; // Present + Late
  sessionsAbsent: number;
  sessionsExcused: number;
  attendancePercentage: number;
  isEligibleForExams: boolean; // Reference benchmark threshold (>= 75.0%, subject to programme/regulatory verification)
}

export interface ExamResultReportItem {
  resultId: string;
  sessionCode: string;
  sessionName: string;
  rollNumber: string;
  prn: string;
  studentName: string;
  programmeCode: string;
  semesterNumber: number;
  totalMaxMarks: number;
  totalMarksObtained: number | null;
  percentage: number | null;
  sgpa: number | null;
  letterGrade: string | null;
  resultStatus: string;
  approvalStatus: string;
  publishedAt: Date | null;
}

export interface FinanceCollectionReportItem {
  invoiceId: string;
  invoiceNumber: string;
  rollNumber: string;
  studentName: string;
  programmeCode: string;
  totalDemand: number;
  totalPaid: number;
  outstandingBalance: number;
  status: string;
  dueDate: Date;
  receiptCount: number;
  lastPaymentDate: Date | null;
}

export interface DefaulterReportItem {
  studentId: string;
  rollNumber: string;
  fullName: string;
  programmeCode: string;
  semesterNumber?: number;
  totalDemand: number;
  totalPaid: number;
  outstandingBalance: number;
  status: string;
  guardianName?: string | null;
  guardianPhone?: string | null;
}

export interface PaymentMethodDistributionItem {
  paymentMethod: string;
  receiptCount: number;
  totalCollected: number;
}

export interface FinanceCollectionReportData {
  summary: {
    totalDemand: number;
    totalPaid: number;
    outstanding: number;
    collectionRate: number;
    invoiceCount: number;
    paymentMethodDistribution: PaymentMethodDistributionItem[];
  };
  items: FinanceCollectionReportItem[];
}

export interface ProgrammeEnrolmentReportItem {
  programmeId: string;
  code: string;
  name: string;
  degreeLevel: string;
  durationYears: number;
  totalSemesters: number;
  totalEnrolled: number;
  activeEnrolments: number;
  maleCount: number;
  femaleCount: number;
  otherCount: number;
}

export interface FacultyWorkloadReportItem {
  staffId: string;
  employeeId: string;
  fullName: string;
  departmentName: string;
  designation: string;
  assignmentCount: number;
  totalWeeklyHours: number;
  assignments: Array<{
    assignmentId: string;
    academicYearCode: string | null;
    programmeCode: string;
    semesterNumber: number;
    subjectCode: string;
    subjectTitle: string;
    divisionName: string | null;
    weeklyHours: number;
  }>;
}

export interface FacultyWorkloadReportData {
  status: "OK";
  totalStaff: number;
  totalAssignments: number;
  totalWeeklyHours: number;
  items: FacultyWorkloadReportItem[];
}

export interface PlacementSummaryReportData {
  status: "OK";
  counts: {
    employers: number;
    drives: number;
    applications: number;
  };
  applicationsByStatus: Record<string, number>;
  drives: Array<{
    driveId: string;
    title: string;
    employerName: string;
    status: string;
    applicationCount: number;
  }>;
}

export class ReportsRepository {
  /**
   * Retrieves filter options populated from genuine database records.
   */
  static async getFilterOptions(scope?: ProgrammeScope): Promise<Result<ReportFilterOptions>> {
    try {
      const [academicYears, programmes, semesters, divisions, examSessions] = await Promise.all([
        prisma.academicYear.findMany({
          orderBy: { startDate: "desc" },
          select: { id: true, code: true, name: true, isCurrent: true },
        }),
        prisma.programme.findMany({
          ...(scope ? { where: { id: { in: scope.programmeIds } } } : {}),
          orderBy: { code: "asc" },
          select: { id: true, code: true, name: true },
        }),
        prisma.semester.findMany({
          ...(scope ? { where: { programmeId: { in: scope.programmeIds } } } : {}),
          orderBy: [{ programmeId: "asc" }, { semesterNumber: "asc" }],
          select: { id: true, semesterNumber: true, programmeId: true },
        }),
        prisma.division.findMany({
          ...(scope ? { where: { semester: { programmeId: { in: scope.programmeIds } } } } : {}),
          orderBy: { name: "asc" },
          select: { id: true, name: true, semesterId: true },
        }),
        prisma.examSession.findMany({
          orderBy: { startDate: "desc" },
          select: { id: true, sessionCode: true, name: true },
        }),
      ]);

      return {
        success: true,
        data: {
          academicYears,
          programmes,
          semesters,
          divisions,
          examSessions,
        },
      };
    } catch (error: unknown) {
      console.error("[ReportsRepository.getFilterOptions Error]:", error);
      return {
        success: false,
        error: "Failed to load report filter options from database.",
        code: "DATABASE_ERROR",
      };
    }
  }

  /**
   * Generates Attendance Summary grouped by subject, cohort, and semester.
   * Enforces server-derived access scope so faculty and students never see out-of-scope records.
   */
  static async getAttendanceSummaryReport(
    filters: ReportFilterParams = {},
    scope: ReportAccessScope = { mode: "INSTITUTION_WIDE" }
  ): Promise<Result<AttendanceSummaryItem[]>> {
    try {
      const whereSession: Prisma.AttendanceSessionWhereInput = {
        status: "FINALIZED",
      };
      if (scope.programmeScope) whereSession.AND = [{ semester: { programmeId: { in: scope.programmeScope.programmeIds } } }];
      if (filters.academicYearId && filters.academicYearId !== "all") {
        whereSession.academicYearId = filters.academicYearId;
      }
      if (filters.semesterId && filters.semesterId !== "all") {
        whereSession.semesterId = filters.semesterId;
      }
      if (filters.divisionId && filters.divisionId !== "all") {
        whereSession.divisionId = filters.divisionId;
      }

      if (scope.mode === "FACULTY_SCOPED") {
        const pairs = scope.assignedPairs || [];
        if (pairs.length === 0 && !scope.staffId) {
          return { success: true, data: [] };
        }
        const pairOrConditions: Prisma.AttendanceSessionWhereInput[] = pairs.map((p) =>
          p.divisionId
            ? { subjectId: p.subjectId, divisionId: p.divisionId }
            : { subjectId: p.subjectId }
        );
        if (scope.staffId) {
          pairOrConditions.push({ facultyId: scope.staffId });
        }
        whereSession.OR = pairOrConditions;
      } else if (scope.mode === "STUDENT_SELF") {
        if (!scope.studentId) {
          return { success: true, data: [] };
        }
        whereSession.attendanceRecords = {
          some: { studentId: scope.studentId },
        };
      }

      const sessions = await prisma.attendanceSession.findMany({
        where: whereSession,
        include: {
          subject: true,
          faculty: true,
          semester: { include: { programme: true } },
          division: true,
          attendanceRecords:
            scope.programmeScope
              ? { where: { studentId: { in: scope.programmeScope.studentIds } } }
              : scope.mode === "STUDENT_SELF" && scope.studentId
              ? { where: { studentId: scope.studentId } }
              : true,
        },
        orderBy: { sessionDate: "desc" },
      });

      // Filter by programme if requested
      const filteredSessions = filters.programmeId && filters.programmeId !== "all"
        ? sessions.filter((s) => s.semester.programmeId === filters.programmeId)
        : sessions;

      // Group by subjectId + divisionId
      const groups = new Map<string, AttendanceSummaryItem>();

      for (const sess of filteredSessions) {
        const divisionKey = sess.divisionId || "none";
        const key = `${sess.subjectId}_${divisionKey}`;
        let item = groups.get(key);

        if (!item) {
          item = {
            programmeCode: sess.semester.programme.code,
            programmeName: sess.semester.programme.name,
            semesterNumber: sess.semester.semesterNumber,
            divisionName: sess.division?.name || "Consolidated",
            subjectCode: sess.subject.code,
            subjectTitle: sess.subject.title,
            facultyName: sess.faculty.fullName,
            totalSessions: 0,
            totalMarksCount: 0,
            presentCount: 0,
            absentCount: 0,
            lateCount: 0,
            excusedCount: 0,
            averageAttendanceRate: 0,
          };
          groups.set(key, item);
        }

        item.totalSessions += 1;
        for (const rec of sess.attendanceRecords) {
          item.totalMarksCount += 1;
          if (rec.status === "PRESENT") item.presentCount += 1;
          else if (rec.status === "ABSENT") item.absentCount += 1;
          else if (rec.status === "LATE") item.lateCount += 1;
          else if (rec.status === "EXCUSED") item.excusedCount += 1;
        }
      }

      // Calculate rates aligned with AttendanceRepository.getAttendanceSummary (EXCUSED excluded from denominator)
      const results: AttendanceSummaryItem[] = Array.from(groups.values()).map((item) => {
        const attended = item.presentCount + item.lateCount;
        const eligibleTotal = item.presentCount + item.lateCount + item.absentCount;
        const rate = eligibleTotal > 0 ? (attended / eligibleTotal) * 100 : 0;
        return {
          ...item,
          averageAttendanceRate: Math.round(rate * 10) / 10,
        };
      });

      return { success: true, data: results };
    } catch (error: unknown) {
      console.error("[ReportsRepository.getAttendanceSummaryReport Error]:", error);
      return {
        success: false,
        error: "Failed to generate attendance summary report.",
        code: "DATABASE_ERROR",
      };
    }
  }

  /**
   * Generates Student Attendance Register with 75% University of Mumbai compliance status.
   * Enforces server-derived access scope for faculty cohorts and student self-service.
   */
  static async getStudentAttendanceRegister(
    filters: ReportFilterParams = {},
    scope: ReportAccessScope = { mode: "INSTITUTION_WIDE" }
  ): Promise<Result<StudentAttendanceRegisterItem[]>> {
    try {
      const whereEnrolment: Prisma.EnrolmentWhereInput = {};
      if (filters.academicYearId && filters.academicYearId !== "all") {
        whereEnrolment.academicYearId = filters.academicYearId;
      }
      if (filters.programmeId && filters.programmeId !== "all") {
        whereEnrolment.programmeId = filters.programmeId;
      }
      if (filters.semesterId && filters.semesterId !== "all") {
        whereEnrolment.semesterId = filters.semesterId;
      }
      if (filters.divisionId && filters.divisionId !== "all") {
        whereEnrolment.divisionId = filters.divisionId;
      }

      const whereStudent: Prisma.StudentWhereInput = {
        enrolments: { some: whereEnrolment },
      };
      if (scope.programmeScope) {
        whereStudent.id = { in: scope.programmeScope.studentIds };
        whereEnrolment.programmeId = { in: scope.programmeScope.programmeIds };
      }

      if (scope.mode === "FACULTY_SCOPED") {
        const divIds = scope.assignedDivisionIds || [];
        if (divIds.length === 0) {
          return { success: true, data: [] };
        }
        if (whereEnrolment.divisionId && typeof whereEnrolment.divisionId === "string") {
          if (!divIds.includes(whereEnrolment.divisionId)) {
            return { success: true, data: [] };
          }
        } else {
          whereEnrolment.divisionId = { in: divIds };
        }
      } else if (scope.mode === "STUDENT_SELF") {
        if (!scope.studentId) {
          return { success: true, data: [] };
        }
        whereStudent.id = scope.studentId;
      }

      const students = await prisma.student.findMany({
        where: whereStudent,
        include: {
          enrolments: {
            where: whereEnrolment,
            include: { programme: true, semester: true, division: true },
            take: 1,
            orderBy: { enrolledAt: "desc" },
          },
          attendanceRecords: {
            where: {
              session: {
                status: "FINALIZED",
                ...(scope.programmeScope
                  ? { semester: { programmeId: { in: scope.programmeScope.programmeIds } } }
                  : {}),
              },
            },
            include: { session: true },
          },
        },
        orderBy: { rollNumber: "asc" },
      });

      const register: StudentAttendanceRegisterItem[] = students.map((s) => {
        const activeEnrolment = s.enrolments[0];
        // Scope attendance records to the active enrolment's semester and academic year when available
        let records = activeEnrolment
          ? s.attendanceRecords.filter(
              (r) =>
                r.session.semesterId === activeEnrolment.semesterId &&
                r.session.academicYearId === activeEnrolment.academicYearId
            )
          : s.attendanceRecords;

        if (scope.mode === "FACULTY_SCOPED") {
          const pairs = scope.assignedPairs || [];
          records = records.filter(
            (r) =>
              r.session.facultyId === scope.staffId ||
              pairs.some(
                (p) =>
                  p.subjectId === r.session.subjectId &&
                  (!p.divisionId || p.divisionId === r.session.divisionId)
              )
          );
        }

        const totalHeld = records.length;
        const present = records.filter((r) => r.status === "PRESENT").length;
        const late = records.filter((r) => r.status === "LATE").length;
        const absent = records.filter((r) => r.status === "ABSENT").length;
        const excused = records.filter((r) => r.status === "EXCUSED").length;

        const attended = present + late;
        // Aligned with AttendanceRepository.getAttendanceSummary & getAttendanceSummaryReport:
        // EXCUSED records are excluded from both numerator and denominator.
        const eligibleTotal = present + late + absent;
        const percentage = eligibleTotal > 0 ? Math.round((attended / eligibleTotal) * 1000) / 10 : 0;

        return {
          studentId: s.id,
          rollNumber: s.rollNumber,
          prn: s.prn,
          fullName: s.fullName,
          programmeCode: activeEnrolment?.programme.code || "N/A",
          semesterNumber: activeEnrolment?.semester.semesterNumber || 1,
          divisionName: activeEnrolment?.division?.name || "N/A",
          totalSessionsHeld: totalHeld,
          sessionsAttended: attended,
          sessionsAbsent: absent,
          sessionsExcused: excused,
          attendancePercentage: percentage,
          // Reference benchmark: 75% attendance threshold guideline (subject to institutional/programme regulation verification)
          // Requires at least one eligible (non-EXCUSED) FINALIZED session and meeting 75% threshold
          isEligibleForExams: eligibleTotal > 0 && percentage >= 75.0,
        };
      });

      return { success: true, data: register };
    } catch (error: unknown) {
      console.error("[ReportsRepository.getStudentAttendanceRegister Error]:", error);
      return {
        success: false,
        error: "Failed to generate student attendance register.",
        code: "DATABASE_ERROR",
      };
    }
  }

  /**
   * Generates Examination Marks & Results Report.
   * Enforces published-only visibility and cohort/self scoping for faculty and students.
   */
  static async getExamResultsReport(
    filters: ReportFilterParams = {},
    scope: ReportAccessScope = { mode: "INSTITUTION_WIDE" }
  ): Promise<Result<ExamResultReportItem[]>> {
    try {
      // This report and its CSV represent published results only.
      const where: Prisma.ExamResultSummaryWhereInput = { approvalStatus: "PUBLISHED" };
      if (scope.programmeScope) {
        where.AND = [{ studentId: { in: scope.programmeScope.studentIds } },
          { semester: { programmeId: { in: scope.programmeScope.programmeIds } } }];
      }
      if (filters.academicYearId && filters.academicYearId !== "all") {
        where.examSession = { academicYearId: filters.academicYearId };
      }
      if (filters.examSessionId && filters.examSessionId !== "all") {
        where.examSessionId = filters.examSessionId;
      }
      if (filters.semesterId && filters.semesterId !== "all") {
        where.semesterId = filters.semesterId;
      }

      if (scope.mode === "FACULTY_SCOPED") {
        const divIds = scope.assignedDivisionIds || [];
        const semIds = scope.assignedSemesterIds || [];
        if (divIds.length === 0 || semIds.length === 0) {
          return { success: true, data: [] };
        }
        where.approvalStatus = "PUBLISHED";
        if (where.semesterId && typeof where.semesterId === "string") {
          if (!semIds.includes(where.semesterId)) {
            return { success: true, data: [] };
          }
        } else {
          where.semesterId = { in: semIds };
        }
        const targetDivIds =
          filters.divisionId && filters.divisionId !== "all"
            ? divIds.filter((d) => d === filters.divisionId)
            : divIds;
        if (targetDivIds.length === 0) {
          return { success: true, data: [] };
        }
        where.enrolment = { divisionId: { in: targetDivIds } };
      } else if (scope.mode === "STUDENT_SELF") {
        if (!scope.studentId) {
          return { success: true, data: [] };
        }
        where.studentId = scope.studentId;
        where.approvalStatus = "PUBLISHED";
        if (filters.divisionId && filters.divisionId !== "all") {
          where.enrolment = { divisionId: filters.divisionId };
        }
      } else if (filters.divisionId && filters.divisionId !== "all") {
        where.enrolment = { divisionId: filters.divisionId };
      }

      const results = await prisma.examResultSummary.findMany({
        where,
        include: {
          examSession: true,
          student: true,
          semester: { include: { programme: true } },
        },
        orderBy: [{ examSession: { startDate: "desc" } }, { student: { rollNumber: "asc" } }],
      });

      const filtered = filters.programmeId && filters.programmeId !== "all"
        ? results.filter((r) => r.semester.programmeId === filters.programmeId)
        : results;

      const items: ExamResultReportItem[] = filtered.map((r) => ({
        resultId: r.id,
        sessionCode: r.examSession.sessionCode,
        sessionName: r.examSession.name,
        rollNumber: r.student.rollNumber,
        prn: r.student.prn,
        studentName: r.student.fullName,
        programmeCode: r.semester.programme.code,
        semesterNumber: r.semester.semesterNumber,
        totalMaxMarks: r.totalMaxMarks,
        totalMarksObtained: r.totalMarksObtained,
        percentage: r.percentage,
        sgpa: r.sgpa,
        letterGrade: r.letterGrade,
        resultStatus: r.resultStatus,
        approvalStatus: r.approvalStatus,
        publishedAt: r.publishedAt,
      }));

      return { success: true, data: items };
    } catch (error: unknown) {
      console.error("[ReportsRepository.getExamResultsReport Error]:", error);
      return {
        success: false,
        error: "Failed to generate examination results report.",
        code: "DATABASE_ERROR",
      };
    }
  }

  /**
   * Generates Fee Collection and Invoicing Summary.
   */
  static async getFinanceCollectionReport(
    filters: ReportFilterParams = {},
    scope?: ProgrammeScope
  ): Promise<Result<FinanceCollectionReportData>> {
    try {
      const invoices = await prisma.studentFeeInvoice.findMany({
        ...(scope ? { where: scopedInvoiceWhere(scope) } : {}),
        include: {
          student: true,
          enrolment: { include: { programme: true } },
          feeStructure: { select: { academicYearId: true } },
          receipts: { orderBy: { paymentDate: "desc" } },
        },
        orderBy: { createdAt: "desc" },
      });

      const filtered = invoices.filter((i) => {
        if (filters.programmeId && filters.programmeId !== "all" && i.enrolment.programmeId !== filters.programmeId) {
          return false;
        }
        if (filters.academicYearId && filters.academicYearId !== "all" && i.feeStructure?.academicYearId !== filters.academicYearId) {
          return false;
        }
        return true;
      });

      let totalDemandPaise = 0;
      let totalPaidPaise = 0;
      let totalOutstandingPaise = 0;
      const paymentMethodMap = new Map<string, { count: number; totalPaise: number }>();

      const items: FinanceCollectionReportItem[] = filtered.map((inv) => {
        const paidPaise = sumPaise(inv.receipts.map((r) => r.amountPaid));
        const demandPaise = toPaise(inv.totalDemand);
        const isCancelled = inv.status === "CANCELLED";
        const balancePaise = isCancelled ? 0 : Math.max(0, demandPaise - paidPaise);
        if (!isCancelled) {
          totalDemandPaise += demandPaise;
          totalOutstandingPaise += balancePaise;
        }
        totalPaidPaise += paidPaise;

        // Tally payment methods from receipts
        for (const rec of inv.receipts) {
          const method = rec.paymentMethod || "OTHER";
          const current = paymentMethodMap.get(method) || { count: 0, totalPaise: 0 };
          current.count += 1;
          current.totalPaise += toPaise(rec.amountPaid);
          paymentMethodMap.set(method, current);
        }

        return {
          invoiceId: inv.id,
          invoiceNumber: inv.invoiceNumber,
          rollNumber: inv.student.rollNumber,
          studentName: inv.student.fullName,
          programmeCode: inv.enrolment.programme.code,
          totalDemand: fromPaise(demandPaise),
          totalPaid: fromPaise(paidPaise),
          outstandingBalance: fromPaise(balancePaise),
          status: inv.status,
          dueDate: inv.dueDate,
          receiptCount: inv.receipts.length,
          lastPaymentDate: inv.receipts[0]?.paymentDate || null,
        };
      });

      const totalDemand = fromPaise(totalDemandPaise);
      const totalPaid = fromPaise(totalPaidPaise);
      const outstanding = fromPaise(totalOutstandingPaise);
      const collectionRate = totalDemandPaise > 0 ? Math.round((totalPaidPaise / totalDemandPaise) * 1000) / 10 : 0;

      const paymentMethodDistribution: PaymentMethodDistributionItem[] = Array.from(
        paymentMethodMap.entries()
      ).map(([method, data]) => ({
        paymentMethod: method,
        receiptCount: data.count,
        totalCollected: fromPaise(data.totalPaise),
      }));

      return {
        success: true,
        data: {
          summary: {
            totalDemand,
            totalPaid,
            outstanding,
            collectionRate,
            invoiceCount: items.length,
            paymentMethodDistribution,
          },
          items,
        },
      };
    } catch (error: unknown) {
      console.error("[ReportsRepository.getFinanceCollectionReport Error]:", error);
      return {
        success: false,
        error: "Failed to generate finance collection report.",
        code: "DATABASE_ERROR",
      };
    }
  }

  /**
   * Generates Fee Defaulter / Outstanding Dues Report.
   */
  static async getDefaultersReport(
    filters: ReportFilterParams = {},
    scope?: ProgrammeScope
  ): Promise<Result<DefaulterReportItem[]>> {
    try {
      const invoices = await prisma.studentFeeInvoice.findMany({
        where: {
          ...(scope ? { AND: [scopedInvoiceWhere(scope)] } : {}),
          status: { in: ["PENDING", "PARTIALLY_PAID", "OVERDUE"] },
        },
        include: {
          student: true,
          enrolment: { include: { programme: true, semester: true } },
          feeStructure: { select: { academicYearId: true } },
          receipts: true,
        },
        orderBy: { totalDemand: "desc" },
      });

      const filtered = invoices.filter((i) => {
        if (filters.programmeId && filters.programmeId !== "all" && i.enrolment.programmeId !== filters.programmeId) {
          return false;
        }
        if (filters.academicYearId && filters.academicYearId !== "all" && i.feeStructure?.academicYearId !== filters.academicYearId) {
          return false;
        }
        return true;
      });

      const defaulters: DefaulterReportItem[] = [];

      for (const inv of filtered) {
        const paidPaise = sumPaise(inv.receipts.map((r) => r.amountPaid));
        const demandPaise = toPaise(inv.totalDemand);
        const balancePaise = demandPaise - paidPaise;

        if (balancePaise > 0) {
          defaulters.push({
            studentId: inv.student.id,
            rollNumber: inv.student.rollNumber,
            fullName: inv.student.fullName,
            programmeCode: inv.enrolment.programme.code,
            semesterNumber: inv.enrolment.semester?.semesterNumber,
            totalDemand: fromPaise(demandPaise),
            totalPaid: fromPaise(paidPaise),
            outstandingBalance: fromPaise(balancePaise),
            status: inv.status,
            guardianName: inv.student.guardianName,
            guardianPhone: inv.student.guardianPhone,
          });
        }
      }

      return { success: true, data: defaulters };
    } catch (error: unknown) {
      console.error("[ReportsRepository.getDefaultersReport Error]:", error);
      return {
        success: false,
        error: "Failed to generate defaulters report.",
        code: "DATABASE_ERROR",
      };
    }
  }

  /**
   * Generates Programme Enrolment Summary with demographic breakdown.
   */
  static async getProgrammeEnrolmentReport(
    scope?: ProgrammeScope,
    filters: { academicYearId?: string } = {}
  ): Promise<Result<ProgrammeEnrolmentReportItem[]>> {
    try {
      const enrolmentWhere: Prisma.EnrolmentWhereInput = {};
      if (scope) {
        enrolmentWhere.studentId = { in: scope.studentIds };
      }
      if (filters.academicYearId && filters.academicYearId !== "all") {
        enrolmentWhere.academicYearId = filters.academicYearId;
      }

      const programmes = await prisma.programme.findMany({
        ...(scope ? { where: { id: { in: scope.programmeIds } } } : {}),
        include: {
          semesters: true,
          enrolments: {
            ...(Object.keys(enrolmentWhere).length > 0 ? { where: enrolmentWhere } : {}),
            include: { student: true },
          },
        },
        orderBy: { code: "asc" },
      });

      const reports: ProgrammeEnrolmentReportItem[] = programmes.map((p) => {
        // Distinct students within the requested scope/year; activeEnrolments tracks ENROLLED + ACTIVE students
        const studentMap = new Map<string, { gender: string | null; hasActiveEnrolment: boolean }>();
        for (const e of p.enrolments) {
          const isActiveEnrolment = e.status === "ENROLLED" && e.student.status === "ACTIVE";
          const existing = studentMap.get(e.studentId);
          if (!existing) {
            studentMap.set(e.studentId, {
              gender: e.student.gender,
              hasActiveEnrolment: isActiveEnrolment,
            });
          } else if (isActiveEnrolment) {
            existing.hasActiveEnrolment = true;
          }
        }

        let male = 0;
        let female = 0;
        let other = 0;
        let active = 0;

        for (const s of studentMap.values()) {
          if (s.gender?.toUpperCase() === "MALE") male += 1;
          else if (s.gender?.toUpperCase() === "FEMALE") female += 1;
          else other += 1;

          if (s.hasActiveEnrolment) active += 1;
        }

        return {
          programmeId: p.id,
          code: p.code,
          name: p.name,
          degreeLevel: p.degreeLevel,
          durationYears: p.durationYears,
          totalSemesters: p.semesters.length || p.durationYears * 2,
          totalEnrolled: studentMap.size,
          activeEnrolments: active,
          maleCount: male,
          femaleCount: female,
          otherCount: other,
        };
      });

      return { success: true, data: reports };
    } catch (error: unknown) {
      console.error("[ReportsRepository.getProgrammeEnrolmentReport Error]:", error);
      return {
        success: false,
        error: "Failed to generate programme enrolment report.",
        code: "DATABASE_ERROR",
      };
    }
  }

  /**
   * Batch 3 (B2): Faculty & teaching workload report reconciled directly from TeachingAssignment.
   * Does not invent institutional workload limits or formulas.
   */
  static async getFacultyWorkloadReport(
    filters: { academicYearId?: string; staffId?: string } = {},
    scope?: ProgrammeScope
  ): Promise<Result<FacultyWorkloadReportData>> {
    try {
      const where: Prisma.TeachingAssignmentWhereInput = {};
      if (filters.staffId) where.staffId = filters.staffId;
      if (filters.academicYearId && filters.academicYearId !== "all") {
        where.academicYearId = filters.academicYearId;
      }
      if (scope) {
        where.subject = { semester: { programmeId: { in: scope.programmeIds } } };
      }

      const assignments = await prisma.teachingAssignment.findMany({
        where,
        include: {
          staff: { include: { department: { select: { name: true } } } },
          subject: { include: { semester: { include: { programme: { select: { code: true } } } } } },
          division: { select: { name: true } },
          academicYear: { select: { code: true } },
        },
        orderBy: [{ staff: { fullName: "asc" } }, { subject: { code: "asc" } }],
      });

      const byStaff = new Map<string, FacultyWorkloadReportItem>();
      let totalWeeklyHours = 0;

      for (const a of assignments) {
        totalWeeklyHours += a.weeklyHours;
        const existing = byStaff.get(a.staffId) ?? {
          staffId: a.staffId,
          employeeId: a.staff.employeeId,
          fullName: a.staff.fullName,
          departmentName: a.staff.department?.name || "Unassigned",
          designation: a.staff.designation,
          assignmentCount: 0,
          totalWeeklyHours: 0,
          assignments: [],
        };
        existing.assignmentCount += 1;
        existing.totalWeeklyHours += a.weeklyHours;
        existing.assignments.push({
          assignmentId: a.id,
          academicYearCode: a.academicYear?.code ?? null,
          programmeCode: a.subject.semester.programme.code,
          semesterNumber: a.subject.semester.semesterNumber,
          subjectCode: a.subject.code,
          subjectTitle: a.subject.title,
          divisionName: a.division?.name ?? null,
          weeklyHours: a.weeklyHours,
        });
        byStaff.set(a.staffId, existing);
      }

      const items = Array.from(byStaff.values());
      return {
        success: true,
        data: {
          status: "OK",
          totalStaff: items.length,
          totalAssignments: assignments.length,
          totalWeeklyHours,
          items,
        },
      };
    } catch (error: unknown) {
      console.error("[ReportsRepository.getFacultyWorkloadReport Error]:", error);
      return {
        success: false,
        error: "Failed to generate faculty workload report.",
        code: "DATABASE_ERROR",
      };
    }
  }

  /**
   * Batch 3 (B3): Placement summary report strictly from existing Employer, PlacementDrive,
   * and PlacementApplication records (no invented eligibility/offer fields).
   */
  static async getPlacementSummaryReport(
    scope?: ProgrammeScope
  ): Promise<Result<PlacementSummaryReportData>> {
    try {
      const appWhere: Prisma.PlacementApplicationWhereInput = scope
        ? { studentId: { in: scope.studentIds } }
        : {};

      const [employerCount, drives, applications] = await Promise.all([
        prisma.employer.count(),
        prisma.placementDrive.findMany({
          include: {
            employer: { select: { name: true } },
            applications: {
              where: appWhere,
              select: { id: true, status: true },
            },
          },
          orderBy: { createdAt: "desc" },
        }),
        prisma.placementApplication.findMany({
          where: appWhere,
          select: { status: true },
        }),
      ]);

      const applicationsByStatus: Record<string, number> = {};
      for (const app of applications) {
        applicationsByStatus[app.status] = (applicationsByStatus[app.status] ?? 0) + 1;
      }

      return {
        success: true,
        data: {
          status: "OK",
          counts: {
            employers: employerCount,
            drives: drives.length,
            applications: applications.length,
          },
          applicationsByStatus,
          drives: drives.map((d) => ({
            driveId: d.id,
            title: d.title,
            employerName: d.employer.name,
            status: d.status,
            applicationCount: d.applications.length,
          })),
        },
      };
    } catch (error: unknown) {
      console.error("[ReportsRepository.getPlacementSummaryReport Error]:", error);
      return {
        success: false,
        error: "Failed to generate placement summary report.",
        code: "DATABASE_ERROR",
      };
    }
  }
}
