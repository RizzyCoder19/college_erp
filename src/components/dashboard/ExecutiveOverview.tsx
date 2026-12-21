"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { Icon } from "@/components/common/Icon";
import { AnimatedReveal } from "@/components/common/AnimatedReveal";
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
  totalInvoiced: number;
  totalCollected: number;
  pendingInvoicesCount: number;
  examSubmissions: {
    draft: number;
    submitted: number;
    moderated: number;
    approved: number;
  };
  publishedResultsCount: number;
  pendingDeletionsCount: number;
  attendanceSessionsCount: number;
  publishedNoticesCount: number;
  policySummary: {
    ratified: number;
    provisional: number;
    proposed: number;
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
  currentUser?: {
    fullName: string;
    email: string;
    role: string;
    designation?: string | null;
  };
}

export const ExecutiveOverview: React.FC<ExecutiveOverviewProps> = ({
  initialMetrics,
  integrityAnomalies,
  diagnosticReport,
  enrolmentBreakdown,
  operationalPulse,
  currentUser,
}) => {
  const isPrincipal = currentUser?.role === "SYSTEM_ADMIN";
  const summaryMetrics = [
    {
      id: "students-enrolled",
      label: "Registered Students",
      value: initialMetrics?.studentCount !== undefined ? initialMetrics.studentCount.toLocaleString() : "—",
      caption: "Student master records in database",
      icon: "users",
      category: "academic",
    },
    {
      id: "active-programmes",
      label: "Academic Programmes",
      value: initialMetrics?.programmeCount !== undefined ? initialMetrics.programmeCount.toLocaleString() : "—",
      caption: "Curricular degree & diploma programmes",
      icon: "document-text",
      category: "academic",
    },
    {
      id: "faculty-members",
      label: "Faculty & Staff",
      value: initialMetrics?.staffCount !== undefined ? initialMetrics.staffCount.toLocaleString() : "—",
      caption: "Culinary chefs, professors & staff",
      icon: "users",
      category: "operations",
    },
    {
      id: "classes-today",
      label: "Configured Divisions",
      value: initialMetrics?.divisionCount !== undefined ? initialMetrics.divisionCount.toLocaleString() : "—",
      caption: "Configured class divisions across terms",
      icon: "academic-cap",
      category: "operations",
    },
  ];
  return (
    <div className="space-y-6">
      {/* 1. Welcome Hero Banner with Real Campus Photography Camouflage & Zoom */}
      <AnimatedReveal delay={0}>
        <div className="relative overflow-hidden rounded-2xl border border-slate-200/90 shadow-xs group bg-[#071322]">
          {/* Full-box background camouflage image with smooth cursor hover zoom */}
          <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
            <Image
              src="/images/campus-illuminated-sign.png"
              alt="R. P. Institute of Hospitality & Management Campus Signage"
              fill
              sizes="100vw"
              className="object-cover object-center sm:object-right transition-transform duration-700 ease-out group-hover:scale-110 opacity-90"
              priority
            />
            {/* Camouflage blending: frosted white on left, dark navy institutional vignette on right */}
            <div className="absolute inset-0 bg-gradient-to-r from-white via-white/95 to-white/30 lg:w-[62%] z-10 backdrop-blur-[2px]"></div>
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B1528]/85 via-[#0B1528]/30 to-transparent z-10"></div>
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-[#0B1528]/20 to-[#0B1528]/70 hidden lg:block z-10"></div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[220px] relative z-10">
            {/* Left Hero Content */}
            <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <div className="flex items-center space-x-2 text-xs font-bold text-[#D92534] tracking-wider uppercase">
                  <span className="w-5 h-[2.5px] bg-[#D92534]"></span>
                  <span>WELCOME TO</span>
                </div>

                <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0F172A] mt-1 font-serif">
                  RPIHM <span className="text-[#D92534]">CampusOS</span>
                </h1>

                <h2 className="text-base sm:text-lg font-bold text-slate-800 mt-1">
                  R. P. Institute of Hospitality & Management, Vasai
                </h2>

                <p className="text-sm text-slate-600 mt-2 max-w-xl leading-relaxed">
                  A unified academic and administrative platform for a smarter, well-connected campus experience.
                </p>
              </div>

              {/* 5 Quick Action Module Pills matching reference */}
              <div className="mt-6 flex flex-wrap items-center gap-2">
                <Link
                  href="/modules/students"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-white/90 hover:bg-blue-50 text-slate-700 hover:text-[#1657D9] border border-slate-200/90 hover:border-blue-200 shadow-2xs transition-all cursor-pointer backdrop-blur-xs"
                >
                  <Icon name="users" className="h-3.5 w-3.5 text-[#1657D9]" />
                  <span>Admissions</span>
                </Link>

                <Link
                  href="/modules/academics"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-white/90 hover:bg-blue-50 text-slate-700 hover:text-[#1657D9] border border-slate-200/90 hover:border-blue-200 shadow-2xs transition-all cursor-pointer backdrop-blur-xs"
                >
                  <Icon name="academic-cap" className="h-3.5 w-3.5 text-[#1657D9]" />
                  <span>Academics</span>
                </Link>

                <Link
                  href="/modules/faculty"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-white/90 hover:bg-blue-50 text-slate-700 hover:text-[#1657D9] border border-slate-200/90 hover:border-blue-200 shadow-2xs transition-all cursor-pointer backdrop-blur-xs"
                >
                  <Icon name="briefcase" className="h-3.5 w-3.5 text-[#1657D9]" />
                  <span>Faculty & Staff</span>
                </Link>

                <Link
                  href="/modules/examinations"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-white/90 hover:bg-blue-50 text-slate-700 hover:text-[#1657D9] border border-slate-200/90 hover:border-blue-200 shadow-2xs transition-all cursor-pointer backdrop-blur-xs"
                >
                  <Icon name="document-text" className="h-3.5 w-3.5 text-[#1657D9]" />
                  <span>Examinations</span>
                </Link>

                <Link
                  href="/modules/placements"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-white/90 hover:bg-blue-50 text-slate-700 hover:text-[#1657D9] border border-slate-200/90 hover:border-blue-200 shadow-2xs transition-all cursor-pointer backdrop-blur-xs"
                >
                  <Icon name="award" className="h-3.5 w-3.5 text-[#1657D9]" />
                  <span>Placements</span>
                </Link>
              </div>
            </div>

            {/* Right Hero Wing with Mottos */}
            <div className="lg:col-span-5 relative min-h-[220px] lg:min-h-full p-5 sm:p-6 flex flex-col justify-between items-end text-right z-10 pointer-events-none">
              <div className="text-white space-y-1 drop-shadow-md">
                <div className="text-[11px] font-bold tracking-widest uppercase text-white/95">
                  PEOPLE
                </div>
                <div className="text-[11px] font-bold tracking-widest uppercase text-white/95">
                  PROGRAMMES
                </div>
                <div className="text-[11px] font-bold tracking-widest uppercase text-white/95">
                  PRACTICE
                </div>
                <div className="text-[11px] font-bold tracking-widest uppercase text-white/95">
                  POSSIBILITIES
                </div>
                <div className="w-8 h-[2px] bg-[#D92534] ml-auto mt-1"></div>
              </div>

              <div className="text-amber-100 font-serif italic text-base sm:text-lg drop-shadow-md">
                Learning Beyond Classrooms
              </div>
            </div>
          </div>
        </div>
      </AnimatedReveal>

      {/* 2. Concise Row of Readable Summary Metrics with Camouflage Hover Zoom */}
      <AnimatedReveal delay={100}>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {summaryMetrics.map((metric, idx) => (
            <div
              key={metric.id}
              style={{ transitionDelay: `${idx * 60}ms` }}
              className="relative overflow-hidden rounded-2xl bg-white p-5 border border-slate-200/90 shadow-xs hover:border-[#1657D9]/40 hover:shadow-md transition-all flex flex-col justify-between group"
            >
              {/* Subtle campus camouflage backdrop with hover zoom */}
              <div className="absolute inset-0 z-0 opacity-0 group-hover:opacity-[0.07] transition-opacity duration-500 overflow-hidden pointer-events-none">
                <Image
                  src="/images/campus-illuminated-sign.png"
                  alt=""
                  fill
                  sizes="300px"
                  className="object-cover transition-transform duration-700 ease-out group-hover:scale-115"
                />
              </div>

              <div className="relative z-10 flex items-start justify-between">
                <div>
                  <div className="flex items-center space-x-1.5">
                    <span className="text-xs font-semibold text-slate-500 block">
                      {metric.label}
                    </span>
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                      Live DB
                    </span>
                  </div>
                  <div className="mt-2 text-2xl sm:text-3xl font-extrabold text-[#0F172A] tracking-tight">
                    {metric.value}
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-blue-50 text-[#1657D9] border border-blue-100 group-hover:bg-[#1657D9] group-hover:text-white transition-colors">
                  <Icon name={metric.icon} className="h-5 w-5" />
                </div>
              </div>

              <div className="relative z-10 mt-3 pt-2.5 border-t border-slate-100 text-xs text-slate-500">
                {metric.caption}
              </div>
            </div>
          ))}
        </div>
      </AnimatedReveal>

      {/* 2.5 Daily Operations & Academic Integrity Monitor Card */}
      <AnimatedReveal delay={150}>
        <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-5 relative overflow-hidden group">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div className="flex items-center space-x-3">
              <div className="p-2.5 rounded-xl bg-blue-50 text-[#1657D9] border border-blue-100">
                <Icon name="shield-check" className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center space-x-2">
                  <h3 className="text-sm font-bold text-slate-900 font-serif">
                    Daily Administrative Operations & Integrity Monitor
                  </h3>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Active System
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Real-time database integrity audit, role authorizations, and operational navigation shortcuts
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-2">
              <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-3 py-1 rounded-lg border border-slate-200">
                Active Session:{" "}
                <strong className="text-slate-900">
                  {currentUser
                    ? `${currentUser.fullName} (${currentUser.role === "SYSTEM_ADMIN" ? "System Admin" : currentUser.role === "ACADEMIC_ADMIN" ? "Academic Admin" : currentUser.role})${currentUser.designation ? ` - ${currentUser.designation}` : ""}`
                    : "Authorized User"}
                </strong>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mt-4">
            {/* Left: Integrity Exceptions / Status */}
            <div className="lg:col-span-7 space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Academic Placement Consistency & Active Enrolment Diagnostic
              </span>

              {diagnosticReport?.status === "DIAGNOSTIC_FAILED" ? (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start space-x-2.5">
                  <Icon name="alert-triangle" className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
                  <div>
                    <span className="font-semibold block">Placement Diagnostic Incomplete</span>
                    <span className="text-[11px] text-amber-700">
                      {diagnosticReport.error || "Unable to complete automated enrolment hierarchy verification at this time."}
                    </span>
                  </div>
                </div>
              ) : (diagnosticReport?.anomalies && diagnosticReport.anomalies.length > 0) ||
                (integrityAnomalies && integrityAnomalies.length > 0) ? (
                ((diagnosticReport?.anomalies && diagnosticReport.anomalies.length > 0)
                  ? diagnosticReport.anomalies
                  : integrityAnomalies || []
                ).map((anom, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start space-x-2.5">
                      <span className="w-2 h-2 rounded-full bg-amber-500 mt-1 shrink-0"></span>
                      <div>
                        <div className="flex items-center space-x-2">
                          <strong className="text-amber-950 font-semibold">{anom.studentRoll}</strong>
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-amber-200/60 text-amber-900">
                            PRN: {anom.studentPrn}
                          </span>
                          <span className="text-[10px] text-amber-700 font-mono">
                            {anom.programmeCode} - Sem {anom.semesterNumber} ({anom.divisionName})
                          </span>
                        </div>
                        <p className="text-amber-800 text-[11px] mt-0.5">{anom.description}</p>
                      </div>
                    </div>
                    <Link
                      href="/modules/students"
                      className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-[11px] shadow-2xs transition-colors shrink-0"
                    >
                      <span>Review in Roster</span>
                      <Icon name="arrow-right" className="h-3 w-3" />
                    </Link>
                  </div>
                ))
              ) : diagnosticReport?.status === "VERIFIED_CLEAN" ? (
                <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200 text-xs text-emerald-800 flex items-center space-x-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                  <span>
                    Verified clean: All {diagnosticReport.totalEnrolmentsChecked !== undefined ? `${diagnosticReport.totalEnrolmentsChecked} ` : ""}checked student enrolment records {enrolmentBreakdown?.statusBreakdownText ? `(${enrolmentBreakdown.statusBreakdownText}) ` : ""}conform to configured institutional placement hierarchies.
                  </span>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center space-x-2">
                  <span className="w-2 h-2 rounded-full bg-slate-400"></span>
                  <span>Enrolment placement check pending verification.</span>
                </div>
              )}
            </div>

            {/* Right: Operational Shortcuts */}
            <div className="lg:col-span-5 space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Authorized Quick Workflows
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Link
                  href="/modules/students"
                  className="p-3 rounded-xl bg-slate-50 hover:bg-blue-50/60 border border-slate-200 hover:border-blue-200 transition-all group flex items-center space-x-2.5"
                >
                  <div className="p-2 rounded-lg bg-white text-[#1657D9] shadow-2xs group-hover:bg-[#1657D9] group-hover:text-white transition-colors">
                    <Icon name="users" className="h-4 w-4" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-slate-800 group-hover:text-[#1657D9] block">
                      Student Dossiers
                    </span>
                    <span className="text-[10px] text-slate-400 block">Manage & verify enrolments</span>
                  </div>
                </Link>

                <Link
                  href="/modules/faculty"
                  className="p-3 rounded-xl bg-slate-50 hover:bg-blue-50/60 border border-slate-200 hover:border-blue-200 transition-all group flex items-center space-x-2.5"
                >
                  <div className="p-2 rounded-lg bg-white text-[#1657D9] shadow-2xs group-hover:bg-[#1657D9] group-hover:text-white transition-colors">
                    <Icon name="briefcase" className="h-4 w-4" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-slate-800 group-hover:text-[#1657D9] block">
                      Faculty Directory
                    </span>
                    <span className="text-[10px] text-slate-400 block">Staff & teaching assignments</span>
                  </div>
                </Link>

                <Link
                  href="/modules/academics"
                  className="p-3 rounded-xl bg-slate-50 hover:bg-blue-50/60 border border-slate-200 hover:border-blue-200 transition-all group flex items-center space-x-2.5 sm:col-span-2"
                >
                  <div className="p-2 rounded-lg bg-white text-[#1657D9] shadow-2xs group-hover:bg-[#1657D9] group-hover:text-white transition-colors">
                    <Icon name="academic-cap" className="h-4 w-4" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-slate-800 group-hover:text-[#1657D9] block">
                      Academic Programmes Console
                    </span>
                    <span className="text-[10px] text-slate-400 block">Active programmes, terms, cohorts & curriculum</span>
                  </div>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </AnimatedReveal>

      {/* 2.75 Role-Tailored Institutional Operations Pulse */}
      {operationalPulse && (
        <AnimatedReveal delay={175}>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {/* Finance Collection */}
            <Link
              href="/modules/finance"
              className="rounded-2xl bg-white border border-slate-200/90 p-4 shadow-xs hover:border-[#1657D9]/40 transition-all group"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Fee Collection Pulse
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-[#1657D9]">
                  {operationalPulse.totalInvoiced > 0
                    ? `${Math.round((operationalPulse.totalCollected / operationalPulse.totalInvoiced) * 100)}%`
                    : "0%"}
                </span>
              </div>
              <div className="mt-2 text-lg font-bold text-[#0B192C]">
                ₹{operationalPulse.totalCollected.toLocaleString("en-IN")}
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                of ₹{operationalPulse.totalInvoiced.toLocaleString("en-IN")} invoiced •{" "}
                {operationalPulse.pendingInvoicesCount} pending/overdue
              </p>
            </Link>

            {/* Examination Moderation & Publication */}
            <Link
              href="/modules/examinations"
              className="rounded-2xl bg-white border border-slate-200/90 p-4 shadow-xs hover:border-[#1657D9]/40 transition-all group"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Examination Pipeline
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                  {operationalPulse.examSubmissions.approved} Approved
                </span>
              </div>
              <div className="mt-2 text-lg font-bold text-[#0B192C]">
                {operationalPulse.examSubmissions.submitted + operationalPulse.examSubmissions.moderated} Pending Review
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {operationalPulse.examSubmissions.draft} draft • {operationalPulse.publishedResultsCount} published dossiers
              </p>
            </Link>

            {/* Academic Council Policy & Governance */}
            <Link
              href="/modules/settings"
              className="rounded-2xl bg-white border border-slate-200/90 p-4 shadow-xs hover:border-[#1657D9]/40 transition-all group"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  {isPrincipal ? "Principal Governance Gate" : "Academic Policy & Requests"}
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    operationalPulse.policySummary.ratified > 0
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-amber-50 text-amber-800"
                  }`}
                >
                  {operationalPulse.policySummary.ratified > 0 ? "Ratified" : "UNRATIFIED-PROTOTYPE"}
                </span>
              </div>
              <div className="mt-2 text-lg font-bold text-[#0B192C]">
                {operationalPulse.pendingDeletionsCount} Deletion Request{operationalPulse.pendingDeletionsCount === 1 ? "" : "s"}
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {operationalPulse.policySummary.provisional} provisional • {operationalPulse.policySummary.proposed} proposed policies
              </p>
            </Link>

            {/* Attendance & Campus Notices */}
            <Link
              href="/modules/attendance"
              className="rounded-2xl bg-white border border-slate-200/90 p-4 shadow-xs hover:border-[#1657D9]/40 transition-all group"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Daily Operations
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                  Live Telemetry
                </span>
              </div>
              <div className="mt-2 text-lg font-bold text-[#0B192C]">
                {operationalPulse.attendanceSessionsCount} Attendance Sessions
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {operationalPulse.publishedNoticesCount} active published institutional notices
              </p>
            </Link>
          </div>
        </AnimatedReveal>
      )}

      {/* 3. Middle 3-Column Section: Academic Standing, System Architecture, Institutional Notices */}
      <AnimatedReveal delay={200}>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Column 1: Academic Standing & Term Calendar */}
          <div className="relative overflow-hidden rounded-2xl bg-white p-5 border border-slate-200/90 shadow-xs flex flex-col justify-between group hover:border-[#1657D9]/40 hover:shadow-md transition-all">
            <div className="relative z-10">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center space-x-2">
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-blue-50 text-[#1657D9] border border-blue-100">
                    AY 2026 – 2027
                  </span>
                  <h3 className="text-[15px] font-bold text-slate-900">
                    Academic Standing
                  </h3>
                </div>
                <Link
                  href="/modules/academics"
                  className="text-xs font-semibold text-[#1657D9] hover:underline flex items-center space-x-1"
                >
                  <span>View Details</span>
                  <Icon name="arrow-right" className="h-3 w-3" />
                </Link>
              </div>

              <div className="mt-4 space-y-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Institutional Framework
                  </span>
                  <p className="font-semibold text-slate-800">
                    Curricular Guidelines & Schemes
                  </p>
                  <p className="text-[11px] text-slate-500">
                    University of Mumbai baseline guidelines & CBCS credit schemes (Configured in system curriculum; formal university circular verification pending).
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Term Status
                  </span>
                  <p className="font-semibold text-slate-800">
                    Term I (Odd Semesters) in Session
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {enrolmentBreakdown?.semesterDistributionText || "AY 2026-27: Enrolment distribution derived from database query."}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
              <span>R. P. Institute of Hospitality & Management</span>
              <span className="text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded">Active Term</span>
            </div>
          </div>

          {/* Column 2: Infrastructure & Database Engine */}
          <div className="relative overflow-hidden rounded-2xl bg-white p-5 border border-slate-200/90 shadow-xs flex flex-col justify-between group hover:border-[#1657D9]/40 hover:shadow-md transition-all">
            <div className="relative z-10">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center space-x-2">
                  <Icon name="shield-check" className="h-5 w-5 text-[#1657D9]" />
                  <h3 className="text-[15px] font-bold text-slate-900">
                    System Architecture
                  </h3>
                </div>
                <Link
                  href="/modules/settings"
                  className="text-xs font-semibold text-[#1657D9] hover:underline flex items-center space-x-1"
                >
                  <span>Diagnostics</span>
                  <Icon name="arrow-right" className="h-3 w-3" />
                </Link>
              </div>

              <div className="mt-4 space-y-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Core Database
                  </span>
                  <p className="font-semibold text-slate-800">
                    SQLite Transactional Core
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Restrictive foreign key validation enforced (`onDelete: Restrict`).
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Role Boundaries & Isolation
                  </span>
                  <p className="font-semibold text-slate-800">
                    Strict Portal Partitioning
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Student & Faculty self-service portals partitioned from administrative routes.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
              <span>Campus Facility</span>
              <span className="text-slate-600 font-semibold">Vasai (West), Palghar</span>
            </div>
          </div>

          {/* Column 3: Institutional Notices & Circulars */}
          <div className="relative overflow-hidden rounded-2xl bg-white p-5 border border-slate-200/90 shadow-xs flex flex-col justify-between group hover:border-[#1657D9]/40 hover:shadow-md transition-all">
            <div className="relative z-10">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center space-x-2">
                  <Icon name="bell" className="h-5 w-5 text-[#D92534]" />
                  <h3 className="text-[15px] font-bold text-slate-900">
                    Notices & Circulars
                  </h3>
                </div>
                <Link
                  href="/modules/notices"
                  className="text-xs font-semibold text-[#1657D9] hover:underline flex items-center space-x-1"
                >
                  <span>View All</span>
                  <Icon name="arrow-right" className="h-3 w-3" />
                </Link>
              </div>

              <div className="mt-4 p-5 rounded-xl bg-slate-50/80 border border-slate-100 text-center space-y-2">
                <div className="inline-flex p-2.5 rounded-full bg-blue-50 text-[#1657D9]">
                  <Icon name="bell" className="h-5 w-5" />
                </div>
                <div className="text-lg font-extrabold text-[#0F172A]">
                  {operationalPulse ? operationalPulse.publishedNoticesCount.toLocaleString("en-IN") : "—"}
                </div>
                <div className="text-xs font-bold text-slate-700">
                  {operationalPulse && operationalPulse.publishedNoticesCount > 0
                    ? "Published Institutional Notices"
                    : "No Published Notices Yet"}
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed max-w-xs mx-auto">
                  {operationalPulse && operationalPulse.publishedNoticesCount > 0
                    ? "Live count from the Institutional Notices registry. Open View All to read circulars, acknowledgements, and targeting."
                    : "Create and publish campus-wide, department, or programme circulars from the Notices workspace."}
                </p>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
              <span>Institutional Notices Registry</span>
              <span className="text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200/60">
                Live DB
              </span>
            </div>
          </div>
        </div>
      </AnimatedReveal>

      {/* Reference-inspired Quick Actions Grid (All real routes, role-appropriate) */}
      <AnimatedReveal delay={250}>
        <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-[15px] font-bold text-slate-900">Quick Actions</h3>
              <p className="text-xs text-slate-500">
                Direct shortcuts to active institutional workflows
              </p>
            </div>
            <Link
              href="/modules/help"
              className="text-xs font-semibold text-[#1657D9] hover:underline flex items-center gap-1"
            >
              <Icon name="question-mark-circle" className="h-3.5 w-3.5" />
              <span>Help &amp; Support Center</span>
            </Link>
          </div>

          <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: "Students", desc: "Directory & dossiers", href: "/modules/students", icon: "users" },
              { label: "Take Attendance", desc: "Sessions & register", href: "/modules/attendance", icon: "check-circle" },
              { label: "Finance & Fees", desc: "Invoices & receipts", href: "/modules/finance", icon: "currency-rupee" },
              { label: "Examinations", desc: "Marks & moderation", href: "/modules/examinations", icon: "document-text" },
              { label: "Reports", desc: "Analytics & CSV", href: "/modules/reports", icon: "chart-bar" },
              { label: "Academic Calendar", desc: "Terms & events", href: "/modules/calendar", icon: "calendar" },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="group flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-center hover:border-[#0F2447]/30 hover:bg-white hover:shadow-xs transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2447]/30"
              >
                <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#1657D9] border border-slate-200/80 group-hover:bg-[#0F2447] group-hover:text-white group-hover:border-[#0F2447] transition-colors">
                  <Icon name={item.icon} className="h-5 w-5" />
                </div>
                <span className="text-xs font-bold text-slate-900">{item.label}</span>
                <span className="text-[11px] text-slate-500 mt-0.5">{item.desc}</span>
              </Link>
            ))}
          </div>
        </div>
      </AnimatedReveal>
    </div>
  );
};
