import { Suspense } from "react";
import { redirect } from "next/navigation";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/guards";
import { AppShell } from "@/components/layout/AppShell";
import { ExecutiveOverview } from "@/components/dashboard/ExecutiveOverview";
import { ModuleSwitchboard } from "@/components/dashboard/ModuleSwitchboard";

import { StudentRepository } from "@/lib/dal/studentRepository";
import { loadPolicySummary } from "@/lib/dashboard/policySummary";
import { loadV1OperationalSummaryForActor } from "@/lib/actions/v1Operations";
import type { Role } from "@/lib/auth/roles";
import { getDashboardScopeFilters } from "@/lib/dashboard/dashboardScope";
import {
  getOfficialCurrentAcademicYear,
  resolveViewingAcademicYear,
} from "@/lib/auth/academicYearContext";

async function AuthenticatedDashboard({
  searchParams,
}: {
  searchParams?: Promise<{ ay?: string }>;
}) {
  const params = searchParams ? await searchParams : {};
  const ayParam = params?.ay;
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  // Automatic redirect to role-specific workspace for students
  if (user.role === "STUDENT_VIEWER") {
    redirect("/portal/student");
  }

  // Automatic redirect to role-specific workspace for faculty
  if (user.role === "FACULTY_MEMBER") {
    redirect("/portal/faculty");
  }

  const viewingYear = (await resolveViewingAcademicYear(ayParam)) ??
    (ayParam ? await getOfficialCurrentAcademicYear() : null);
  const ayId = viewingYear?.id;
  const dashboardScope = await getDashboardScopeFilters(user, ayId);
  if (!dashboardScope.success) {
    return (
      <AppShell>
        <section role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-950">
          Dashboard data is unavailable because the academic access scope could not be verified. Contact an administrator.
        </section>
      </AppShell>
    );
  }
  const filters = dashboardScope.data;

  const [
    studentCount,
    staffCount,
    programmeCount,
    divisionCount,
    anomaliesRes,
    breakdownRes,
    invoiceAgg,
    receiptAgg,
    pendingInvoicesCount,
    submissionCounts,
    publishedResultsCount,
    pendingDeletionsCount,
    attendanceSessionsCount,
    publishedNoticesCount,
    examSessionsCount,
    attendanceStatusCounts,
    recentPublishedResults,
    recentNotices,
    recentReceipts,
    allReceiptsDated,
    enrolByProgramme,
    programmesList,
    departmentsList,
    staffByDepartment,
    policySummary,
  ] = await Promise.all([
    prisma.student.count({ where: filters.student }),
    prisma.staff.count({ where: filters.staff }),
    prisma.programme.count({ where: filters.programme }),
    prisma.division.count({ where: filters.division }),
    StudentRepository.diagnoseEnrolmentIntegrity(filters.enrolmentScope),
    StudentRepository.getEnrolmentBreakdownSummary(filters.enrolmentScope, filters.scope?.programmeIds),
    prisma.studentFeeInvoice.aggregate({
      where: { AND: [
        { status: { not: "CANCELLED" } },
        ...(ayId ? [{ feeStructure: { academicYearId: ayId } }] : []),
        ...(filters.invoice ? [filters.invoice] : []),
      ] },
      _sum: { totalDemand: true },
      _count: { id: true },
    }),
    prisma.feeReceipt.aggregate({
      where: { AND: [
        ...(ayId ? [{ invoice: { feeStructure: { academicYearId: ayId } } }] : []),
        ...(filters.receipt ? [filters.receipt] : []),
      ] },
      _sum: { amountPaid: true },
      _count: { id: true },
    }),
    prisma.studentFeeInvoice.count({
      where: { AND: [
        { status: { in: ["PENDING", "PARTIALLY_PAID", "OVERDUE"] } },
        ...(ayId ? [{ feeStructure: { academicYearId: ayId } }] : []),
        ...(filters.invoice ? [filters.invoice] : []),
      ] },
    }),
    prisma.assessmentDivisionSubmission.groupBy({
      by: ["status"],
      where: filters.submission,
      _count: { id: true },
    }),
    prisma.examResultSummary.count({
      where: {
        approvalStatus: "PUBLISHED",
        ...(filters.result ? { AND: [filters.result] } : {}),
      },
    }),
    prisma.institutionalDeletionRequest.count({ where: filters.deletionRequest }),
    prisma.attendanceSession.count({ where: filters.attendanceSession }),
    prisma.institutionalNotice.count({ where: filters.notice }),
    prisma.examSession.count({ where: filters.examSession }),
    prisma.attendanceRecord.groupBy({
      by: ["status"],
      where: filters.attendanceRecord,
      _count: { id: true },
    }),
    prisma.examResultSummary.findMany({
      where: {
        approvalStatus: "PUBLISHED",
        ...(filters.result ? { AND: [filters.result] } : {}),
      },
      take: 5,
      orderBy: { publishedAt: "desc" },
      select: {
        id: true,
        sgpa: true,
        percentage: true,
        resultStatus: true,
        student: { select: { fullName: true, prn: true } },
        examSession: { select: { name: true } },
      },
    }),
    prisma.institutionalNotice.findMany({
      where: filters.notice,
      take: 4,
      orderBy: { publishedAt: "desc" },
      select: { id: true, title: true, priority: true, publishedAt: true },
    }),
    prisma.feeReceipt.findMany({
      where: { AND: [
        ...(ayId ? [{ invoice: { feeStructure: { academicYearId: ayId } } }] : []),
        ...(filters.receipt ? [filters.receipt] : []),
      ] },
      take: 4,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        receiptNumber: true,
        amountPaid: true,
        paymentMethod: true,
        createdAt: true,
        student: { select: { fullName: true } },
      },
    }),
    prisma.feeReceipt.findMany({
      where: { AND: [
        ...(ayId ? [{ invoice: { feeStructure: { academicYearId: ayId } } }] : []),
        ...(filters.receipt ? [filters.receipt] : []),
      ] },
      orderBy: { paymentDate: "asc" },
      select: { amountPaid: true, paymentMethod: true, paymentDate: true },
    }),
    prisma.enrolment.groupBy({
      by: ["programmeId"],
      where: {
        status: "ENROLLED",
        ...(ayId ? { academicYearId: ayId } : {}),
        ...(filters.scope ? { programmeId: { in: filters.scope.programmeIds } } : {}),
      },
      _count: { id: true },
    }),
    prisma.programme.findMany({
      where: filters.programme,
      select: { id: true, code: true, name: true, departmentId: true },
    }),
    prisma.department.findMany({
      where: filters.departments,
      select: { id: true, code: true, name: true },
    }),
    prisma.staff.groupBy({
      by: ["departmentId"],
      where: filters.staff,
      _count: { id: true },
    }),
    loadPolicySummary(
      {
        ratified: () => prisma.academicPolicy.count({ where: { status: "APPROVED", isPrototype: false } }),
        provisional: () => prisma.academicPolicy.count({ where: { status: "PROVISIONAL" } }),
        proposed: () => prisma.academicPolicy.count({ where: { status: "PROPOSED" } }),
      },
      (field) => {
        console.warn(`[Dashboard] Failed to load policy summary count for field: ${field}`);
      }
    ),
  ]);

  const v1Summary = await loadV1OperationalSummaryForActor({
    id: user.id,
    role: user.role as Role,
    name: user.fullName,
    studentId: user.studentId,
    staffId: user.staffId,
  });

  const submissionByStatus: Record<string, number> = {};
  for (const row of submissionCounts) {
    submissionByStatus[row.status] = row._count.id;
  }

  const attendanceByStatus: Record<string, number> = {};
  for (const row of attendanceStatusCounts) {
    attendanceByStatus[row.status] = row._count.id;
  }

  const recentActivity = [
    ...recentReceipts.map((r) => ({
      id: `receipt-${r.id}`,
      type: "FINANCE" as const,
      title: `Receipt ${r.receiptNumber}`,
      subtitle: `₹${r.amountPaid.toLocaleString("en-IN")} via ${r.paymentMethod} • ${r.student.fullName}`,
      timestamp: r.createdAt.toISOString(),
      href: "/modules/finance",
    })),
    ...recentNotices.map((n) => ({
      id: `notice-${n.id}`,
      type: "NOTICE" as const,
      title: n.title,
      subtitle: `Published Notice${n.priority === "HIGH" ? " • High Priority" : ""}`,
      timestamp: (n.publishedAt ?? new Date()).toISOString(),
      href: "/modules/notices",
    })),
  ]
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, 6);

  const deptMap = new Map(departmentsList.map((d) => [d.id, d]));

  // Build cumulative dated fee collection series (grouped by IST calendar day)
  const dailyMap = new Map<string, { dailyAmount: number; receiptCount: number; label: string }>();
  const paymentMethodMap = new Map<string, number>();
  for (const r of allReceiptsDated) {
    const key = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(r.paymentDate);
    const label = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
    }).format(r.paymentDate);
    const prev = dailyMap.get(key) ?? { dailyAmount: 0, receiptCount: 0, label };
    dailyMap.set(key, {
      dailyAmount: prev.dailyAmount + r.amountPaid,
      receiptCount: prev.receiptCount + 1,
      label,
    });
    const method = r.paymentMethod || "OTHER";
    paymentMethodMap.set(method, (paymentMethodMap.get(method) ?? 0) + r.amountPaid);
  }
  const sortedDaily = Array.from(dailyMap.entries()).sort(([a], [b]) => a.localeCompare(b));
  const collectionSeries: Array<{
    dateKey: string;
    label: string;
    dailyAmount: number;
    cumulativeAmount: number;
    receiptCount: number;
  }> = [];
  for (const [dateKey, entry] of sortedDaily) {
    const prevCumulative = collectionSeries.length > 0 ? collectionSeries[collectionSeries.length - 1].cumulativeAmount : 0;
    collectionSeries.push({
      dateKey,
      label: entry.label,
      dailyAmount: entry.dailyAmount,
      cumulativeAmount: prevCumulative + entry.dailyAmount,
      receiptCount: entry.receiptCount,
    });
  }

  const paymentChannels = Array.from(paymentMethodMap.entries())
    .map(([method, amount]) => ({ method, amount }))
    .sort((a, b) => b.amount - a.amount);

  const progMap = new Map(programmesList.map((p) => [p.id, p]));
  const programmeEnrolments = enrolByProgramme
    .map((row) => {
      const prog = progMap.get(row.programmeId);
      const dept = prog ? deptMap.get(prog.departmentId) : undefined;
      return {
        id: row.programmeId,
        code: prog?.code ?? "PROG",
        label: prog?.name ?? "Unknown Programme",
        value: row._count.id,
        group: dept?.code === "CUL" ? "Hospitality" : dept?.code === "TC" ? "Technology" : dept?.name ?? "Other",
        color: dept?.code === "CUL" ? "#D92534" : dept?.code === "TC" ? "#1657D9" : "#0B1528",
      };
    })
    .sort((a, b) => b.value - a.value);

  const staffDistribution = staffByDepartment
    .map((row) => {
      const dept = row.departmentId ? deptMap.get(row.departmentId) : undefined;
      return {
        key: row.departmentId ?? "unassigned",
        label: dept?.code === "CUL" ? "Hospitality" : dept?.code === "TC" ? "Technology" : dept?.code === "ADM" ? "Admin" : dept?.name ?? "Other",
        value: row._count.id,
        color: dept?.code === "CUL" ? "#D92534" : dept?.code === "TC" ? "#1657D9" : "#0B1528",
      };
    })
    .sort((a, b) => b.value - a.value);

  const operationalPulse = {
    academicYearCode: viewingYear?.code ?? "",
    totalInvoiced: invoiceAgg._sum?.totalDemand ?? 0,
    totalCollected: receiptAgg._sum.amountPaid ?? 0,
    pendingInvoicesCount,
    examSessionsCount,
    collectionSeries,
    paymentChannels,
    programmeEnrolments,
    staffDistribution,
    examSubmissions: {
      draft: submissionByStatus["DRAFT"] ?? 0,
      submitted: submissionByStatus["SUBMITTED"] ?? 0,
      moderated: submissionByStatus["MODERATED"] ?? 0,
      approved: submissionByStatus["APPROVED"] ?? 0,
    },
    attendanceBreakdown: {
      present: attendanceByStatus["PRESENT"] ?? 0,
      late: attendanceByStatus["LATE"] ?? 0,
      absent: attendanceByStatus["ABSENT"] ?? 0,
      excused: attendanceByStatus["EXCUSED"] ?? 0,
    },
    recentResults: recentPublishedResults.map((res) => ({
      id: res.id,
      studentName: res.student.fullName,
      studentPrn: res.student.prn,
      examName: res.examSession.name,
      sgpa: res.sgpa,
      percentage: res.percentage,
      resultStatus: res.resultStatus,
    })),
    recentActivity,
    publishedResultsCount,
    pendingDeletionsCount,
    attendanceSessionsCount,
    publishedNoticesCount,
    policySummary,
  };

  const diagnosticReport =
    anomaliesRes.success && anomaliesRes.data
      ? {
        status:
          anomaliesRes.data.anomalies.length > 0
            ? ("ANOMALIES_DETECTED" as const)
            : ("VERIFIED_CLEAN" as const),
        totalEnrolmentsChecked: anomaliesRes.data.totalEnrolmentsChecked,
        activeCount: anomaliesRes.data.activeCount,
        completedCount: anomaliesRes.data.completedCount,
        withdrawnCount: anomaliesRes.data.withdrawnCount,
        suspendedCount: anomaliesRes.data.suspendedCount,
        anomalies: anomaliesRes.data.anomalies,
      }
      : {
        status: "DIAGNOSTIC_FAILED" as const,
        error: anomaliesRes.error || "Enrolment integrity diagnostic check could not be completed.",
        anomalies: [],
      };

  return (
    <AppShell>
      <div className="space-y-6">
        <ExecutiveOverview
          initialMetrics={{
            studentCount,
            staffCount,
            programmeCount,
            divisionCount,
          }}
          integrityAnomalies={diagnosticReport.anomalies}
          diagnosticReport={diagnosticReport}
          enrolmentBreakdown={breakdownRes.success ? breakdownRes.data : undefined}
          operationalPulse={operationalPulse}
          v1Summary={v1Summary}
          currentUser={{
            fullName: user.fullName,
            email: user.email,
            role: user.role,
            designation: user.designation,
          }}
        />
        <ModuleSwitchboard />
      </div>
    </AppShell>
  );
}

export default function Home({
  searchParams,
}: {
  searchParams?: Promise<{ ay?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#EBF1F9] flex items-center justify-center text-xs text-slate-600">
          <span className="flex items-center space-x-2">
            <span className="h-2 w-2 rounded-full bg-[#1657D9] animate-pulse"></span>
            <span>Verifying institutional session...</span>
          </span>
        </div>
      }
    >
      <AuthenticatedDashboard searchParams={searchParams} />
    </Suspense>
  );
}
