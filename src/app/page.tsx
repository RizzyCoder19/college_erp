import { Suspense } from "react";
import { redirect } from "next/navigation";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/guards";
import { AppShell } from "@/components/layout/AppShell";
import { ExecutiveOverview } from "@/components/dashboard/ExecutiveOverview";
import { ModuleSwitchboard } from "@/components/dashboard/ModuleSwitchboard";

import { StudentRepository } from "@/lib/dal/studentRepository";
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

  const [officialYear, resolvedYear] = await Promise.all([
    getOfficialCurrentAcademicYear(),
    resolveViewingAcademicYear(ayParam),
  ]);
  const viewingYear = resolvedYear ?? officialYear;
  const ayId = viewingYear?.id;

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
    policySummary,
  ] = await Promise.all([
    prisma.student.count(),
    prisma.staff.count(),
    prisma.programme.count(),
    prisma.division.count(),
    StudentRepository.diagnoseEnrolmentIntegrity(),
    StudentRepository.getEnrolmentBreakdownSummary(),
    prisma.studentFeeInvoice.aggregate({
      where: {
        status: { not: "CANCELLED" },
        ...(ayId ? { feeStructure: { academicYearId: ayId } } : {}),
      },
      _sum: { totalDemand: true },
      _count: { id: true },
    }),
    prisma.feeReceipt.aggregate({
      where: ayId ? { invoice: { feeStructure: { academicYearId: ayId } } } : undefined,
      _sum: { amountPaid: true },
      _count: { id: true },
    }),
    prisma.studentFeeInvoice.count({
      where: {
        status: { in: ["PENDING", "PARTIALLY_PAID", "OVERDUE"] },
        ...(ayId ? { feeStructure: { academicYearId: ayId } } : {}),
      },
    }),
    prisma.assessmentDivisionSubmission.groupBy({
      by: ["status"],
      where: ayId ? { component: { examSession: { academicYearId: ayId } } } : undefined,
      _count: { id: true },
    }),
    prisma.examResultSummary.count({
      where: {
        approvalStatus: "PUBLISHED",
        ...(ayId ? { examSession: { academicYearId: ayId } } : {}),
      },
    }),
    prisma.institutionalDeletionRequest.count({ where: { status: "PENDING" } }),
    prisma.attendanceSession.count({
      where: ayId ? { academicYearId: ayId } : undefined,
    }),
    prisma.institutionalNotice.count({ where: { status: "PUBLISHED" } }),
    (async () => {
      try {
        const [ratified, provisional, proposed] = await Promise.all([
          prisma.academicPolicy.count({ where: { status: "APPROVED", isPrototype: false } }),
          prisma.academicPolicy.count({ where: { status: "PROVISIONAL" } }),
          prisma.academicPolicy.count({ where: { status: "PROPOSED" } }),
        ]);
        return { ratified, provisional, proposed };
      } catch {
        return { ratified: 0, provisional: 0, proposed: 0 };
      }
    })(),
  ]);

  const submissionByStatus: Record<string, number> = {};
  for (const row of submissionCounts) {
    submissionByStatus[row.status] = row._count.id;
  }

  const operationalPulse = {
    totalInvoiced: invoiceAgg._sum?.totalDemand ?? 0,
    totalCollected: receiptAgg._sum.amountPaid ?? 0,
    pendingInvoicesCount,
    examSubmissions: {
      draft: submissionByStatus["DRAFT"] ?? 0,
      submitted: submissionByStatus["SUBMITTED"] ?? 0,
      moderated: submissionByStatus["MODERATED"] ?? 0,
      approved: submissionByStatus["APPROVED"] ?? 0,
    },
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
      <div className="space-y-8">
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
        <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center text-xs text-slate-500">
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
