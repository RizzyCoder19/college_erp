"use client";

import React, { useState, useEffect, useTransition, useMemo } from "react";
import { useAcademicYear } from "@/components/layout/AcademicYearContext";
import { TactileButton } from "@/components/ui/tactile";
import { GlassSurface } from "@/components/ui/glass";
import {
  getReportFilterOptionsAction,
  getAttendanceSummaryReportAction,
  getStudentAttendanceRegisterAction,
  getExamResultsReportAction,
  getFinanceCollectionReportAction,
  getDefaultersReportAction,
  getProgrammeEnrolmentReportAction,
  getFacultyAssignmentWorkloadReportAction,
  getPlacementSummaryReportAction,
} from "@/lib/actions/reports";
import { buildCsvDocument } from "@/lib/utils/csv";
import { V1OperationalReportsPanel } from "./V1OperationalReportsPanel";
import type {
  ReportFilterOptions,
  AttendanceSummaryItem,
  StudentAttendanceRegisterItem,
  ExamResultReportItem,
  FinanceCollectionReportData,
  DefaulterReportItem,
  ProgrammeEnrolmentReportItem,
  FacultyWorkloadReportData,
  PlacementSummaryReportData,
} from "@/lib/dal/reportsRepository";

type ReportType =
  | "ATTENDANCE_SUMMARY"
  | "ATTENDANCE_REGISTER"
  | "EXAM_RESULTS"
  | "FINANCE_COLLECTION"
  | "STUDENT_DEFAULTERS"
  | "PROGRAMME_ENROLMENT"
  | "FACULTY_WORKLOAD"
  | "PLACEMENT_SUMMARY";

// RFC 4180 CSV escaping helper
function toCsvCell(val: unknown): string {
  if (val === null || val === undefined) return '""';
  const str = String(val).replace(/"/g, '""');
  return `"${str}"`;
}

// Embedded SVG icon helper for zero-dependency reliability
function SvgIcon({ name, className = "w-4 h-4" }: { name: string; className?: string }) {
  switch (name) {
    case "table":
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 016 3.75h12A2.25 2.25 0 0120.25 6v12A2.25 2.25 0 0118 20.25H6A2.25 2.25 0 013.75 18V6zM3.75 10.5h16.5M3.75 15h16.5M9.75 3.75v16.5M14.25 3.75v16.5" />
        </svg>
      );
    case "download":
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.5V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
        </svg>
      );
    case "refresh":
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
        </svg>
      );
    case "filter":
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 3c2.755 0 5.455.232 8.083.678.533.09.917.556.917 1.096v1.044a2.25 2.25 0 01-.659 1.591l-5.432 5.432a2.25 2.25 0 00-.659 1.591v2.927a2.25 2.25 0 01-1.244 2.013L9.75 21v-6.568a2.25 2.25 0 00-.659-1.591L3.659 7.409A2.25 2.25 0 013 5.818V4.774c0-.54.384-1.006.917-1.096A48.32 48.32 0 0112 3z" />
        </svg>
      );
    case "check":
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
        </svg>
      );
    case "alert":
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
        </svg>
      );
    case "academic":
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4.26 10.147a60.436 60.436 0 00-.491 6.347A48.627 48.627 0 0112 20.904a48.627 48.627 0 018.232-4.41 60.46 60.46 0 00-.491-6.347m-15.482 0a50.57 50.57 0 00-2.658-.813A59.905 59.905 0 0112 3.493a59.902 59.902 0 0110.399 5.84c-.896.248-1.783.52-2.658.814m-15.482 0A50.697 50.697 0 0112 13.489a50.702 50.702 0 017.74-3.342M6.75 15a.75.75 0 100-1.5.75.75 0 000 1.5zm0 0v-3.675A55.378 55.378 0 0112 8.443m-5.25 6.557q.276.082.556.16" />
        </svg>
      );
    case "x-circle":
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 9.75l4.5 4.5m0-4.5l-4.5 4.5M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      );
    default:
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
        </svg>
      );
  }
}

const REPORT_CATALOGUE: Array<{
  id: ReportType;
  category: string;
  label: string;
  description: string;
  icon: string;
}> = [
    {
      id: "ATTENDANCE_SUMMARY",
      category: "Attendance",
      label: "Attendance Summary",
      description: "Subject & division session totals and attendance rates.",
      icon: "table",
    },
    {
      id: "ATTENDANCE_REGISTER",
      category: "Attendance",
      label: "Attendance Register",
      description: "Student-wise attendance counts vs 75% reference threshold.",
      icon: "table",
    },
    {
      id: "EXAM_RESULTS",
      category: "Examinations",
      label: "Examination Gazette",
      description: "Compiled marks, SGPA, grades & publication status.",
      icon: "academic",
    },
    {
      id: "FINANCE_COLLECTION",
      category: "Finance",
      label: "Fee Collections",
      description: "Invoice demand, receipts collected & payment methods.",
      icon: "table",
    },
    {
      id: "STUDENT_DEFAULTERS",
      category: "Finance",
      label: "Fee Defaulters",
      description: "Students with outstanding billed invoice balances.",
      icon: "alert",
    },
    {
      id: "PROGRAMME_ENROLMENT",
      category: "Enrolment",
      label: "Programme Cohorts",
      description: "Programme-wise active enrolments & demographics.",
      icon: "academic",
    },
    {
      id: "FACULTY_WORKLOAD",
      category: "Faculty",
      label: "Faculty Workload",
      description: "Authoritative teaching assignments & weekly hours.",
      icon: "table",
    },
    {
      id: "PLACEMENT_SUMMARY",
      category: "Placements",
      label: "Placement Summary",
      description: "Employers, active drives & application status counts.",
      icon: "academic",
    },
  ];

export default function ReportsView() {
  const { selectedYear, selectedYearCode } = useAcademicYear();
  const selectedYearId = selectedYear?.id || "";
  const [selectedReport, setSelectedReport] = useState<ReportType>("ATTENDANCE_SUMMARY");
  const [isPending, startTransition] = useTransition();

  // Filter selections
  const [programmeId, setProgrammeId] = useState<string>("all");
  const [semesterId, setSemesterId] = useState<string>("all");
  const [divisionId, setDivisionId] = useState<string>("all");
  const [examSessionId, setExamSessionId] = useState<string>("all");
  const [localAcademicYearId, setLocalAcademicYearId] = useState<string>("");
  const academicYearId = selectedYearId || localAcademicYearId;

  // Metadata filter options
  const [filterOptions, setFilterOptions] = useState<ReportFilterOptions | null>(null);

  // Data states
  const [attendanceSummary, setAttendanceSummary] = useState<AttendanceSummaryItem[]>([]);
  const [attendanceRegister, setAttendanceRegister] = useState<StudentAttendanceRegisterItem[]>([]);
  const [examResults, setExamResults] = useState<ExamResultReportItem[]>([]);
  const [financeReport, setFinanceReport] = useState<FinanceCollectionReportData | null>(null);
  const [defaulters, setDefaulters] = useState<DefaulterReportItem[]>([]);
  const [programmeEnrolment, setProgrammeEnrolment] = useState<ProgrammeEnrolmentReportItem[]>([]);
  const [workloadReport, setWorkloadReport] = useState<FacultyWorkloadReportData | null>(null);
  const [placementReport, setPlacementReport] = useState<PlacementSummaryReportData | null>(null);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [generatedAt, setGeneratedAt] = useState<Date>(new Date());

  // Check if any filter is active
  const isFiltered =
    programmeId !== "all" ||
    semesterId !== "all" ||
    divisionId !== "all" ||
    examSessionId !== "all";

  // Reset filters
  const handleResetFilters = () => {
    setProgrammeId("all");
    setSemesterId("all");
    setDivisionId("all");
    setExamSessionId("all");
  };

  // Change tab with clean filter reset to prevent empty-set trapped states
  const handleSelectTab = (tabId: ReportType) => {
    setSelectedReport(tabId);
    handleResetFilters();
  };

  // Initial load: Fetch filter options
  useEffect(() => {
    startTransition(async () => {
      try {
        const res = await getReportFilterOptionsAction();
        if (res.success && res.data) {
          setFilterOptions(res.data);
          if (res.data.academicYears.length > 0) {
            const currentYear = res.data.academicYears.find((y) => y.isCurrent) || res.data.academicYears[0];
            setLocalAcademicYearId(currentYear.id);
          }
        }
      } catch (err: unknown) {
        setErrorMessage(err instanceof Error ? err.message : "Failed to load report filters.");
      }
    });
  }, []);

  // Filtered and disambiguated semester options
  const availableSemesters = React.useMemo(() => {
    if (!filterOptions) return [];
    if (!programmeId || programmeId === "all") {
      return filterOptions.semesters.map((s) => {
        const prog = filterOptions.programmes.find((p) => p.id === s.programmeId);
        return {
          ...s,
          label: prog ? `${prog.code} - Sem ${s.semesterNumber}` : `Sem ${s.semesterNumber}`,
        };
      });
    }
    return filterOptions.semesters
      .filter((s) => s.programmeId === programmeId)
      .map((s) => ({
        ...s,
        label: `Semester ${s.semesterNumber}`,
      }));
  }, [filterOptions, programmeId]);

  // Filtered and disambiguated division options
  const availableDivisions = React.useMemo(() => {
    if (!filterOptions) return [];
    if (!semesterId || semesterId === "all") {
      return filterOptions.divisions.map((d) => {
        const sem = filterOptions.semesters.find((s) => s.id === d.semesterId);
        const prog = sem ? filterOptions.programmes.find((p) => p.id === sem.programmeId) : null;
        return {
          ...d,
          label: prog && sem ? `${prog.code} S${sem.semesterNumber} - Div ${d.name}` : `Div ${d.name}`,
        };
      });
    }
    return filterOptions.divisions
      .filter((d) => d.semesterId === semesterId)
      .map((d) => ({
        ...d,
        label: `Division ${d.name}`,
      }));
  }, [filterOptions, semesterId]);

  // Fetch report data on report type or filter change
  const fetchReportData = React.useCallback(() => {
    setErrorMessage(null);
    startTransition(async () => {
      try {
        const params = {
          programmeId: programmeId !== "all" ? programmeId : undefined,
          semesterId: semesterId !== "all" ? semesterId : undefined,
          divisionId: divisionId !== "all" ? divisionId : undefined,
          examSessionId: examSessionId !== "all" ? examSessionId : undefined,
          academicYearId: academicYearId || undefined,
        };

        if (selectedReport === "ATTENDANCE_SUMMARY") {
          const res = await getAttendanceSummaryReportAction(params);
          if (res.success && res.data) setAttendanceSummary(res.data);
          else setErrorMessage(res.error || "Failed to fetch attendance summary.");
        } else if (selectedReport === "ATTENDANCE_REGISTER") {
          const res = await getStudentAttendanceRegisterAction(params);
          if (res.success && res.data) setAttendanceRegister(res.data);
          else setErrorMessage(res.error || "Failed to fetch student attendance register.");
        } else if (selectedReport === "EXAM_RESULTS") {
          const res = await getExamResultsReportAction(params);
          if (res.success && res.data) setExamResults(res.data);
          else setErrorMessage(res.error || "Failed to fetch exam results.");
        } else if (selectedReport === "FINANCE_COLLECTION") {
          const res = await getFinanceCollectionReportAction(params);
          if (res.success && res.data) setFinanceReport(res.data);
          else setErrorMessage(res.error || "Failed to fetch fee collection report.");
        } else if (selectedReport === "STUDENT_DEFAULTERS") {
          const res = await getDefaultersReportAction(params);
          if (res.success && res.data) setDefaulters(res.data);
          else setErrorMessage(res.error || "Failed to fetch defaulters report.");
        } else if (selectedReport === "PROGRAMME_ENROLMENT") {
          const res = await getProgrammeEnrolmentReportAction({
            academicYearId: academicYearId || undefined,
          });
          if (res.success && res.data) setProgrammeEnrolment(res.data);
          else setErrorMessage(res.error || "Failed to fetch programme enrolment report.");
        } else if (selectedReport === "FACULTY_WORKLOAD") {
          const res = await getFacultyAssignmentWorkloadReportAction({
            academicYearId: academicYearId || undefined,
          });
          if (res.success && res.data) setWorkloadReport(res.data);
          else {
            setWorkloadReport(null);
            setErrorMessage(res.error || "Failed to fetch faculty workload report.");
          }
        } else if (selectedReport === "PLACEMENT_SUMMARY") {
          const res = await getPlacementSummaryReportAction();
          if (res.success && res.data) setPlacementReport(res.data);
          else {
            setPlacementReport(null);
            setErrorMessage(res.error || "Failed to fetch placement summary report.");
          }
        }
        setGeneratedAt(new Date());
      } catch (err: unknown) {
        setErrorMessage(err instanceof Error ? err.message : "Failed to generate report.");
      }
    });
  }, [selectedReport, programmeId, semesterId, divisionId, examSessionId, academicYearId]);

  useEffect(() => {
    fetchReportData();
  }, [fetchReportData]);

  // Export to CSV helper with RFC 4180 escaping
  const handleExportCSV = () => {
    let csvContent = "";
    const filename = `CampusOS_${selectedReport}_${new Date().toISOString().slice(0, 10)}.csv`;

    if (selectedReport === "ATTENDANCE_SUMMARY") {
      csvContent = "Subject Code,Subject Title,Programme,Semester,Division,Faculty,Total Sessions,Total Marks Count,Present,Late,Absent,Excused,Avg Attendance Rate %\n";
      attendanceSummary.forEach((r) => {
        csvContent += `${toCsvCell(r.subjectCode)},${toCsvCell(r.subjectTitle)},${toCsvCell(r.programmeCode)},"Sem ${r.semesterNumber}",${toCsvCell(r.divisionName)},${toCsvCell(r.facultyName)},${r.totalSessions},${r.totalMarksCount},${r.presentCount},${r.lateCount},${r.absentCount},${r.excusedCount},"${r.averageAttendanceRate.toFixed(1)}%"\n`;
      });
    } else if (selectedReport === "ATTENDANCE_REGISTER") {
      csvContent = "Roll No,PRN,Student Name,Programme,Semester,Division,Sessions Held,Attended (Present+Late),Absent,Excused,Attendance %,Exam Eligibility (>=75% Ref)\n";
      attendanceRegister.forEach((r) => {
        const elig = r.totalSessionsHeld === 0 ? "NOT_EVALUATED" : r.isEligibleForExams ? "ELIGIBLE" : "SHORTAGE";
        csvContent += `${toCsvCell(r.rollNumber)},${toCsvCell(r.prn)},${toCsvCell(r.fullName)},${toCsvCell(r.programmeCode)},"Sem ${r.semesterNumber}",${toCsvCell(r.divisionName)},${r.totalSessionsHeld},${r.sessionsAttended},${r.sessionsAbsent},${r.sessionsExcused},"${r.attendancePercentage.toFixed(1)}%",${toCsvCell(elig)}\n`;
      });
    } else if (selectedReport === "EXAM_RESULTS") {
      csvContent = "Exam Session,Roll No,PRN,Student Name,Programme,Semester,Total Max Marks,Marks Obtained,Percentage,SGPA,Grade,Result Status,Approval Status\n";
      examResults.forEach((r) => {
        csvContent += `${toCsvCell(r.sessionCode)},${toCsvCell(r.rollNumber)},${toCsvCell(r.prn)},${toCsvCell(r.studentName)},${toCsvCell(r.programmeCode)},"Sem ${r.semesterNumber}",${r.totalMaxMarks},${r.totalMarksObtained ?? "N/A"},${r.percentage !== null ? `"${r.percentage.toFixed(1)}%"` : '"N/A"'},${r.sgpa ?? "N/A"},${toCsvCell(r.letterGrade ?? "N/A")},${toCsvCell(r.resultStatus)},${toCsvCell(r.approvalStatus)}\n`;
      });
    } else if (selectedReport === "FINANCE_COLLECTION") {
      csvContent = "Invoice No,Roll No,Student Name,Programme,Total Demand (INR),Paid Amount (INR),Outstanding Balance (INR),Status,Due Date,Receipts Count,Last Payment Date\n";
      if (financeReport) {
        financeReport.items.forEach((r) => {
          csvContent += `${toCsvCell(r.invoiceNumber)},${toCsvCell(r.rollNumber)},${toCsvCell(r.studentName)},${toCsvCell(r.programmeCode)},${r.totalDemand},${r.totalPaid},${r.outstandingBalance},${toCsvCell(r.status)},${toCsvCell(new Date(r.dueDate).toISOString().slice(0, 10))},${r.receiptCount},${toCsvCell(r.lastPaymentDate ? new Date(r.lastPaymentDate).toISOString().slice(0, 10) : "N/A")}\n`;
        });
      }
    } else if (selectedReport === "STUDENT_DEFAULTERS") {
      csvContent = "Roll No,Student Name,Programme,Semester,Total Demand (INR),Paid Amount (INR),Outstanding Balance (INR),Status,Guardian Name,Guardian Phone\n";
      defaulters.forEach((r) => {
        csvContent += `${toCsvCell(r.rollNumber)},${toCsvCell(r.fullName)},${toCsvCell(r.programmeCode)},${toCsvCell(r.semesterNumber ? `Sem ${r.semesterNumber}` : "N/A")},${r.totalDemand},${r.totalPaid},${r.outstandingBalance},${toCsvCell(r.status)},${toCsvCell(r.guardianName ?? "N/A")},${toCsvCell(r.guardianPhone ?? "N/A")}\n`;
      });
    } else if (selectedReport === "PROGRAMME_ENROLMENT") {
      csvContent = "Programme Code,Programme Name,Degree Level,Duration (Years),Total Semesters,Total Students,Active Enrolments,Male,Female,Other\n";
      programmeEnrolment.forEach((r) => {
        csvContent += `${toCsvCell(r.code)},${toCsvCell(r.name)},${toCsvCell(r.degreeLevel)},${r.durationYears},${r.totalSemesters},${r.totalEnrolled},${r.activeEnrolments},${r.maleCount},${r.femaleCount},${r.otherCount}\n`;
      });
    } else if (selectedReport === "FACULTY_WORKLOAD") {
      const headers = [
        "Employee ID",
        "Faculty Name",
        "Department",
        "Designation",
        "Assignments",
        "Total Weekly Hours",
      ];
      const rows = (workloadReport?.items ?? []).map((item) => [
        item.employeeId,
        item.fullName,
        item.departmentName,
        item.designation,
        item.assignmentCount,
        item.totalWeeklyHours,
      ]);
      csvContent = buildCsvDocument(headers, rows);
    } else if (selectedReport === "PLACEMENT_SUMMARY") {
      const headers = ["Drive Title", "Employer", "Drive Status", "Applications"];
      const rows = (placementReport?.drives ?? []).map((drive) => [
        drive.title,
        drive.employerName,
        drive.status,
        drive.applicationCount,
      ]);
      csvContent = buildCsvDocument(headers, rows);
    }

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const activeReportMeta = useMemo(
    () => REPORT_CATALOGUE.find((r) => r.id === selectedReport) || REPORT_CATALOGUE[0],
    [selectedReport]
  );

  // Derived real summaries for visual breakdowns (strictly from loaded data)
  const attendanceRegisterStats = useMemo(() => {
    let evaluated = 0;
    let eligible = 0;
    let shortage = 0;
    let noSessions = 0;
    for (const s of attendanceRegister) {
      if (s.totalSessionsHeld === 0) noSessions++;
      else {
        evaluated++;
        if (s.isEligibleForExams) eligible++;
        else shortage++;
      }
    }
    return { total: attendanceRegister.length, evaluated, eligible, shortage, noSessions };
  }, [attendanceRegister]);

  const programmeChartStats = useMemo(() => {
    const totalStudents = programmeEnrolment.reduce((acc, p) => acc + p.totalEnrolled, 0);
    const totalActive = programmeEnrolment.reduce((acc, p) => acc + p.activeEnrolments, 0);
    const maxCount = Math.max(1, ...programmeEnrolment.map((p) => p.totalEnrolled));
    return { totalStudents, totalActive, maxCount };
  }, [programmeEnrolment]);

  const examResultStats = useMemo(() => {
    let published = 0;
    let provisional = 0;
    let passed = 0;
    let atkt = 0;
    let failed = 0;
    for (const r of examResults) {
      if (r.approvalStatus === "PUBLISHED") published++;
      else provisional++;
      if (r.resultStatus === "PASSED") passed++;
      else if (r.resultStatus === "ATKT") atkt++;
      else failed++;
    }
    return { total: examResults.length, published, provisional, passed, atkt, failed };
  }, [examResults]);

  return (
    <div className="space-y-5">
      {/* Studio Header */}
      <div className="rounded-2xl rpihm-glass-panel p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] font-bold bg-[#0B1528] text-white">
                <SvgIcon name="academic" className="w-3.5 h-3.5 text-red-300" />
                <span>Institutional Analytics Studio</span>
              </span>
              {selectedYearCode && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-semibold bg-blue-50 text-[#1657D9] border border-blue-200">
                  AY {selectedYearCode}
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold font-serif tracking-tight text-[#0B1528]">
              Reports &amp; Institutional Intelligence
            </h1>
            <p className="text-[13px] text-slate-600 max-w-2xl">
              Live analytical reports computed directly from institutional attendance, examination, finance, and enrolment records.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <GlassSurface className="hidden sm:inline-flex items-center px-3.5 py-2 rounded-xl border border-slate-200/80 text-[12px] rpihm-tabular">
              <span className="text-slate-600">
                Catalogue: <strong className="text-[#0B1528]">{REPORT_CATALOGUE.length} Reports</strong>
              </span>
              <span className="mx-2 text-slate-300" aria-hidden="true">|</span>
              <span className="text-slate-500">
                {generatedAt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
              </span>
            </GlassSurface>

            <TactileButton
              variant="secondary"
              size="md"
              onClick={fetchReportData}
              disabled={isPending}
            >
              <SvgIcon name="refresh" className={`w-4 h-4 mr-1.5 ${isPending ? "animate-spin" : ""}`} />
              {isPending ? "Refreshing..." : "Refresh"}
            </TactileButton>

            <TactileButton
              variant="primary"
              size="md"
              id="reports-export-csv-btn"
              onClick={handleExportCSV}
              disabled={isPending}
            >
              <SvgIcon name="download" className="w-4 h-4 mr-1.5" />
              Export CSV
            </TactileButton>
          </div>
        </div>

        {/* Structured Report Catalogue */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-4 border-t border-slate-100" role="tablist" aria-label="Report catalogue">
          {REPORT_CATALOGUE.map((item) => {
            const active = selectedReport === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSelectTab(item.id)}
                className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer flex items-start gap-3 ${active
                  ? "bg-[#0B1528] text-white border-[#0B1528] shadow-xs"
                  : "bg-slate-50/70 text-slate-800 border-slate-200 hover:bg-white hover:border-slate-300"
                  }`}
              >
                <div className={`p-2 rounded-lg shrink-0 ${active ? "bg-white/15 text-blue-200" : "bg-white border border-slate-200 text-[#1657D9]"}`}>
                  <SvgIcon name={item.icon} className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className={`text-[11px] font-bold uppercase tracking-wider ${active ? "text-red-300" : "text-slate-500"}`}>
                    {item.category}
                  </div>
                  <div className="text-[14px] font-bold truncate mt-0.5">{item.label}</div>
                  <div className={`text-[12px] leading-snug mt-0.5 line-clamp-2 ${active ? "text-slate-200" : "text-slate-600"}`}>
                    {item.description}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Recessed Filter Controls Bar */}
        {selectedReport !== "PROGRAMME_ENROLMENT" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-slate-100">
            <div>
              <label htmlFor="reports-programme-filter" className="block text-[12px] font-semibold text-slate-600 mb-1">
                Programme
              </label>
              <select
                id="reports-programme-filter"
                value={programmeId}
                onChange={(e) => {
                  setProgrammeId(e.target.value);
                  setSemesterId("all");
                  setDivisionId("all");
                }}
                className="rpihm-input-recessed w-full px-3 py-2 min-h-[38px] text-[13px]"
              >
                <option value="all">All Programmes</option>
                {filterOptions?.programmes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} - {p.name}
                  </option>
                ))}
              </select>
            </div>

            {(selectedReport === "ATTENDANCE_SUMMARY" ||
              selectedReport === "ATTENDANCE_REGISTER" ||
              selectedReport === "EXAM_RESULTS") && (
                <div>
                  <label htmlFor="reports-semester-filter" className="block text-[12px] font-semibold text-slate-600 mb-1">
                    Semester
                  </label>
                  <select
                    id="reports-semester-filter"
                    value={semesterId}
                    onChange={(e) => {
                      setSemesterId(e.target.value);
                      setDivisionId("all");
                    }}
                    className="rpihm-input-recessed w-full px-3 py-2 min-h-[38px] text-[13px]"
                  >
                    <option value="all">All Semesters</option>
                    {availableSemesters.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

            {(selectedReport === "ATTENDANCE_SUMMARY" || selectedReport === "ATTENDANCE_REGISTER") && (
              <div>
                <label htmlFor="reports-division-filter" className="block text-[12px] font-semibold text-slate-600 mb-1">
                  Division
                </label>
                <select
                  id="reports-division-filter"
                  value={divisionId}
                  onChange={(e) => setDivisionId(e.target.value)}
                  className="rpihm-input-recessed w-full px-3 py-2 min-h-[38px] text-[13px]"
                >
                  <option value="all">All Divisions</option>
                  {availableDivisions.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {selectedReport === "EXAM_RESULTS" && (
              <div>
                <label htmlFor="reports-session-filter" className="block text-[12px] font-semibold text-slate-600 mb-1">
                  Exam Session
                </label>
                <select
                  id="reports-session-filter"
                  value={examSessionId}
                  onChange={(e) => setExamSessionId(e.target.value)}
                  className="rpihm-input-recessed w-full px-3 py-2 min-h-[38px] text-[13px]"
                >
                  <option value="all">All Exam Sessions</option>
                  {filterOptions?.examSessions.map((es) => (
                    <option key={es.id} value={es.id}>
                      {es.sessionCode} - {es.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {isFiltered && (
              <div className="flex items-end">
                <TactileButton variant="secondary" size="sm" onClick={handleResetFilters}>
                  <SvgIcon name="x-circle" className="w-3.5 h-3.5 mr-1" />
                  Reset Filters
                </TactileButton>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Real Visual Summary Panel for Active Report */}
      {selectedReport === "PROGRAMME_ENROLMENT" && programmeEnrolment.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-bold text-[#0B1528]">Programme-wise Enrolment Distribution</h2>
              <p className="text-[12px] text-slate-500 rpihm-tabular">
                Denominator: {programmeChartStats.totalStudents} total students ({programmeChartStats.totalActive} active enrolments across {programmeEnrolment.length} programmes)
              </p>
            </div>
          </div>
          <div className="space-y-3">
            {programmeEnrolment.map((prog) => {
              const widthPct = Math.round((prog.totalEnrolled / programmeChartStats.maxCount) * 100);
              const sharePct = programmeChartStats.totalStudents > 0
                ? ((prog.totalEnrolled / programmeChartStats.totalStudents) * 100).toFixed(1)
                : "0.0";
              return (
                <div key={`bar-${prog.programmeId}`} className="space-y-1">
                  <div className="flex items-center justify-between text-[13px] gap-2">
                    <span className="font-semibold text-[#0B1528] truncate">
                      <span className="font-mono text-[#1657D9] mr-1.5">{prog.code}</span>
                      {prog.name}
                    </span>
                    <span className="font-mono font-bold text-slate-800 shrink-0 rpihm-tabular">
                      {prog.activeEnrolments} active / {prog.totalEnrolled} total ({sharePct}%)
                    </span>
                  </div>
                  <div className="h-3 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#1657D9] transition-all"
                      style={{ width: `${Math.max(widthPct, prog.totalEnrolled > 0 ? 3 : 0)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {selectedReport === "ATTENDANCE_REGISTER" && attendanceRegister.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs rpihm-tabular">
            <div className="text-[12px] font-bold text-slate-500 uppercase">Evaluated Students</div>
            <div className="text-2xl font-bold font-serif text-[#0B1528] mt-1">{attendanceRegisterStats.evaluated}</div>
            <div className="text-[12px] text-slate-500">of {attendanceRegisterStats.total} listed</div>
          </div>
          <div className="bg-white rounded-xl border border-emerald-200 p-4 shadow-2xs rpihm-tabular">
            <div className="text-[12px] font-bold text-emerald-700 uppercase">Eligible (≥75% Ref)</div>
            <div className="text-2xl font-bold font-serif text-emerald-800 mt-1">{attendanceRegisterStats.eligible}</div>
            <div className="text-[12px] text-emerald-700">Meets reference guideline</div>
          </div>
          <div className="bg-white rounded-xl border border-red-200 p-4 shadow-2xs rpihm-tabular">
            <div className="text-[12px] font-bold text-[#D92534] uppercase">Shortage (&lt;75% Ref)</div>
            <div className="text-2xl font-bold font-serif text-[#D92534] mt-1">{attendanceRegisterStats.shortage}</div>
            <div className="text-[12px] text-slate-500">Below reference guideline</div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs rpihm-tabular">
            <div className="text-[12px] font-bold text-slate-500 uppercase">Not Evaluated</div>
            <div className="text-2xl font-bold font-serif text-slate-700 mt-1">{attendanceRegisterStats.noSessions}</div>
            <div className="text-[12px] text-slate-500">No sessions logged yet</div>
          </div>
        </div>
      )}

      {selectedReport === "EXAM_RESULTS" && examResults.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs rpihm-tabular">
            <div className="text-[12px] font-bold text-slate-500 uppercase">Total Records</div>
            <div className="text-2xl font-bold font-serif text-[#0B1528] mt-1">{examResultStats.total}</div>
            <div className="text-[12px] text-slate-500">{examResultStats.published} published • {examResultStats.provisional} provisional</div>
          </div>
          <div className="bg-white rounded-xl border border-emerald-200 p-4 shadow-2xs rpihm-tabular">
            <div className="text-[12px] font-bold text-emerald-700 uppercase">Passed</div>
            <div className="text-2xl font-bold font-serif text-emerald-800 mt-1">{examResultStats.passed}</div>
          </div>
          <div className="bg-white rounded-xl border border-amber-200 p-4 shadow-2xs rpihm-tabular">
            <div className="text-[12px] font-bold text-amber-800 uppercase">ATKT</div>
            <div className="text-2xl font-bold font-serif text-amber-800 mt-1">{examResultStats.atkt}</div>
          </div>
          <div className="bg-white rounded-xl border border-red-200 p-4 shadow-2xs rpihm-tabular">
            <div className="text-[12px] font-bold text-[#D92534] uppercase">Failed / Other</div>
            <div className="text-2xl font-bold font-serif text-[#D92534] mt-1">{examResultStats.failed}</div>
          </div>
        </div>
      )}

      {selectedReport === "FINANCE_COLLECTION" && financeReport && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <span className="font-bold text-[#0B1528]">Collection Efficiency Progress</span>
            <span className="font-mono font-bold text-[#1657D9] rpihm-tabular">
              ₹{financeReport.summary.totalPaid.toLocaleString("en-IN")} / ₹{financeReport.summary.totalDemand.toLocaleString("en-IN")} ({financeReport.summary.collectionRate.toFixed(1)}%)
            </span>
          </div>
          <div className="h-3 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all"
              style={{ width: `${Math.min(100, Math.max(0, financeReport.summary.collectionRate))}%` }}
            />
          </div>
          <div className="text-[12px] text-slate-500">
            Denominator: Total active billed invoice demand (cancelled invoices excluded).
          </div>
        </div>
      )}

      {/* Active Report Table Title Strip */}
      <div className="flex items-center justify-between px-1">
        <div className="text-[14px] font-bold text-[#0B1528]">
          {activeReportMeta.label} — Detailed Records
        </div>
        <div className="text-[12px] text-slate-500 rpihm-tabular">
          {selectedReport === "ATTENDANCE_SUMMARY" && `${attendanceSummary.length} rows`}
          {selectedReport === "ATTENDANCE_REGISTER" && `${attendanceRegister.length} students`}
          {selectedReport === "EXAM_RESULTS" && `${examResults.length} records`}
          {selectedReport === "FINANCE_COLLECTION" && `${financeReport?.items.length || 0} invoices`}
          {selectedReport === "STUDENT_DEFAULTERS" && `${defaulters.length} defaulters`}
          {selectedReport === "PROGRAMME_ENROLMENT" && `${programmeEnrolment.length} programmes`}
        </div>
      </div>

      {/* Error feedback banner */}
      {errorMessage && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
          <SvgIcon name="alert" className="w-4 h-4 shrink-0 text-red-500" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Main Report Table Container */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {/* 1. ATTENDANCE SUMMARY TABLE */}
        {selectedReport === "ATTENDANCE_SUMMARY" && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-600 uppercase tracking-wider text-[11px] font-semibold">
                  <th className="py-3 px-4">Subject</th>
                  <th className="py-3 px-4">Programme & Cohort</th>
                  <th className="py-3 px-4">Faculty</th>
                  <th className="py-3 px-4 text-center">Sessions Held</th>
                  <th className="py-3 px-4 text-center">Present</th>
                  <th className="py-3 px-4 text-center">Late</th>
                  <th className="py-3 px-4 text-center">Absent</th>
                  <th className="py-3 px-4 text-center">Excused</th>
                  <th className="py-3 px-4 text-right">Avg Attendance Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {attendanceSummary.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-500">
                      <div className="font-semibold text-slate-700">No attendance records found for the selected scope.</div>
                      {isFiltered && (
                        <div className="mt-1 text-slate-400 text-xs">
                          Try resetting active filters to view all institutional records.
                        </div>
                      )}
                    </td>
                  </tr>
                ) : (
                  attendanceSummary.map((item, idx) => (
                    <tr key={`${item.subjectCode}_${item.divisionName}_${idx}`} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4">
                        <span className="font-mono font-bold text-blue-700">{item.subjectCode}</span>
                        <div className="font-medium text-slate-900 mt-0.5">{item.subjectTitle}</div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-900">{item.programmeCode}</span>
                        <div className="text-slate-500 text-[11px]">
                          Sem {item.semesterNumber} • Div {item.divisionName}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700 font-medium">{item.facultyName}</td>
                      <td className="py-3 px-4 text-center font-bold text-slate-900">{item.totalSessions}</td>
                      <td className="py-3 px-4 text-center text-emerald-700 font-semibold">{item.presentCount}</td>
                      <td className="py-3 px-4 text-center text-amber-600 font-semibold">{item.lateCount}</td>
                      <td className="py-3 px-4 text-center text-red-600 font-semibold">{item.absentCount}</td>
                      <td className="py-3 px-4 text-center text-blue-600 font-semibold">{item.excusedCount}</td>
                      <td className="py-3 px-4 text-right">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded font-bold text-xs ${item.averageAttendanceRate >= 75
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-red-50 text-red-700 border border-red-200"
                            }`}
                        >
                          {item.averageAttendanceRate.toFixed(1)}%
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* 2. ATTENDANCE REGISTER TABLE */}
        {selectedReport === "ATTENDANCE_REGISTER" && (
          <div className="space-y-2">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 uppercase tracking-wider text-[11px] font-semibold">
                    <th className="py-3 px-4">Roll No & PRN</th>
                    <th className="py-3 px-4">Student Name</th>
                    <th className="py-3 px-4">Programme & Cohort</th>
                    <th className="py-3 px-4 text-center">Sessions Held</th>
                    <th className="py-3 px-4 text-center">Attended (P+L)</th>
                    <th className="py-3 px-4 text-center">Absent</th>
                    <th className="py-3 px-4 text-center">Excused</th>
                    <th className="py-3 px-4 text-center">Attendance %</th>
                    <th className="py-3 px-4 text-right">Exam Eligibility</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {attendanceRegister.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-slate-500">
                        <div className="font-semibold text-slate-700">No student attendance records found for the selected scope.</div>
                        {isFiltered && (
                          <div className="mt-1 text-slate-400 text-xs">
                            Try resetting active filters to view all institutional records.
                          </div>
                        )}
                      </td>
                    </tr>
                  ) : (
                    attendanceRegister.map((s) => (
                      <tr key={s.studentId} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-slate-800">
                          <div>{s.rollNumber}</div>
                          <div className="text-[11px] text-slate-400 font-normal">{s.prn}</div>
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-900">{s.fullName}</td>
                        <td className="py-3 px-4 text-slate-600">
                          <span className="font-semibold text-slate-800">{s.programmeCode}</span>
                          <span className="text-[11px] text-slate-500"> • Sem {s.semesterNumber} ({s.divisionName})</span>
                        </td>
                        <td className="py-3 px-4 text-center font-bold text-slate-900">{s.totalSessionsHeld}</td>
                        <td className="py-3 px-4 text-center text-emerald-700 font-semibold">{s.sessionsAttended}</td>
                        <td className="py-3 px-4 text-center text-red-600 font-semibold">{s.sessionsAbsent}</td>
                        <td className="py-3 px-4 text-center text-blue-600 font-semibold">{s.sessionsExcused}</td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`inline-block px-2 py-0.5 rounded font-bold text-xs ${s.totalSessionsHeld === 0
                              ? "bg-slate-100 text-slate-600"
                              : s.attendancePercentage >= 75
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : "bg-amber-50 text-amber-700 border border-amber-200"
                              }`}
                          >
                            {s.totalSessionsHeld === 0 ? "N/A" : `${s.attendancePercentage.toFixed(1)}%`}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full font-bold text-[11px] ${s.totalSessionsHeld === 0
                              ? "bg-slate-100 text-slate-600 border border-slate-200"
                              : s.isEligibleForExams
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : "bg-red-50 text-red-700 border border-red-200"
                              }`}
                          >
                            {s.totalSessionsHeld === 0
                              ? "No Sessions Logged"
                              : s.isEligibleForExams
                                ? "Eligible (≥75% Ref)"
                                : "Shortage (<75% Ref)"}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-2 bg-slate-50 text-[11px] text-slate-500 border-t border-slate-200">
              * Note: The 75% attendance benchmark is a reference calculation guideline and subject to formal institutional/programme regulations verification.
            </div>
          </div>
        )}

        {/* 3. EXAM RESULTS GAZETTE */}
        {selectedReport === "EXAM_RESULTS" && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-600 uppercase tracking-wider text-[11px] font-semibold">
                  <th className="py-3 px-4">Session</th>
                  <th className="py-3 px-4">Roll No & Student</th>
                  <th className="py-3 px-4">Programme & Sem</th>
                  <th className="py-3 px-4 text-center">Max Marks</th>
                  <th className="py-3 px-4 text-center">Obtained</th>
                  <th className="py-3 px-4 text-center">Percentage</th>
                  <th className="py-3 px-4 text-center">SGPA</th>
                  <th className="py-3 px-4 text-center">Grade</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Approval State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {examResults.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-slate-500">
                      <div className="font-semibold text-slate-700">No examination marks or results found for the selected scope.</div>
                      {isFiltered && (
                        <div className="mt-1 text-slate-400 text-xs">
                          Try resetting active filters to view all institutional records.
                        </div>
                      )}
                    </td>
                  </tr>
                ) : (
                  examResults.map((e) => (
                    <tr key={e.resultId} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-blue-700">
                        {e.sessionCode}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-mono font-bold text-slate-800">{e.rollNumber}</span>
                        <div className="font-semibold text-slate-900">{e.studentName}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        <span className="font-semibold text-slate-800">{e.programmeCode}</span>
                        <div className="text-[11px] text-slate-500">Sem {e.semesterNumber}</div>
                      </td>
                      <td className="py-3 px-4 text-center font-bold text-slate-900">{e.totalMaxMarks}</td>
                      <td className="py-3 px-4 text-center font-bold text-slate-900">
                        {e.totalMarksObtained !== null ? e.totalMarksObtained : "—"}
                      </td>
                      <td className="py-3 px-4 text-center font-semibold text-slate-800">
                        {e.percentage !== null ? `${e.percentage.toFixed(1)}%` : "—"}
                      </td>
                      <td className="py-3 px-4 text-center font-bold text-[#1657D9]">
                        {e.sgpa !== null ? e.sgpa.toFixed(2) : "—"}
                      </td>
                      <td className="py-3 px-4 text-center font-bold text-slate-800">
                        {e.letterGrade || "—"}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${e.resultStatus === "PASSED"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : e.resultStatus === "ATKT"
                              ? "bg-amber-50 text-amber-700 border border-amber-200"
                              : "bg-red-50 text-red-700 border border-red-200"
                            }`}
                        >
                          {e.resultStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${e.approvalStatus === "PUBLISHED"
                            ? "bg-blue-50 text-blue-700 border border-blue-200"
                            : "bg-amber-50 text-amber-800 border border-amber-200"
                            }`}
                        >
                          {e.approvalStatus === "PUBLISHED" ? "PUBLISHED" : "PROVISIONAL / DRAFT"}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* 4. FINANCE COLLECTION REPORT */}
        {selectedReport === "FINANCE_COLLECTION" && (
          <div className="space-y-4">
            {financeReport && (
              <div className="p-4 bg-slate-50/70 border-b border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-2xs">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">Total Demand</div>
                  <div className="text-base font-bold text-[#0B192C] mt-0.5">
                    ₹{financeReport.summary.totalDemand.toLocaleString("en-IN")}
                  </div>
                </div>
                <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-2xs">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">Total Collected</div>
                  <div className="text-base font-bold text-emerald-700 mt-0.5">
                    ₹{financeReport.summary.totalPaid.toLocaleString("en-IN")}
                  </div>
                </div>
                <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-2xs">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">Outstanding Balance</div>
                  <div className="text-base font-bold text-red-600 mt-0.5">
                    ₹{financeReport.summary.outstanding.toLocaleString("en-IN")}
                  </div>
                </div>
                <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-2xs">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">Collection Efficiency</div>
                  <div className="text-base font-bold text-blue-700 mt-0.5">
                    {financeReport.summary.collectionRate.toFixed(1)}%
                  </div>
                </div>
              </div>
            )}

            {/* Payment Method Distribution Breakdown */}
            {financeReport && financeReport.summary.paymentMethodDistribution.length > 0 && (
              <div className="px-4 py-3 bg-slate-50/50 border-b border-slate-200">
                <div className="text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-2">
                  Payment Method Distribution (Receipts Ledger)
                </div>
                <div className="flex flex-wrap gap-2">
                  {financeReport.summary.paymentMethodDistribution.map((pm) => (
                    <div
                      key={pm.paymentMethod}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-slate-200 shadow-2xs text-xs"
                    >
                      <span className="font-semibold text-slate-800">{pm.paymentMethod}</span>
                      <span className="text-slate-400">•</span>
                      <span className="font-bold text-emerald-700">₹{pm.totalCollected.toLocaleString("en-IN")}</span>
                      <span className="text-[10px] text-slate-500 font-medium">({pm.receiptCount} {pm.receiptCount === 1 ? "receipt" : "receipts"})</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 uppercase tracking-wider text-[11px] font-semibold">
                    <th className="py-3 px-4">Invoice No</th>
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">Programme</th>
                    <th className="py-3 px-4 text-right">Total Demand</th>
                    <th className="py-3 px-4 text-right">Paid</th>
                    <th className="py-3 px-4 text-right">Outstanding</th>
                    <th className="py-3 px-4">Due Date</th>
                    <th className="py-3 px-4 text-center">Receipts</th>
                    <th className="py-3 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {!financeReport || financeReport.items.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-slate-500">
                        <div className="font-semibold text-slate-700">No financial invoices found for the selected scope.</div>
                        {isFiltered && (
                          <div className="mt-1 text-slate-400 text-xs">
                            Try resetting active filters to view all institutional records.
                          </div>
                        )}
                      </td>
                    </tr>
                  ) : (
                    financeReport.items.map((inv) => (
                      <tr key={inv.invoiceId} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-blue-700">{inv.invoiceNumber}</td>
                        <td className="py-3 px-4">
                          <span className="font-semibold text-slate-900">{inv.studentName}</span>
                          <div className="text-[11px] font-mono text-slate-500">{inv.rollNumber}</div>
                        </td>
                        <td className="py-3 px-4 text-slate-600 font-medium">{inv.programmeCode}</td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900">
                          ₹{inv.totalDemand.toLocaleString("en-IN")}
                        </td>
                        <td className="py-3 px-4 text-right text-emerald-700 font-semibold">
                          ₹{inv.totalPaid.toLocaleString("en-IN")}
                        </td>
                        <td className="py-3 px-4 text-right text-red-600 font-semibold">
                          ₹{inv.outstandingBalance.toLocaleString("en-IN")}
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          {new Date(inv.dueDate).toLocaleDateString("en-IN")}
                        </td>
                        <td className="py-3 px-4 text-center font-bold text-slate-700">{inv.receiptCount}</td>
                        <td className="py-3 px-4 text-right">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${inv.status === "PAID"
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : inv.status === "PARTIALLY_PAID"
                                ? "bg-amber-50 text-amber-700 border border-amber-200"
                                : "bg-red-50 text-red-700 border border-red-200"
                              }`}
                          >
                            {inv.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 5. DEFAULTERS REGISTER */}
        {selectedReport === "STUDENT_DEFAULTERS" && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-600 uppercase tracking-wider text-[11px] font-semibold">
                  <th className="py-3 px-4">Roll No</th>
                  <th className="py-3 px-4">Student Name</th>
                  <th className="py-3 px-4">Programme & Sem</th>
                  <th className="py-3 px-4 text-right">Total Demand</th>
                  <th className="py-3 px-4 text-right">Paid Amount</th>
                  <th className="py-3 px-4 text-right">Outstanding Dues</th>
                  <th className="py-3 px-4">Guardian Contact</th>
                  <th className="py-3 px-4 text-right">Invoice Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {defaulters.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-500">
                      <div className="flex flex-col items-center justify-center">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 mb-2">
                          <SvgIcon name="check" className="w-5 h-5" />
                        </div>
                        <div className="text-sm font-bold text-slate-800">Zero Fee Defaulters Found</div>
                        <div className="text-xs text-slate-400 mt-1 max-w-sm">
                          All billed student fee invoices are currently fully cleared (100% collection efficiency). No overdue defaulters exist in the current institutional cohort.
                        </div>
                      </div>
                    </td>
                  </tr>
                ) : (
                  defaulters.map((d) => (
                    <tr key={d.studentId} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-slate-800">{d.rollNumber}</td>
                      <td className="py-3 px-4 font-semibold text-slate-900">{d.fullName}</td>
                      <td className="py-3 px-4 text-slate-600">
                        <span className="font-semibold text-slate-800">{d.programmeCode}</span>
                        {d.semesterNumber && <span className="text-[11px] text-slate-500"> • Sem {d.semesterNumber}</span>}
                      </td>
                      <td className="py-3 px-4 text-right text-slate-700">₹{d.totalDemand.toLocaleString("en-IN")}</td>
                      <td className="py-3 px-4 text-right text-emerald-700 font-semibold">₹{d.totalPaid.toLocaleString("en-IN")}</td>
                      <td className="py-3 px-4 text-right font-bold text-red-600">₹{d.outstandingBalance.toLocaleString("en-IN")}</td>
                      <td className="py-3 px-4 text-slate-600">
                        <div className="font-medium text-slate-800">{d.guardianName || "N/A"}</div>
                        <div className="text-[11px] font-mono text-slate-500">{d.guardianPhone || "No contact"}</div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
                          {d.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* 6. PROGRAMME ENROLMENT COHORT MATRIX */}
        {selectedReport === "PROGRAMME_ENROLMENT" && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-600 uppercase tracking-wider text-[11px] font-semibold">
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Programme Title</th>
                  <th className="py-3 px-4">Degree Level</th>
                  <th className="py-3 px-4 text-center">Duration</th>
                  <th className="py-3 px-4 text-center">Total Semesters</th>
                  <th className="py-3 px-4 text-center font-bold">Total Students</th>
                  <th className="py-3 px-4 text-center font-bold text-blue-700">Active Enrolments</th>
                  <th className="py-3 px-4 text-center">Male</th>
                  <th className="py-3 px-4 text-center">Female</th>
                  <th className="py-3 px-4 text-right">Other</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {programmeEnrolment.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-slate-400">
                      No programme enrolment data found.
                    </td>
                  </tr>
                ) : (
                  programmeEnrolment.map((prog) => (
                    <tr key={prog.programmeId} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-blue-700">{prog.code}</td>
                      <td className="py-3 px-4 font-semibold text-slate-900">{prog.name}</td>
                      <td className="py-3 px-4 text-slate-600">{prog.degreeLevel}</td>
                      <td className="py-3 px-4 text-center text-slate-700">{prog.durationYears} Years</td>
                      <td className="py-3 px-4 text-center text-slate-700">{prog.totalSemesters}</td>
                      <td className="py-3 px-4 text-center font-bold text-[#0B192C]">
                        {prog.totalEnrolled}
                      </td>
                      <td className="py-3 px-4 text-center font-bold text-blue-700">
                        {prog.activeEnrolments}
                      </td>
                      <td className="py-3 px-4 text-center text-slate-700">{prog.maleCount}</td>
                      <td className="py-3 px-4 text-center text-slate-700">{prog.femaleCount}</td>
                      <td className="py-3 px-4 text-right text-slate-500">{prog.otherCount}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* 7. FACULTY WORKLOAD REPORT (G.7.2) */}
        {selectedReport === "FACULTY_WORKLOAD" && (
          <div className="space-y-4">
            {workloadReport && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 pb-0 rpihm-tabular">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <div className="text-[12px] font-semibold text-slate-500">Faculty With Assignments</div>
                  <div className="text-2xl font-extrabold text-[#0B1528] mt-0.5">{workloadReport.totalStaff}</div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <div className="text-[12px] font-semibold text-slate-500">Total Teaching Assignments</div>
                  <div className="text-2xl font-extrabold text-[#1657D9] mt-0.5">{workloadReport.totalAssignments}</div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <div className="text-[12px] font-semibold text-slate-500">Total Weekly Hours</div>
                  <div className="text-2xl font-extrabold text-[#0B1528] mt-0.5">{workloadReport.totalWeeklyHours}</div>
                </div>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px] border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 uppercase tracking-wider text-[11px] font-semibold">
                    <th className="py-3 px-4">Employee ID</th>
                    <th className="py-3 px-4">Faculty Member</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Designation</th>
                    <th className="py-3 px-4">Assigned Subjects &amp; Divisions</th>
                    <th className="py-3 px-4 text-center">Count</th>
                    <th className="py-3 px-4 text-right">Weekly Hours</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {!workloadReport ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        {isPending ? "Loading faculty workload report…" : "Faculty workload data is currently unavailable."}
                      </td>
                    </tr>
                  ) : workloadReport.items.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-500">
                        No teaching assignments found for the selected academic year and scope.
                      </td>
                    </tr>
                  ) : (
                    workloadReport.items.map((item) => (
                      <tr key={item.staffId} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-[#1657D9]">{item.employeeId}</td>
                        <td className="py-3 px-4 font-semibold text-slate-900">{item.fullName}</td>
                        <td className="py-3 px-4 text-slate-600">{item.departmentName}</td>
                        <td className="py-3 px-4 text-slate-600">{item.designation}</td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap gap-1">
                            {item.assignments.map((a) => (
                              <span
                                key={a.assignmentId}
                                className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-medium border border-slate-200"
                              >
                                {a.subjectCode} ({a.programmeCode} S{a.semesterNumber}
                                {a.divisionName ? ` ${a.divisionName}` : ""}) • {a.weeklyHours}h
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center font-semibold rpihm-tabular">{item.assignmentCount}</td>
                        <td className="py-3 px-4 text-right font-bold text-[#0B1528] rpihm-tabular">{item.totalWeeklyHours}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 8. PLACEMENT SUMMARY REPORT (G.7.2) */}
        {selectedReport === "PLACEMENT_SUMMARY" && (
          <div className="space-y-4">
            {placementReport && (
              <div className="space-y-3 p-4 pb-0">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rpihm-tabular">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <div className="text-[12px] font-semibold text-slate-500">Registered Employers</div>
                    <div className="text-2xl font-extrabold text-[#0B1528] mt-0.5">{placementReport.counts.employers}</div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <div className="text-[12px] font-semibold text-slate-500">Placement Drives</div>
                    <div className="text-2xl font-extrabold text-[#1657D9] mt-0.5">{placementReport.counts.drives}</div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <div className="text-[12px] font-semibold text-slate-500">Applications Tracked</div>
                    <div className="text-2xl font-extrabold text-[#0B1528] mt-0.5">{placementReport.counts.applications}</div>
                  </div>
                </div>
                {Object.keys(placementReport.applicationsByStatus).length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-[12px]">
                    <span className="font-semibold text-slate-600">Application Status Breakdown:</span>
                    {Object.entries(placementReport.applicationsByStatus).map(([status, count]) => (
                      <span
                        key={status}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 font-semibold rpihm-tabular"
                      >
                        {status.replace(/_/g, " ")}: <strong className="text-[#0B1528]">{count}</strong>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px] border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 uppercase tracking-wider text-[11px] font-semibold">
                    <th className="py-3 px-4">Placement Drive</th>
                    <th className="py-3 px-4">Employer</th>
                    <th className="py-3 px-4">Drive Status</th>
                    <th className="py-3 px-4 text-right">Applications</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {!placementReport ? (
                    <tr>
                      <td colSpan={4} className="py-12 text-center text-slate-400">
                        {isPending ? "Loading placement summary report…" : "Placement summary data is currently unavailable."}
                      </td>
                    </tr>
                  ) : placementReport.drives.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-12 text-center text-slate-500">
                        No placement drives recorded yet. Genuine zero drives found.
                      </td>
                    </tr>
                  ) : (
                    placementReport.drives.map((drive) => (
                      <tr key={drive.driveId} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 px-4 font-semibold text-slate-900">{drive.title}</td>
                        <td className="py-3 px-4 text-slate-600">{drive.employerName}</td>
                        <td className="py-3 px-4">
                          <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                            {drive.status.replace(/_/g, " ")}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-[#0B1528] rpihm-tabular">
                          {drive.applicationCount}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <V1OperationalReportsPanel />
      </div>
    </div>
  );
}
