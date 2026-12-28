"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { Icon } from "@/components/common/Icon";
import { AnimatedReveal } from "@/components/common/AnimatedReveal";
import { formatDisplayName, formatRoleLabel } from "@/lib/utils/displayIdentity";
import { TreasuryIntelligenceChart } from "@/components/viz/TreasuryIntelligenceChart";
import { ProgrammeTreemapChart } from "@/components/viz/ProgrammeTreemapChart";
import { WorkflowPipelineChart } from "@/components/viz/WorkflowPipelineChart";
import { useInViewGrow } from "@/lib/viz/useInViewGrow";
import type {
  CategoryDatum,
  PaymentChannelDatum,
  TreasuryPoint,
  WorkflowStageDatum,
} from "@/lib/viz/types";
import type { V1OperationalSummaryData } from "@/lib/actions/v1Operations";

export interface EnrolmentBreakdownSummary {
  academicYearCode: string;
  totalEnrolments: number;
  statusCounts: {
    enrolled: number;
    completed: number;
    withdrawn: number;
    suspended: number;
    other: number;
  };
  semesterBreakdowns: Array<{
    semesterNumber: number;
    romanNumeral: string;
    total: number;
    enrolled: number;
    completed: number;
    withdrawn: number;
    suspended: number;
  }>;
  statusBreakdownText: string;
  semesterDistributionText: string;
}

export interface DiagnosticReport {
  status: "VERIFIED_CLEAN" | "ANOMALIES_DETECTED" | "DIAGNOSTIC_FAILED";
  totalEnrolmentsChecked?: number;
  activeCount?: number;
  completedCount?: number;
  withdrawnCount?: number;
  suspendedCount?: number;
  error?: string;
  anomalies: Array<{
    enrolmentId: string;
    studentRoll: string;
    studentPrn: string;
    programmeCode: string;
    semesterNumber: number;
    divisionName: string;
    issueType: string;
    description: string;
  }>;
}

export interface OperationalPulse {
  academicYearCode?: string;
  totalInvoiced: number;
  totalCollected: number;
  pendingInvoicesCount: number;
  examSessionsCount?: number;
  collectionSeries?: TreasuryPoint[];
  paymentChannels?: PaymentChannelDatum[];
  programmeEnrolments?: CategoryDatum[];
  staffDistribution?: WorkflowStageDatum[];
  examSubmissions: {
    draft: number;
    submitted: number;
    moderated: number;
    approved: number;
  };
  attendanceBreakdown?: {
    present: number;
    late: number;
    absent: number;
    excused: number;
  };
  recentResults?: Array<{
    id: string;
    studentName: string;
    studentPrn: string;
    examName: string;
    sgpa: number | null;
    percentage: number | null;
    resultStatus: string | null;
  }>;
  recentActivity?: Array<{
    id: string;
    type: "FINANCE" | "NOTICE";
    title: string;
    subtitle: string;
    timestamp: string;
    href: string;
  }>;
  publishedResultsCount: number;
  pendingDeletionsCount: number;
  attendanceSessionsCount: number;
  publishedNoticesCount: number;
  policySummary: {
    ratified: number;
    provisional: number;
    proposed: number;
    status?: "OK" | "PARTIAL" | "UNAVAILABLE";
    unavailableFields?: Array<"ratified" | "provisional" | "proposed">;
  };
}

export interface ExecutiveOverviewProps {
  initialMetrics?: {
    studentCount: number;
    staffCount: number;
    programmeCount: number;
    divisionCount: number;
  };
  integrityAnomalies?: Array<{
    enrolmentId: string;
    studentRoll: string;
    studentPrn: string;
    programmeCode: string;
    semesterNumber: number;
    divisionName: string;
    issueType: string;
    description: string;
  }>;
  diagnosticReport?: DiagnosticReport;
  enrolmentBreakdown?: EnrolmentBreakdownSummary;
  operationalPulse?: OperationalPulse;
  v1Summary?: V1OperationalSummaryData | null;
  currentUser?: {
    fullName: string;
    email: string;
    role: string;
    designation?: string | null;
  };
}

/** Compact real-data donut chart for institutional workforce composition */
const WorkforceDonutCard: React.FC<{
  stages: WorkflowStageDatum[];
  totalStaff: number;
}> = ({ stages, totalStaff }) => {
  const { ref, active: grown } = useInViewGrow<HTMLDivElement>(0.05);
  const nonZero = useMemo(() => stages.filter((s) => s.value > 0), [stages]);
  const sum = useMemo(() => nonZero.reduce((acc, s) => acc + s.value, 0), [nonZero]);
  const r = 48;
  const stroke = 14;
  const circ = 2 * Math.PI * r;

  const segments = useMemo(() => {
    const out: Array<WorkflowStageDatum & { dash: number; offset: number; pct: number }> = [];
    let running = 0;
    for (const s of nonZero) {
      const fraction = sum > 0 ? s.value / sum : 0;
      const dash = fraction * circ;
      out.push({ ...s, dash, offset: -running, pct: Math.round(fraction * 100) });
      running += dash;
    }
    return out;
  }, [nonZero, sum, circ]);

  return (
    <div ref={ref} className="rounded-xl bg-white border border-slate-200 shadow-2xs p-5 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-bold text-[#0B1528]">Workforce by Wing</h3>
          <p className="text-[12.5px] text-slate-500 mt-0.5">{totalStaff} active teaching &amp; administrative staff</p>
        </div>
        <Link href="/modules/faculty" className="text-[12.5px] font-semibold text-[#1657D9] hover:underline shrink-0">
          Faculty →
        </Link>
      </div>

      {sum === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/70 py-5 text-center text-[13px] text-slate-500">
          No department-assigned staff records available.
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <div className="relative h-32 w-32 shrink-0">
            <svg viewBox="0 0 124 124" className="h-full w-full -rotate-90" role="img" aria-label="Workforce distribution by wing">
              <circle cx="62" cy="62" r={r} fill="none" stroke="#E2E8F0" strokeWidth={stroke} />
              {segments.map((seg) => (
                <circle
                  key={seg.key}
                  cx="62"
                  cy="62"
                  r={r}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={stroke}
                  strokeDasharray={`${grown ? seg.dash : 0} ${circ}`}
                  strokeDashoffset={seg.offset}
                  className="transition-all duration-[1400ms] ease-[cubic-bezier(0.16,1,0.3,1)]"
                >
                  <title>{`${seg.label}: ${seg.value} (${seg.pct}%)`}</title>
                </circle>
              ))}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center rpihm-tabular">
              <span className="text-2xl font-extrabold font-serif text-[#0B1528] leading-none">{sum}</span>
              <span className="text-[12px] font-medium text-slate-500 mt-0.5">Staff</span>
            </div>
          </div>

          <ul className="flex-1 w-full space-y-2 text-[13px] rpihm-tabular">
            {segments.map((seg) => (
              <li key={seg.key} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2">
                <span className="flex items-center gap-2 min-w-0">
                  <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
                  <span className="font-semibold text-slate-700 truncate">{seg.label}</span>
                </span>
                <span className="shrink-0 text-slate-600">
                  <strong className="text-[#0B1528]">{seg.value}</strong>{" "}
                  <span className="text-slate-500 text-[12px]">({seg.pct}%)</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

/**
 * Isolated hero wrapper so touch tap toggling never re-renders dashboard charts.
 * Desktop hover reveal uses pure CSS (group-hover) with GPU-only opacity/transform.
 */
const HeroGreetingSurface: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [touchRevealed, setTouchRevealed] = React.useState(false);

  return (
    <section
      className={`relative overflow-hidden rounded-2xl bg-[#0B1528] text-white border border-slate-800/80 shadow-lg group ${touchRevealed ? "is-hero-revealed" : ""}`}
      data-hero-revealed={touchRevealed ? "true" : "false"}
      onClick={() => setTouchRevealed((v) => !v)}
    >
      {/* Authentic RPIHM Campus Signage Backdrop — Restrained GPU-only Hover Reveal */}
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none" aria-hidden="true">
        <Image
          src="/images/campus-illuminated-sign.png"
          alt="R. P. Institute of Hospitality & Management Campus Signage"
          fill
          quality={85}
          sizes="(max-width: 1024px) 100vw, 1360px"
          className={`object-cover object-center sm:object-right transition-[opacity,transform] duration-500 ease-out will-change-[opacity,transform] ${
            touchRevealed
              ? "opacity-[0.30] scale-100"
              : "opacity-[0.14] scale-[1.03] group-hover:opacity-[0.30] group-hover:scale-100"
          }`}
          priority
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B1528] via-[#0B1528]/90 to-[#0B1528]/60" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B1528]/95 via-transparent to-[#0B1528]/40" />
      </div>

      {/* Institutional Crimson-to-Blue Top Accent Bar */}
      <div className="relative z-20 h-[3px] w-full bg-gradient-to-r from-[#D92534] via-[#B91C1C] to-[#1657D9]" />

      {children}
    </section>
  );
};

export const ExecutiveOverview: React.FC<ExecutiveOverviewProps> = ({
  initialMetrics,
  integrityAnomalies,
  diagnosticReport,
  enrolmentBreakdown,
  operationalPulse,
  v1Summary,
  currentUser,
}) => {
  const isPrincipal = currentUser?.role === "SYSTEM_ADMIN";
  const { ref: kpiRowRef, active: kpiGrown } = useInViewGrow<HTMLDivElement>(0.05);

  const displayName = currentUser
    ? formatDisplayName(currentUser.fullName, currentUser.role)
    : "Authorized User";
  const roleLabel = currentUser
    ? formatRoleLabel(currentUser.role, currentUser.designation)
    : "Institutional Member";
  const ayCode =
    operationalPulse?.academicYearCode ||
    enrolmentBreakdown?.academicYearCode ||
    "2026-27";

  const todayFormatted = useMemo(
    () =>
      new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(new Date()),
    []
  );

  const totalInvoiced = operationalPulse?.totalInvoiced ?? 0;
  const totalCollected = operationalPulse?.totalCollected ?? 0;
  const collectionPct = totalInvoiced > 0 ? Math.round((totalCollected / totalInvoiced) * 100) : 0;

  const collectionSeries = operationalPulse?.collectionSeries ?? [];
  const paymentChannels = operationalPulse?.paymentChannels ?? [];
  const programmeEnrolments = operationalPulse?.programmeEnrolments ?? [];
  const staffDistribution = operationalPulse?.staffDistribution ?? [];

  const att = operationalPulse?.attendanceBreakdown ?? {
    present: 0,
    late: 0,
    absent: 0,
    excused: 0,
  };
  const attTotal = att.present + att.late + att.absent + att.excused;

  const exam = operationalPulse?.examSubmissions ?? {
    draft: 0,
    submitted: 0,
    moderated: 0,
    approved: 0,
  };
  const examTotal = exam.draft + exam.submitted + exam.moderated + exam.approved;
  const examApprovedPct = examTotal > 0 ? Math.round((exam.approved / examTotal) * 100) : 0;

  const recentResults = operationalPulse?.recentResults ?? [];
  const recentActivity = operationalPulse?.recentActivity ?? [];

  const totalEnrolledByProg = programmeEnrolments.reduce((s, p) => s + p.value, 0);

  const quickActions = [
    { label: "Students", desc: "Directory & dossiers", href: "/modules/students", icon: "users" },
    { label: "Attendance", desc: "Sessions & register", href: "/modules/attendance", icon: "check-circle" },
    { label: "Finance", desc: "Invoices & receipts", href: "/modules/finance", icon: "currency-rupee" },
    { label: "Examinations", desc: "Marks & moderation", href: "/modules/examinations", icon: "document-text" },
    { label: "Calendar", desc: "Terms & events", href: "/modules/calendar", icon: "calendar" },
    { label: "Reports", desc: "Analytics & exports", href: "/modules/reports", icon: "chart-bar" },
  ];

  return (
    <div className="space-y-5">
      {/* A + B. Unified Light Liquid Glass Hero Greeting Box with GPU-composited RPIHM Hoarding Hover Reveal & Nested KPI Cards */}
      <AnimatedReveal delay={0}>
        <HeroGreetingSurface>
          {/* Institutional Top Accent Bar */}
          <div className="relative z-10 px-5 py-5 sm:p-6 lg:p-7 space-y-5">
            {/* Policy Availability Indicator (G62-04 / G.7.2) — hidden when status is OK */}
            {operationalPulse?.policySummary?.status && operationalPulse.policySummary.status !== "OK" && (
              <div
                role="status"
                aria-live="polite"
                className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13px] ${
                  operationalPulse.policySummary.status === "UNAVAILABLE"
                    ? "bg-rose-50 border-rose-200 text-rose-900"
                    : "bg-amber-50 border-amber-200 text-amber-900"
                }`}
              >
                <Icon
                  name="exclamation-triangle"
                  className={`h-4 w-4 shrink-0 mt-0.5 ${
                    operationalPulse.policySummary.status === "UNAVAILABLE" ? "text-rose-600" : "text-amber-600"
                  }`}
                />
                <div className="min-w-0">
                  <strong className="font-semibold">
                    {operationalPulse.policySummary.status === "UNAVAILABLE"
                      ? "Academic Policy Status Unavailable: "
                      : "Partial Academic Policy Data: "}
                  </strong>
                  <span>
                    {operationalPulse.policySummary.status === "UNAVAILABLE"
                      ? "Policy-derived counts could not be retrieved right now and are not being displayed as zero."
                      : `Could not retrieve ${
                          operationalPulse.policySummary.unavailableFields?.length
                            ? operationalPulse.policySummary.unavailableFields.join(", ")
                            : "one or more policy counts"
                        }. Displayed values are incomplete.`}
                  </span>
                </div>
              </div>
            )}

            {/* Greeting Row */}
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2 text-[12px]">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-md font-semibold bg-[#D92534]/20 text-rose-200 border border-[#D92534]/40">
                    Institutional Overview
                  </span>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-md font-semibold bg-white/10 text-white border border-white/15 font-mono">
                    AY {ayCode}
                  </span>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-md font-medium text-slate-300 bg-white/[0.06] border border-white/10">
                    {todayFormatted}
                  </span>
                </div>

                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white font-serif leading-tight">
                  Welcome back, <span className="text-rose-300">{displayName}</span>
                </h1>
                <p className="text-[13.5px] sm:text-[14px] text-slate-300 font-medium leading-relaxed">
                  {roleLabel} • R. P. Institute of Hospitality &amp; Management, Vasai
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0 rpihm-tabular">
                <Link
                  href="/modules/notices"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-[13px] font-semibold text-slate-100 transition-colors"
                >
                  <span className="h-2 w-2 rounded-full bg-blue-400" />
                  <span>Notices: <strong className="text-white">{operationalPulse?.publishedNoticesCount ?? 0}</strong></span>
                </Link>
                <Link
                  href={isPrincipal ? "/modules/settings" : "/modules/students"}
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-[13px] font-semibold text-slate-100 transition-colors"
                >
                  <span className="h-2 w-2 rounded-full bg-[#D92534]" />
                  <span>Pending: <strong className="text-white">{operationalPulse?.pendingDeletionsCount ?? 0}</strong></span>
                </Link>
              </div>
            </div>

            {/* Unified Institutional Overview Strip (Replaces 5 Repeated White Cards) */}
            <div
              ref={kpiRowRef}
              className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4 pt-5 border-t border-white/12 rpihm-tabular"
            >
              {/* 1. Total Students */}
              <Link
                href="/modules/students"
                onClick={(e) => e.stopPropagation()}
                className="border-l-2 border-blue-400 pl-4 py-1 hover:bg-white/[0.05] rounded-r-lg transition-colors flex flex-col justify-between gap-2"
              >
                <div className="flex items-center justify-between text-[12px] font-semibold text-slate-300">
                  <span>Total Students</span>
                  <Icon name="users" className="h-4 w-4 text-blue-300" />
                </div>
                <div className="text-[28px] font-extrabold font-serif text-white leading-none">
                  {initialMetrics?.studentCount?.toLocaleString("en-IN") ?? "—"}
                </div>
                <div className="space-y-1.5">
                  <div className="flex h-1.5 w-full rounded-full bg-white/15 overflow-hidden gap-0.5">
                    {totalEnrolledByProg > 0 && programmeEnrolments.map((programme) => (
                      <div
                        key={programme.id}
                        title={`${programme.label}: ${programme.value} enrolments`}
                        className="h-full rounded-full rpihm-grow-x"
                        style={{
                          backgroundColor: programme.color,
                          width: kpiGrown ? `${(programme.value / totalEnrolledByProg) * 100}%` : "0%",
                        }}
                      />
                    ))}
                  </div>
                  <p className="text-[12px] text-slate-300/90 leading-snug">
                    {initialMetrics?.programmeCount ?? 0} programmes • {initialMetrics?.divisionCount ?? 0} divisions
                  </p>
                </div>
              </Link>

              {/* 2. Faculty & Staff */}
              <Link
                href="/modules/faculty"
                onClick={(e) => e.stopPropagation()}
                className="border-l-2 border-slate-400 pl-4 py-1 hover:bg-white/[0.05] rounded-r-lg transition-colors flex flex-col justify-between gap-2"
              >
                <div className="flex items-center justify-between text-[12px] font-semibold text-slate-300">
                  <span>Faculty &amp; Staff</span>
                  <Icon name="briefcase" className="h-4 w-4 text-slate-300" />
                </div>
                <div className="text-[28px] font-extrabold font-serif text-white leading-none">
                  {initialMetrics?.staffCount?.toLocaleString("en-IN") ?? "—"}
                </div>
                <p className="text-[12px] text-slate-300/90 leading-snug">
                  {staffDistribution.map((s) => `${s.label}: ${s.value}`).join(" • ") || "Active institutional staff"}
                </p>
              </Link>

              {/* 3. Fee Collection */}
              <Link
                href="/modules/finance"
                onClick={(e) => e.stopPropagation()}
                className="border-l-2 border-emerald-400 pl-4 py-1 hover:bg-white/[0.05] rounded-r-lg transition-colors flex flex-col justify-between gap-2"
              >
                <div className="flex items-center justify-between gap-2 text-[12px] font-semibold text-slate-300">
                  <span>Fee Collection</span>
                  <span className="font-mono text-[12px] font-bold text-emerald-300">{collectionPct}%</span>
                </div>
                <div className="text-[24px] font-extrabold font-serif text-white leading-none break-words">
                  ₹{totalCollected.toLocaleString("en-IN")}
                </div>
                <div className="space-y-1.5">
                  <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 rounded-full rpihm-grow-x"
                      style={{ width: kpiGrown ? `${Math.min(100, collectionPct)}%` : "0%" }}
                    />
                  </div>
                  <p className="text-[12px] text-emerald-200/90 font-medium leading-snug">
                    of ₹{totalInvoiced.toLocaleString("en-IN")} demand
                  </p>
                </div>
              </Link>

              {/* 4. Exam Pipeline */}
              <Link
                href="/modules/examinations"
                onClick={(e) => e.stopPropagation()}
                className="border-l-2 border-[#D92534] pl-4 py-1 hover:bg-white/[0.05] rounded-r-lg transition-colors flex flex-col justify-between gap-2"
              >
                <div className="flex items-center justify-between text-[12px] font-semibold text-slate-300">
                  <span>Exam Pipeline</span>
                  <Icon name="document-text" className="h-4 w-4 text-rose-300" />
                </div>
                <div className="text-[28px] font-extrabold font-serif text-white leading-none">
                  {examTotal}
                </div>
                <div className="space-y-1.5">
                  <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                    <div
                      className="h-full bg-[#D92534] rounded-full rpihm-grow-x"
                      style={{ width: kpiGrown ? `${examApprovedPct}%` : "0%", transitionDelay: "200ms" }}
                    />
                  </div>
                  <p className="text-[12px] text-slate-300/90 leading-snug">
                    {exam.approved} approved • {exam.submitted + exam.moderated} in review
                  </p>
                </div>
              </Link>

              {/* 5. Data Integrity */}
              <Link
                href="/modules/students"
                onClick={(e) => e.stopPropagation()}
                className="border-l-2 border-emerald-400/80 pl-4 py-1 hover:bg-white/[0.05] rounded-r-lg transition-colors flex flex-col justify-between gap-2 sm:col-span-2 xl:col-span-1"
              >
                <div className="flex items-center justify-between text-[12px] font-semibold text-slate-300">
                  <span>Data Integrity</span>
                  <Icon name="check-circle" className={`h-4 w-4 ${diagnosticReport?.status === "VERIFIED_CLEAN" ? "text-emerald-400" : "text-amber-300"}`} />
                </div>
                <div>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-bold border ${
                      diagnosticReport?.status === "VERIFIED_CLEAN"
                        ? "bg-emerald-500/15 text-emerald-200 border-emerald-400/35"
                        : "bg-amber-500/15 text-amber-200 border-amber-400/35"
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${diagnosticReport?.status === "VERIFIED_CLEAN" ? "bg-emerald-400" : "bg-amber-400"}`} />
                    {diagnosticReport?.status === "VERIFIED_CLEAN" ? "Verified Clean" : "Review Required"}
                  </span>
                </div>
                <p className="text-[12px] text-slate-300/90 leading-snug">
                  {diagnosticReport?.status === "VERIFIED_CLEAN"
                    ? `${diagnosticReport.totalEnrolmentsChecked ?? 0} enrolments checked`
                    : `${diagnosticReport?.anomalies?.length ?? integrityAnomalies?.length ?? 0} anomalies found`}
                </p>
              </Link>
            </div>
          </div>
        </HeroGreetingSurface>
      </AnimatedReveal>

      {/* C. Academic & Operational Intelligence (Led by Programme Enrolments, Workforce, Attendance & Exam Pipeline) */}
      <AnimatedReveal delay={70}>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <div className="xl:col-span-7">
            <ProgrammeTreemapChart
              items={programmeEnrolments}
              academicYearCode={ayCode}
              variant="light"
            />
          </div>

          <div className="xl:col-span-5 space-y-4">
            <WorkforceDonutCard
              stages={staffDistribution}
              totalStaff={initialMetrics?.staffCount ?? 0}
            />

            <WorkflowPipelineChart
              title="Attendance Distribution"
              subtitle={`${operationalPulse?.attendanceSessionsCount ?? 0} finalized sessions in AY ${ayCode}`}
              unitLabel="records"
              actionHref="/modules/attendance"
              actionLabel="Register →"
              emptyReason={
                attTotal === 0
                  ? `No finalized attendance records in AY ${ayCode} yet.`
                  : "No evaluated records."
              }
              variant="light"
              stages={[
                { key: "present", label: "Present", value: att.present, color: "#059669" },
                { key: "late", label: "Late", value: att.late, color: "#D97706" },
                { key: "absent", label: "Absent", value: att.absent, color: "#D92534" },
                { key: "excused", label: "Excused", value: att.excused, color: "#1657D9" },
              ]}
            />

            <WorkflowPipelineChart
              title="Exam Submission Pipeline"
              subtitle={`${operationalPulse?.examSessionsCount ?? 0} sessions • ${operationalPulse?.publishedResultsCount ?? 0} published`}
              unitLabel="submissions"
              actionHref="/modules/examinations"
              actionLabel="Studio →"
              emptyReason="No division mark submissions recorded for this academic year yet."
              variant="light"
              stages={[
                { key: "approved", label: "Approved", value: exam.approved, color: "#059669" },
                { key: "moderated", label: "Moderated", value: exam.moderated, color: "#1657D9" },
                { key: "submitted", label: "Submitted", value: exam.submitted, color: "#D97706" },
                { key: "draft", label: "Draft", value: exam.draft, color: "#64748B" },
              ]}
            />
          </div>
        </div>
      </AnimatedReveal>

      {/* D. Fee Collection & Payment Channel Overview */}
      <AnimatedReveal delay={110}>
        <TreasuryIntelligenceChart
          academicYearCode={ayCode}
          points={collectionSeries}
          totalInvoiced={totalInvoiced}
          totalCollected={totalCollected}
          pendingInvoicesCount={operationalPulse?.pendingInvoicesCount ?? 0}
          paymentChannels={paymentChannels}
          variant="light"
        />
      </AnimatedReveal>

      {/* E. ClientCraft-Inspired Split: Activity Timeline, Published Results Table & Quick Actions */}
      <AnimatedReveal delay={150}>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Published Results (Solid Readable Table Surface with Navy Header) */}
          <div className="xl:col-span-5 rounded-xl bg-white border border-slate-200 shadow-2xs overflow-hidden">
            <div className="flex items-center justify-between bg-[#0B1528] text-white px-5 py-3.5">
              <div>
                <h3 className="text-[14.5px] font-bold">Published Examination Results</h3>
                <p className="text-[12px] text-slate-300">Officially released summaries only</p>
              </div>
              <Link href="/modules/examinations" className="text-[12px] font-semibold text-rose-200 hover:text-white hover:underline">
                View all →
              </Link>
            </div>
            <div className="p-4">
              {recentResults.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 flex items-center gap-3 text-[13px] text-slate-600">
                  <Icon name="document-text" className="h-5 w-5 text-slate-400 shrink-0" />
                  <span>No officially published results for AY {ayCode} yet. Provisional drafts remain withheld until formal release.</span>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[13px] border-collapse">
                    <thead>
                      <tr className="text-[12px] uppercase text-slate-500 border-b border-slate-200">
                        <th className="py-2 pr-2 font-semibold">Student</th>
                        <th className="py-2 px-2 font-semibold text-right">SGPA</th>
                        <th className="py-2 pl-2 font-semibold text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 rpihm-tabular">
                      {recentResults.map((res) => (
                        <tr key={res.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2.5 pr-2">
                            <div className="font-semibold text-[#0B1528] truncate max-w-[180px]">{res.studentName}</div>
                            <div className="text-[12px] text-slate-500 truncate max-w-[180px]">{res.examName}</div>
                          </td>
                          <td className="py-2.5 px-2 text-right font-bold text-[#0B1528]">
                            {res.sgpa !== null ? res.sgpa.toFixed(2) : "—"}
                          </td>
                          <td className="py-2.5 pl-2 text-right">
                            <span className="px-2 py-0.5 rounded-full text-[12px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              {res.resultStatus || "PUBLISHED"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Institutional Activity Feed */}
          <div className="xl:col-span-4 rounded-xl bg-white border border-slate-200 shadow-2xs p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div>
                <h3 className="text-[15px] font-bold text-[#0B1528]">Institutional Activity</h3>
                <p className="text-[12px] text-slate-500">Recent receipts &amp; published notices</p>
              </div>
              <Link href="/modules/notices" className="text-[12.5px] font-semibold text-[#1657D9] hover:underline">
                Notices →
              </Link>
            </div>
            {recentActivity.length === 0 ? (
              <div className="py-6 text-center text-[13px] text-slate-500">
                No recent receipts or published notices yet.
              </div>
            ) : (
              <ol className="divide-y divide-slate-100">
                {recentActivity.slice(0, 5).map((item) => (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      className="flex items-start gap-2.5 py-2.5 hover:bg-slate-50 -mx-2 px-2 rounded-lg transition-colors"
                    >
                      <span className="text-[12px] font-semibold text-slate-500 w-12 shrink-0 pt-0.5 rpihm-tabular">
                        {new Date(item.timestamp).toLocaleDateString("en-IN", {
                          day: "2-digit",
                          month: "short",
                        })}
                      </span>
                      <span
                        className={`h-2 w-2 rounded-full mt-1.5 shrink-0 ${item.type === "FINANCE" ? "bg-emerald-500" : "bg-[#D92534]"
                          }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-semibold text-[#0B1528] truncate">{item.title}</div>
                        <p className="text-[12px] text-slate-600 truncate">{item.subtitle}</p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </div>

          {/* Quick Actions */}
          <div className="xl:col-span-3 rounded-xl bg-white border border-slate-200 shadow-2xs p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-[15px] font-bold text-[#0B1528]">Quick Actions</h3>
              <Link href="/modules/help" className="text-[12.5px] font-semibold text-[#1657D9] hover:underline">
                Help
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-2">
              {quickActions.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50/70 hover:bg-white hover:border-[#0B1528]/30 px-3 py-2.5 group transition-all"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className="h-8 w-8 rounded-lg bg-[#0B1528]/[0.06] text-[#0B1528] flex items-center justify-center shrink-0 group-hover:bg-[#D92534] group-hover:text-white transition-colors">
                      <Icon name={item.icon} className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-bold text-[#0B1528] leading-tight truncate">{item.label}</span>
                      <span className="block text-[12px] text-slate-500 leading-tight truncate">{item.desc}</span>
                    </span>
                  </span>
                  <Icon name="chevron-right" className="h-4 w-4 text-slate-400 group-hover:text-[#D92534] shrink-0" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      </AnimatedReveal>

      {/* V1 Operational Modules Summary Strip */}
      {v1Summary && (
        <AnimatedReveal delay={140}>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Link
              href="/modules/help"
              className="rounded-xl bg-white border border-slate-200 shadow-2xs p-4 hover:border-[#0F2447]/40 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Help &amp; Support
                </span>
                <span className="text-[11px] font-semibold text-[#1657D9]">Open Queue →</span>
              </div>
              <div className="mt-2 flex items-baseline gap-3">
                <span className="text-2xl font-extrabold text-[#0B1528] rpihm-tabular">
                  {v1Summary.tickets.open}
                </span>
                <span className="text-xs text-slate-600">
                  open • {v1Summary.tickets.awaitingStaffAction} awaiting action • {v1Summary.tickets.resolved} resolved
                </span>
              </div>
            </Link>

            {v1Summary.admissions && (
              <Link
                href="/modules/students"
                className="rounded-xl bg-white border border-slate-200 shadow-2xs p-4 hover:border-[#0F2447]/40 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Admissions Funnel
                  </span>
                  <span className="text-[11px] font-semibold text-[#1657D9]">Open Funnel →</span>
                </div>
                <div className="mt-2 flex items-baseline gap-3">
                  <span className="text-2xl font-extrabold text-[#0B1528] rpihm-tabular">
                    {v1Summary.admissions.total}
                  </span>
                  <span className="text-xs text-slate-600">
                    applications • {v1Summary.admissions.pendingReview} in review • {v1Summary.admissions.offered} offered • {v1Summary.admissions.converted} converted
                  </span>
                </div>
              </Link>
            )}

            <Link
              href="/modules/attendance"
              className="rounded-xl bg-white border border-slate-200 shadow-2xs p-4 hover:border-[#0F2447]/40 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Leave Management
                </span>
                <span className="text-[11px] font-semibold text-[#1657D9]">Review Leave →</span>
              </div>
              <div className="mt-2 flex items-baseline gap-3">
                <span className="text-2xl font-extrabold text-[#0B1528] rpihm-tabular">
                  {v1Summary.leave.pending}
                </span>
                <span className="text-xs text-slate-600">
                  pending ({v1Summary.leave.studentPending} student, {v1Summary.leave.facultyPending} faculty) • {v1Summary.leave.approved} approved
                </span>
              </div>
            </Link>
          </div>
        </AnimatedReveal>
      )}
    </div>
  );
};
