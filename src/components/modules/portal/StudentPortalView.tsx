"use client";

import React, { useState, useEffect, useTransition } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { Icon } from "@/components/common/Icon";
import { TactileButton } from "@/components/ui/tactile";
import { GlassSurface } from "@/components/ui/glass";
import { useAcademicYear } from "@/components/layout/AcademicYearContext";
import { StudentDocumentsTab } from "@/components/modules/students/StudentDocumentsTab";
import {
  StudentSelfProfileData,
  StudentSelfCurriculumData,
  StudentSelfTimetableData,
  StudentSelfAttendanceData,
  StudentSelfExamResultsData,
  StudentSelfFeeLedgerData,
  getStudentSelfCurriculum,
  getStudentSelfTimetable,
  getStudentSelfAttendance,
  getStudentSelfExamResults,
  getStudentSelfFeeLedger,
  getStudentSelfReceipt,
} from "@/lib/actions/portalStudent";
import { NoticeDTO } from "@/lib/dal/noticesRepository";
import { getRecipientNoticesAction } from "@/lib/actions/notices";
import { RecipientNoticeDetailModal } from "@/components/modules/portal/RecipientNoticeDetailModal";
import { StudentTodayScheduleWidget } from "@/components/modules/portal/StudentTodayScheduleWidget";
import { PortalCalendarView } from "@/components/modules/portal/PortalCalendarView";
import { StudentLearningResourcesView } from "@/components/modules/portal/StudentLearningResourcesView";
import { LeaveManagementPanel } from "@/components/modules/attendance/LeaveManagementPanel";
import { SupportTicketingPanel } from "@/components/modules/help/SupportTicketingPanel";

interface StudentPortalViewProps {
  initialProfile: StudentSelfProfileData;
}

type TabType =
  | "overview"
  | "academics"
  | "timetable"
  | "attendance"
  | "examinations"
  | "fees"
  | "documents"
  | "resources"
  | "notices"
  | "calendar"
  | "leave"
  | "support";

interface ReceiptModalData {
  id: string;
  receiptNumber: string;
  amountPaid: number;
  paymentDate: Date;
  paymentMethod: string;
  transactionReference: string;
  payerName: string | null;
  remarks: string | null;
  collectedByName: string;
  invoice: {
    invoiceNumber: string;
    totalDemand: number;
    feeStructureName: string;
  };
  student: {
    fullName: string;
    rollNumber: string;
    prn: string;
  };
}

export const StudentPortalView: React.FC<StudentPortalViewProps> = ({ initialProfile }) => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { selectedYearCode } = useAcademicYear();
  const ayCode = selectedYearCode || undefined;
  const initialTab = (searchParams.get("tab") as TabType) || "overview";

  const [activeTab, setActiveTab] = useState<TabType>(initialTab);
  const [profile] = useState<StudentSelfProfileData>(initialProfile);
  const [curriculum, setCurriculum] = useState<StudentSelfCurriculumData | null>(null);
  const [isLoadingCurriculum, setIsLoadingCurriculum] = useState<boolean>(true);
  const [curriculumError, setCurriculumError] = useState<string | null>(null);

  const [timetable, setTimetable] = useState<StudentSelfTimetableData | null>(null);
  const [isLoadingTimetable, setIsLoadingTimetable] = useState<boolean>(true);
  const [timetableError, setTimetableError] = useState<string | null>(null);

  const [attendance, setAttendance] = useState<StudentSelfAttendanceData | null>(null);
  const [isLoadingAttendance, setIsLoadingAttendance] = useState<boolean>(false);
  const [attendanceError, setAttendanceError] = useState<string | null>(null);

  const [examResults, setExamResults] = useState<StudentSelfExamResultsData | null>(null);
  const [isLoadingExamResults, setIsLoadingExamResults] = useState<boolean>(false);
  const [examResultsError, setExamResultsError] = useState<string | null>(null);

  const [feeLedger, setFeeLedger] = useState<StudentSelfFeeLedgerData | null>(null);
  const [isLoadingFeeLedger, setIsLoadingFeeLedger] = useState<boolean>(true);
  const [feeLedgerError, setFeeLedgerError] = useState<string | null>(null);

  const [selectedReceipt, setSelectedReceipt] = useState<ReceiptModalData | null>(null);
  const [isLoadingReceipt, setIsLoadingReceipt] = useState<boolean>(false);
  const [receiptError, setReceiptError] = useState<string | null>(null);

  // Institutional Notices & Broadcasts State
  const [notices, setNotices] = useState<NoticeDTO[] | null>(null);
  const [isLoadingNotices, setIsLoadingNotices] = useState<boolean>(false);
  const [noticesError, setNoticesError] = useState<string | null>(null);
  const [selectedNoticeForDetail, setSelectedNoticeForDetail] = useState<NoticeDTO | null>(null);
  const [noticeSearchQuery, setNoticeSearchQuery] = useState("");
  const [noticeCategoryFilter, setNoticeCategoryFilter] = useState("ALL");
  const [noticePriorityFilter, setNoticePriorityFilter] = useState("ALL");
  const [noticeStatusFilter, setNoticeStatusFilter] = useState<"ALL" | "UNREAD" | "ACTION_REQUIRED">("ALL");

  const [, startTransition] = useTransition();

  const fetchNotices = React.useCallback(async () => {
    setIsLoadingNotices(true);
    setNoticesError(null);
    try {
      const res = await getRecipientNoticesAction();
      if (res.success && res.data) {
        setNotices(res.data);
      } else {
        setNoticesError(res.error || "Failed to load institutional notices.");
      }
    } catch {
      setNoticesError("Unable to retrieve institutional notices.");
    } finally {
      setIsLoadingNotices(false);
    }
  }, []);

  const handleNoticeUpdated = (updated: NoticeDTO) => {
    setNotices((prev) =>
      prev ? prev.map((n) => (n.id === updated.id ? updated : n)) : [updated]
    );
    if (selectedNoticeForDetail?.id === updated.id) {
      setSelectedNoticeForDetail(updated);
    }
  };

  const validStudentTabs = React.useMemo(
    () =>
      new Set<TabType>([
        "overview",
        "academics",
        "timetable",
        "attendance",
        "examinations",
        "fees",
        "documents",
        "resources",
        "notices",
        "calendar",
        "leave",
        "support",
      ]),
    []
  );

  // Lazy load data for a target tab when not already fetched
  const ensureTabData = (tab: TabType) => {
    if (tab === "notices" && !notices && !isLoadingNotices) {
      fetchNotices();
    }

    if (tab === "academics" && !curriculum && !isLoadingCurriculum) {
      setIsLoadingCurriculum(true);
      setCurriculumError(null);
      getStudentSelfCurriculum()
        .then((res) => {
          if (res.success && res.data) {
            setCurriculum(res.data);
          } else {
            setCurriculumError(res.error || "Failed to load semester curriculum.");
          }
        })
        .catch(() => setCurriculumError("Unable to load semester curriculum."))
        .finally(() => {
          setIsLoadingCurriculum(false);
        });
    }

    if (tab === "timetable" && !timetable && !isLoadingTimetable) {
      setIsLoadingTimetable(true);
      setTimetableError(null);
      getStudentSelfTimetable(ayCode)
        .then((res) => {
          if (res.success && res.data) {
            setTimetable(res.data);
          } else {
            setTimetableError(res.error || "Failed to load timetable.");
          }
        })
        .finally(() => {
          setIsLoadingTimetable(false);
        });
    }

    if (tab === "attendance" && !attendance && !isLoadingAttendance) {
      setIsLoadingAttendance(true);
      setAttendanceError(null);
      getStudentSelfAttendance(ayCode)
        .then((res) => {
          if (res.success && res.data) {
            setAttendance(res.data);
          } else {
            setAttendanceError(res.error || "Failed to load attendance records.");
          }
        })
        .finally(() => {
          setIsLoadingAttendance(false);
        });
    }

    if (tab === "examinations" && !examResults && !isLoadingExamResults) {
      setIsLoadingExamResults(true);
      setExamResultsError(null);
      getStudentSelfExamResults(ayCode)
        .then((res) => {
          if (res.success && res.data) {
            setExamResults(res.data);
          } else {
            setExamResultsError(res.error || "Failed to load examination results.");
          }
        })
        .finally(() => {
          setIsLoadingExamResults(false);
        });
    }

    if (tab === "fees" && !feeLedger && !isLoadingFeeLedger) {
      setIsLoadingFeeLedger(true);
      setFeeLedgerError(null);
      getStudentSelfFeeLedger(ayCode)
        .then((res) => {
          if (res.success && res.data) {
            setFeeLedger(res.data);
          } else {
            setFeeLedgerError(res.error || "Failed to load fee ledger.");
          }
        })
        .finally(() => {
          setIsLoadingFeeLedger(false);
        });
    }
  };

  // Synchronize activeTab when URL query param changes (Sidebar <Link> clicks, Back/Forward, direct nav)
  useEffect(() => {
    const rawTab = searchParams.get("tab") as TabType | null;
    const nextTab: TabType = rawTab && validStudentTabs.has(rawTab) ? rawTab : "overview";
    setActiveTab((prev) => (prev === nextTab ? prev : nextTab));
    ensureTabData(nextTab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, validStudentTabs]);

  // Sync tab state with URL parameter using pushState so Back/Forward and Sidebar stay in sync
  const handleTabChange = (tab: TabType) => {
    setActiveTab(tab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (url.searchParams.get("tab") !== tab) {
        url.searchParams.set("tab", tab);
        window.history.pushState(null, "", url.pathname + url.search);
      }
    }
    ensureTabData(tab);
  };

  // Preload/refetch year-dependent datasets when selected academic year changes
  useEffect(() => {
    let active = true;
    setIsLoadingTimetable(true);
    setTimetableError(null);
    getStudentSelfTimetable(ayCode).then((res) => {
      if (!active) return;
      if (res.success && res.data) {
        setTimetable(res.data);
        setTimetableError(null);
      } else {
        setTimetable(null);
        setTimetableError(res.error || "Failed to load timetable.");
      }
    }).catch(() => {
      if (active) setTimetableError("Unable to load timetable.");
    }).finally(() => {
      if (active) setIsLoadingTimetable(false);
    });

    setIsLoadingFeeLedger(true);
    setFeeLedgerError(null);
    getStudentSelfFeeLedger(ayCode).then((res) => {
      if (!active) return;
      if (res.success && res.data) {
        setFeeLedger(res.data);
        setFeeLedgerError(null);
      } else {
        setFeeLedger(null);
        setFeeLedgerError(res.error || "Failed to load fee ledger.");
      }
    }).catch(() => {
      if (active) setFeeLedgerError("Unable to load fee ledger.");
    }).finally(() => {
      if (active) setIsLoadingFeeLedger(false);
    });

    if (activeTab === "attendance" || attendance !== null) {
      setIsLoadingAttendance(true);
      setAttendanceError(null);
      getStudentSelfAttendance(ayCode).then((res) => {
        if (!active) return;
        if (res.success && res.data) setAttendance(res.data);
        else {
          setAttendance(null);
          setAttendanceError(res.error || "Failed to load attendance records.");
        }
      }).catch(() => {
        if (active) setAttendanceError("Unable to load attendance records.");
      }).finally(() => {
        if (active) setIsLoadingAttendance(false);
      });
    }

    if (activeTab === "examinations" || examResults !== null) {
      setIsLoadingExamResults(true);
      setExamResultsError(null);
      getStudentSelfExamResults(ayCode).then((res) => {
        if (!active) return;
        if (res.success && res.data) setExamResults(res.data);
        else {
          setExamResults(null);
          setExamResultsError(res.error || "Failed to load examination results.");
        }
      }).catch(() => {
        if (active) setExamResultsError("Unable to load examination results.");
      }).finally(() => {
        if (active) setIsLoadingExamResults(false);
      });
    }

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ayCode]);

  // Preload year-independent overview datasets on mount
  useEffect(() => {
    let active = true;
    getStudentSelfCurriculum().then((res) => {
      if (!active) return;
      if (res.success && res.data) setCurriculum(res.data);
      else setCurriculumError(res.error || "Failed to load semester curriculum.");
    }).catch(() => {
      if (active) setCurriculumError("Unable to load semester curriculum.");
    }).finally(() => {
      if (active) setIsLoadingCurriculum(false);
    });
    getRecipientNoticesAction()
      .then((res) => {
        if (!active) return;
        if (res.success && res.data) setNotices(res.data);
      })
      .catch(() => { });

    const handleNoticeStateChange = () => {
      getRecipientNoticesAction().then((res) => {
        if (!active) return;
        if (res.success && res.data) setNotices(res.data);
      });
    };
    window.addEventListener("campusos:notice-state-changed", handleNoticeStateChange);

    return () => {
      active = false;
      window.removeEventListener("campusos:notice-state-changed", handleNoticeStateChange);
    };
  }, [initialTab]);

  const noticeIdParam = searchParams.get("noticeId");
  const queryMatchedNotice = React.useMemo(() => {
    if (!noticeIdParam || !notices) return null;
    return notices.find((n) => n.id === noticeIdParam) || null;
  }, [noticeIdParam, notices]);

  const activeDetailNotice = selectedNoticeForDetail ?? queryMatchedNotice;

  const handleCloseDetailModal = () => {
    setSelectedNoticeForDetail(null);
    if (typeof window !== "undefined" && searchParams.get("noticeId")) {
      const url = new URL(window.location.href);
      url.searchParams.delete("noticeId");
      window.history.replaceState(null, "", url.pathname + url.search);
    }
  };

  const handleViewReceipt = async (receiptId: string) => {
    setIsLoadingReceipt(true);
    setReceiptError(null);
    try {
      const res = await getStudentSelfReceipt(receiptId);
      if (res.success && res.data) {
        setSelectedReceipt(res.data);
      } else {
        setReceiptError(res.error || "Failed to load receipt voucher.");
      }
    } catch {
      setReceiptError("An unexpected error occurred while loading receipt voucher.");
    } finally {
      setIsLoadingReceipt(false);
    }
  };

  const { student, activePlacement, documentsSummary } = profile;

  // Generate initials avatar
  const initials = student.fullName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0].toUpperCase())
    .join("");


  const unreadNoticesCount = notices ? notices.filter((n) => !n.isRead).length : 0;
  const pendingAckCount = notices
    ? notices.filter((n) => n.requiresAcknowledgement && !n.isAcknowledged).length
    : 0;

  const filteredNotices = (notices || []).filter((n) => {
    if (noticeSearchQuery.trim()) {
      const q = noticeSearchQuery.toLowerCase();
      const matchTitle = n.title.toLowerCase().includes(q);
      const matchContent = n.content.toLowerCase().includes(q);
      const matchNum = n.noticeNumber ? n.noticeNumber.toLowerCase().includes(q) : false;
      if (!matchTitle && !matchContent && !matchNum) return false;
    }
    if (noticeCategoryFilter !== "ALL" && n.category !== noticeCategoryFilter) {
      return false;
    }
    if (noticePriorityFilter !== "ALL" && n.priority !== noticePriorityFilter) {
      return false;
    }
    if (noticeStatusFilter === "UNREAD" && n.isRead) {
      return false;
    }
    if (noticeStatusFilter === "ACTION_REQUIRED" && (!n.requiresAcknowledgement || n.isAcknowledged)) {
      return false;
    }
    return true;
  });

  const firstName = student.fullName.split(" ").filter(Boolean)[0] || student.fullName;

  return (
    <div className="space-y-5">
      {/* =========================================================================
          1. WELCOMING STUDENT CAMPUS HEADER (Bright, Personal, High-Contrast)
          ========================================================================= */}
      <div className="relative overflow-hidden rounded-2xl bg-white border border-slate-200 shadow-xs">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#0B1528] via-[#1657D9] to-[#D92534]" />
        <div className="p-5 sm:p-7 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex items-start sm:items-center gap-4">
              {/* Student Avatar */}
              <div className="relative shrink-0">
                <div
                  className="h-16 w-16 sm:h-18 sm:w-18 rounded-2xl bg-[#0B1528] border border-slate-200 flex items-center justify-center font-bold text-xl text-white shadow-sm tracking-wider"
                  aria-label={`Initials: ${initials}`}
                >
                  {initials}
                </div>
                <div
                  className="absolute -bottom-1 -right-1 h-5 w-5 rounded-full bg-emerald-500 border-2 border-white flex items-center justify-center shadow-2xs"
                  title="Active Student Record"
                >
                  <Icon name="check" className="h-3 w-3 text-white" />
                </div>
              </div>

              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] font-semibold bg-blue-50 text-[#1657D9] border border-blue-200">
                    Student Portal
                  </span>
                  <span
                    className={`text-[12px] font-semibold px-2.5 py-0.5 rounded-full border ${student.status === "ACTIVE"
                      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                      : "bg-slate-100 text-slate-700 border-slate-200"
                      }`}
                  >
                    {activePlacement?.status || student.status}
                  </span>
                  {activePlacement?.academicYearCode && (
                    <span className="text-[12px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-mono">
                      AY {activePlacement.academicYearCode}
                    </span>
                  )}
                </div>

                <h1 className="text-xl sm:text-2xl font-bold font-serif tracking-tight text-[#0B1528]">
                  Welcome back, {firstName}
                </h1>

                {activePlacement && (
                  <p className="text-[14px] text-slate-700 font-medium">
                    {activePlacement.programmeName} • Semester {activePlacement.semesterNumber} ({activePlacement.divisionName})
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-slate-600 rpihm-tabular">
                  <span>
                    PRN: <strong className="font-mono text-[#0B1528]">{student.prn}</strong>
                  </span>
                  <span className="text-slate-300" aria-hidden="true">|</span>
                  <span>
                    Roll No: <strong className="font-mono text-[#0B1528]">{student.rollNumber}</strong>
                  </span>
                </div>
              </div>
            </div>

            {/* Compact Glass Quick-Glance Summary */}
            <GlassSurface className="rounded-2xl border border-slate-200/80 shrink-0">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rpihm-tabular">
                <div className="min-w-[92px]">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                    Subjects
                  </span>
                  <p className="text-[17px] font-bold text-[#0B1528] mt-0.5">
                    {curriculum
                      ? `${curriculum.activeSubjects.length}`
                      : isLoadingCurriculum
                        ? "…"
                        : "—"}
                  </p>
                  <span className="text-[12px] text-slate-500">Semester plan</span>
                </div>

                <div className="min-w-[100px]">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                    Fee Balance
                  </span>
                  <p className={`text-[17px] font-bold mt-0.5 ${feeLedger?.summary.outstandingBalance === 0 ? "text-emerald-700" : "text-[#0B1528]"}`}>
                    {feeLedger
                      ? `₹${feeLedger.summary.outstandingBalance.toLocaleString("en-IN")}`
                      : isLoadingFeeLedger
                        ? "…"
                        : "—"}
                  </p>
                  <span className="text-[12px] text-slate-500">
                    {feeLedger?.summary.feeClearanceStatus.replaceAll("_", " ") || "Ledger"}
                  </span>
                </div>

                <div className="min-w-[88px]">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                    Documents
                  </span>
                  <p className="text-[17px] font-bold text-[#1657D9] mt-0.5">
                    {documentsSummary.verifiedCount}/{documentsSummary.totalCount}
                  </p>
                  <span className="text-[12px] text-slate-500">Verified</span>
                </div>

                <div className="min-w-[100px]">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                    Mentor
                  </span>
                  <p className="text-[14px] font-bold text-[#0B1528] mt-1 truncate" title={student.mentorFaculty || "Not assigned"}>
                    {student.mentorFaculty || "Not assigned"}
                  </p>
                  <span className="text-[12px] text-slate-500">Assigned</span>
                </div>
              </div>
            </GlassSurface>
          </div>

          {/* =====================================================================
              2. STUDENT NAVIGATION BAR (Friendly Labels, Smooth Mobile Scroll)
              ===================================================================== */}
          <nav
            className="flex items-center gap-1.5 overflow-x-auto pt-4 border-t border-slate-100"
            aria-label="Student Portal Navigation"
          >
            {[
              { id: "overview", label: "Home", icon: "dashboard" },
              { id: "academics", label: "My Academics", icon: "academic-cap", count: curriculum ? curriculum.activeSubjects.length : undefined },
              { id: "timetable", label: "Timetable", icon: "calendar" },
              { id: "attendance", label: "Attendance", icon: "clipboard-check" },
              { id: "examinations", label: "Examinations", icon: "award" },
              { id: "fees", label: "Fees", icon: "currency-rupee" },
              { id: "documents", label: "Documents", icon: "document-duplicate", count: documentsSummary.totalCount },
              { id: "resources", label: "Learning Resources", icon: "book-open" },
              { id: "notices", label: "Notices", icon: "bell" },
              { id: "calendar", label: "Calendar", icon: "calendar" },
              { id: "leave", label: "Leave", icon: "calendar" },
              { id: "support", label: "Support", icon: "question-mark-circle" },
            ].map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  id={`tab-btn-${tab.id}`}
                  onClick={() => handleTabChange(tab.id as TabType)}
                  className={`py-2 px-3.5 inline-flex items-center gap-2 rounded-xl text-[13px] font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${isActive
                    ? "bg-[#0B1528] text-white shadow-xs"
                    : "bg-slate-100/80 text-slate-700 hover:bg-slate-200/80"
                    }`}
                >
                  <Icon
                    name={tab.icon}
                    className={`h-4 w-4 shrink-0 ${isActive ? "text-blue-200" : "text-slate-500"}`}
                  />
                  <span>{tab.label}</span>
                  {tab.id === "notices" && (pendingAckCount > 0 || unreadNoticesCount > 0) && (
                    <span className="flex items-center gap-1">
                      {pendingAckCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-[#D92534] text-white font-bold text-[11px] leading-none" title="Pending mandatory acknowledgements">
                          {pendingAckCount}
                        </span>
                      )}
                      {unreadNoticesCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-[#1657D9] text-white font-bold text-[11px] leading-none" title="Unread notices">
                          {unreadNoticesCount}
                        </span>
                      )}
                    </span>
                  )}
                  {tab.count !== undefined && (
                    <span
                      className={`py-0.5 px-1.5 rounded-full text-[11px] font-mono font-semibold leading-none ${isActive ? "bg-white/20 text-white" : "bg-white text-slate-700 border border-slate-200"
                        }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* =========================================================================
          3. TAB CONTENTS
          ========================================================================= */}
      <div className="min-h-[420px]">
        {/* TAB 1: ACADEMIC COMMAND CENTRE (Overview) */}
        {activeTab === "overview" && (
          <div className="space-y-6 animate-fade-in">
            {/* Mandatory Acknowledgement Alert Banner */}
            {pendingAckCount > 0 && (
              <div className="p-4 bg-amber-50 border-2 border-amber-300 rounded-xl flex items-center justify-between gap-4 text-amber-950 shadow-xs">
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 rounded-lg bg-amber-100 flex items-center justify-center shrink-0 text-amber-800">
                    <Icon name="exclamation-triangle" className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs sm:text-sm text-amber-950">
                      Mandatory Circular Acknowledgement Required
                    </h4>
                    <p className="text-[11px] text-amber-900 mt-0.5">
                      You have <strong>{pendingAckCount}</strong> official circular(s) awaiting your formal acknowledgement.
                    </p>
                  </div>
                </div>
                <TactileButton
                  variant="primary"
                  size="sm"
                  onClick={() => handleTabChange("notices")}
                >
                  Review Circulars →
                </TactileButton>
              </div>
            )}

            {/* ROW 1: Two Column Layout: Schedule & Today's Agenda (Left 2/3) + Financial Voucher (Right 1/3) */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* LEFT 2/3: Today's Academic Schedule & Timetable Agenda */}
              <div className="lg:col-span-2 space-y-6">
                <StudentTodayScheduleWidget
                  timetable={timetable}
                  isLoading={isLoadingTimetable}
                  error={timetableError}
                  onViewFullSchedule={() => handleTabChange("timetable")}
                />

                {/* Semester curriculum summary. Individual subject registrations are not represented by this source. */}
                <div className="bg-card-comfort rounded-xl border border-comfort p-6 shadow-2xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                    <div>
                      <h2 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                        <Icon name="book-open" className="h-5 w-5 text-[#1657D9]" />
                        <span>Semester Curriculum</span>
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Prescribed subjects for your active programme semester; individual subject selections are not recorded here.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleTabChange("academics")}
                      className="text-xs font-semibold text-[#1657D9] hover:text-blue-800 self-start sm:self-auto flex items-center space-x-1 cursor-pointer"
                    >
                      <span>View Full Curriculum Outline</span>
                      <Icon name="chevron-right" className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-xs text-slate-700">
                      <thead className="bg-slate-50 border-b border-slate-200 font-semibold uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="py-3 px-4">Course Code</th>
                          <th className="py-3 px-4">Subject Title</th>
                          <th className="py-3 px-4 text-center">Type</th>
                          <th className="py-3 px-4 text-center">Credits</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium">
                        {isLoadingCurriculum ? (
                          <tr><td colSpan={4} className="py-8 px-4 text-center text-slate-500">Loading semester curriculum...</td></tr>
                        ) : curriculumError ? (
                          <tr><td colSpan={4} className="py-8 px-4 text-center text-rose-700">{curriculumError}</td></tr>
                        ) : curriculum?.activeSubjects && curriculum.activeSubjects.length > 0 ? (
                          curriculum.activeSubjects.map((sub) => (
                            <tr key={sub.id} className="hover:bg-slate-50/70 transition-colors">
                              <td className="py-3 px-4 font-mono font-bold text-[#1657D9]">{sub.code}</td>
                              <td className="py-3 px-4 font-semibold text-slate-900">{sub.title}</td>
                              <td className="py-3 px-4 text-center">
                                <span className="inline-block px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-[#1657D9] border border-blue-200">
                                  {sub.subjectType === "PRACTICAL_KITCHEN"
                                    ? "Kitchen Practical"
                                    : sub.subjectType === "PRACTICAL"
                                      ? "Practical"
                                      : sub.subjectType === "THEORY"
                                        ? "Theory"
                                        : sub.subjectType}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-center font-bold text-slate-900">{sub.credits.toFixed(1)}</td>
                            </tr>
                          ))
                        ) : (
                          <tr><td colSpan={4} className="py-8 px-4 text-center text-slate-500">No curriculum subjects are recorded for this semester.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="mt-4 p-3 bg-slate-50 border border-slate-200/80 rounded-lg flex items-center justify-between text-xs text-slate-600">
                    <span className="font-semibold text-slate-800">Semester curriculum subjects</span>
                    <span className="font-mono font-bold text-slate-900 bg-white px-2.5 py-1 rounded border border-slate-200">
                      {curriculum ? curriculum.activeSubjects.length : "Unavailable"}
                    </span>
                  </div>
                </div>

              </div>

              {/* RIGHT 1/3: Financial Voucher, Compliance Vault & Personal Dossier */}
              <div className="space-y-6">
                {/* Live fee-ledger summary */}
                <div className="bg-card-comfort rounded-xl border border-emerald-200/80 p-5 shadow-2xs relative overflow-hidden bg-gradient-to-b from-white to-emerald-50/30">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center space-x-2">
                      <div className="h-8 w-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                        <Icon name="currency-rupee" className="h-4 w-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">Fee Ledger Summary</h3>
                        <p className="text-[10px] text-slate-500">Recorded invoices and payments</p>
                      </div>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 shadow-2xs">
                      {feeLedger
                        ? feeLedger.summary.feeClearanceStatus.replaceAll("_", " ")
                        : isLoadingFeeLedger
                          ? "LOADING"
                          : "UNAVAILABLE"}
                    </span>
                  </div>

                  <div className="p-3 bg-white rounded-lg border border-emerald-100 space-y-2 text-xs">
                    <div className="flex justify-between items-center text-slate-600">
                      <span>Invoices recorded:</span>
                      <strong className="font-mono text-slate-900">{feeLedger?.invoices.length ?? "—"}</strong>
                    </div>
                    <div className="flex justify-between items-center text-slate-600">
                      <span>Total demand:</span>
                      <strong className="text-slate-900">{feeLedger ? `₹${feeLedger.summary.totalDemand.toLocaleString("en-IN")}` : "—"}</strong>
                    </div>
                    <div className="flex justify-between items-center text-slate-600">
                      <span>Total Paid:</span>
                      <strong className="text-emerald-700">{feeLedger ? `₹${feeLedger.summary.totalPaid.toLocaleString("en-IN")}` : "—"}</strong>
                    </div>
                    <div className="border-t border-slate-100 pt-2 flex justify-between items-center text-slate-800">
                      <span className="font-bold">Outstanding Balance:</span>
                      <span className="font-mono font-black text-emerald-700 text-sm">
                        {feeLedger ? `₹${feeLedger.summary.outstandingBalance.toLocaleString("en-IN")}` : "—"}
                      </span>
                    </div>
                    {!feeLedger && !isLoadingFeeLedger && feeLedgerError && (
                      <p className="pt-1 text-rose-700">{feeLedgerError}</p>
                    )}
                  </div>

                  <div className="mt-4 pt-3 border-t border-emerald-100 flex items-center justify-between">
                    <span className="text-[11px] text-slate-500 font-mono">
                      {feeLedger
                        ? `${feeLedger.invoices.reduce((count, invoice) => count + invoice.receipts.length, 0)} receipts recorded`
                        : isLoadingFeeLedger ? "Loading receipts..." : "Receipt data unavailable"}
                    </span>
                    <TactileButton
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        const firstReceipt = feeLedger?.invoices?.[0]?.receipts?.[0];
                        if (firstReceipt) {
                          handleViewReceipt(firstReceipt.id);
                        } else {
                          handleTabChange("fees");
                        }
                      }}
                    >
                      {feeLedger?.invoices.some((invoice) => invoice.receipts.length > 0) ? "View Receipt" : "View Fee Ledger"}
                    </TactileButton>
                  </div>
                </div>

                {/* Compliance Vault Card */}
                <div className="bg-card-comfort rounded-xl border border-comfort p-5 shadow-2xs">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center space-x-2">
                      <div className="h-8 w-8 rounded-lg bg-blue-50 text-[#1657D9] flex items-center justify-center font-bold">
                        <Icon name="document-duplicate" className="h-4 w-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">Compliance Vault</h3>
                        <p className="text-[10px] text-slate-500">Student-submitted documents</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleTabChange("documents")}
                      className="text-xs font-semibold text-[#1657D9] hover:underline cursor-pointer"
                    >
                      Manage
                    </button>
                  </div>

                  <div className="space-y-2 text-xs">
                    <p className="text-slate-700">{documentsSummary.totalCount} documents on file</p>
                    <p className="text-emerald-700">{documentsSummary.verifiedCount} verified</p>
                    <p className="text-amber-700">{documentsSummary.pendingCount} pending review</p>
                    <p className="text-rose-700">{documentsSummary.rejectedCount} rejected</p>
                  </div>
                </div>

                {/* Examination Standing */}
                <div className="bg-card-comfort rounded-xl border border-comfort p-5 shadow-2xs">
                  <div className="flex items-center space-x-2 mb-3">
                    <div className="h-8 w-8 rounded-lg bg-purple-50 text-purple-700 flex items-center justify-center font-bold">
                      <Icon name="award" className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Examination Standing</h3>
                      <p className="text-[10px] text-slate-500">Published results</p>
                    </div>
                  </div>

                  <div className="p-3 bg-purple-50/50 border border-purple-100 rounded-lg text-xs text-purple-900 space-y-1">
                    <p className="text-[11px] text-purple-800">
                      Published examination results for your account appear in the Examinations section.
                    </p>
                  </div>
                </div>

                {/* Personal Academic Record Dossier */}
                <div className="bg-card-comfort rounded-xl border border-comfort p-5 shadow-2xs">
                  <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center space-x-2">
                    <Icon name="user-circle" className="h-4 w-4 text-[#1657D9]" />
                    <span>Personal Academic Dossier</span>
                  </h3>

                  <div className="space-y-2.5 text-xs">
                    <div className="flex justify-between py-1 border-b border-slate-100">
                      <span className="text-slate-500">Date of Birth:</span>
                      <strong className="text-slate-900">
                        {new Date(student.dob).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                      </strong>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100">
                      <span className="text-slate-500">Blood Group:</span>
                      <strong className="text-slate-900">{student.bloodGroup || "Not recorded"}</strong>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100">
                      <span className="text-slate-500">Institutional Email:</span>
                      <span className="font-mono text-slate-800 text-[11px] truncate max-w-[170px]" title={student.email}>
                        {student.email}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Academic Calendar & Events Quick Access */}
                <div className="bg-card-comfort rounded-xl border border-comfort p-5 shadow-2xs">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center space-x-2">
                      <div className="h-8 w-8 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold">
                        <Icon name="calendar" className="h-4 w-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">Events & Academic Schedule</h3>
                        <p className="text-[10px] text-slate-500">Terms, exams, and institutional holidays</p>
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 mb-4">
                    Explore the official master schedule for semester examinations, holidays, workshops, and deadlines.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleTabChange("calendar")}
                    className="w-full py-2 px-3 rounded-lg text-xs font-semibold bg-[#1657D9] text-white hover:bg-blue-700 transition-colors flex items-center justify-center space-x-1.5 cursor-pointer shadow-2xs"
                  >
                    <span>Open Events Calendar</span>
                    <Icon name="chevron-right" className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Academics & Curriculum */}
        {activeTab === "academics" && (
          <div className="space-y-6 animate-fade-in">
            {/* Active Semester Curriculum Table */}
            <div className="bg-card-comfort rounded-xl border border-comfort p-6 shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                    <Icon name="book-open" className="h-5 w-5 text-[#1657D9]" />
                    <span>Current Semester Curriculum</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Prescribed institutional subjects and credit weightings for your active semester.
                  </p>
                </div>

                {activePlacement && (
                  <span className="text-xs font-semibold px-3 py-1 rounded-full bg-blue-50 text-[#1657D9] border border-blue-200">
                    Semester {activePlacement.semesterNumber} • {activePlacement.programmeCode}
                  </span>
                )}
              </div>

              {isLoadingCurriculum ? (
                <div className="py-12 text-center text-slate-500 text-sm">
                  <span className="inline-block h-6 w-6 border-2 border-[#1657D9] border-t-transparent rounded-full animate-spin mb-2"></span>
                  <p>Loading prescribed curriculum subjects...</p>
                </div>
              ) : curriculum?.activeSubjects && curriculum.activeSubjects.length > 0 ? (
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left text-sm text-slate-700">
                    <thead className="bg-card-surface border-b border-comfort text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="py-3 px-4">Subject Code</th>
                        <th className="py-3 px-4">Subject Title</th>
                        <th className="py-3 px-4">Type</th>
                        <th className="py-3 px-4 text-center">Credits</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {curriculum.activeSubjects.map((sub) => (
                        <tr key={sub.id} className="hover:bg-slate-50/60 transition-colors">
                          <td className="py-3 px-4 font-mono font-semibold text-[#1657D9]">
                            {sub.code}
                          </td>
                          <td className="py-3 px-4 font-semibold text-slate-900">
                            {sub.title}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${sub.subjectType === "PRACTICAL_KITCHEN"
                                ? "bg-amber-50 text-amber-800 border-amber-200"
                                : "bg-blue-50 text-blue-800 border-blue-200"
                                }`}
                            >
                              {sub.subjectType === "PRACTICAL_KITCHEN" ? "Kitchen Practical" : "Theory"}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center font-bold text-slate-900">
                            {sub.credits}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-8 text-center border-2 border-dashed border-slate-200 rounded-xl">
                  <Icon name="document-text" className="h-8 w-8 text-slate-400 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-slate-700">Curriculum Not Yet Assigned</p>
                  <p className="text-xs text-slate-500 mt-1">
                    No active subject allocations were found for your current semester division.
                  </p>
                </div>
              )}
            </div>

            {/* Academic Progression Lifecycle Standing Card */}
            <div className="bg-card-comfort rounded-xl border border-comfort p-6 shadow-2xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h2 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                    <Icon name="arrow-path" className="h-5 w-5 text-[#1657D9]" />
                    <span>Academic Progression & Lifecycle Standing</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Official progression status governing transition to the subsequent academic semester.
                  </p>
                </div>
                {activePlacement && (
                  <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-50 text-[#1657D9] border border-blue-200">
                    <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse"></span>
                    <span>Active Placement: Sem {activePlacement.semesterNumber} ({activePlacement.divisionName})</span>
                  </span>
                )}
              </div>

              {/* Status Advisory Banner */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center space-x-2">
                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">Current Standing:</span>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                      {activePlacement?.status === "ENROLLED" ? "ENROLLED (In Session)" : activePlacement?.status || "IN_SESSION"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    Academic Year {activePlacement?.academicYearCode || "Current"} • Division {activePlacement?.divisionName || "A"} • Curriculum Term {activePlacement?.semesterNumber || 1}
                  </p>
                </div>
                <div className="text-right text-[11px] text-slate-500">
                  <p>Historical records preserved</p>
                  <p className="font-mono text-slate-400">PRN: {profile.student.prn}</p>
                </div>
              </div>

              {/* Historical Enrolment Timeline */}
              <div className="pt-2">
                <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">Enrolment Progression Timeline</h3>
                {curriculum?.enrolments && curriculum.enrolments.length > 0 ? (
                  <div className="space-y-2.5">
                    {curriculum.enrolments.map((enr) => (
                      <div
                        key={enr.id}
                        className="p-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50/50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start sm:items-center space-x-3">
                          <div className={`h-8 w-8 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 ${enr.status === "ENROLLED" ? "bg-blue-100 text-[#1657D9]" : "bg-slate-100 text-slate-600"
                            }`}>
                            S{enr.semester.semesterNumber}
                          </div>
                          <div>
                            <p className="text-sm font-bold text-slate-900">
                              Semester {enr.semester.semesterNumber} • Division {enr.division.name}
                            </p>
                            <p className="text-xs text-slate-500">
                              {enr.programme.name} • {enr.academicYear.name}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center space-x-3 text-xs">
                          <span className="text-slate-400 font-mono text-[11px]">
                            {new Date(enr.enrolledAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] uppercase border ${enr.status === "ENROLLED"
                              ? "bg-blue-50 text-[#1657D9] border-blue-200"
                              : enr.status === "COMPLETED"
                                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                : "bg-slate-100 text-slate-700 border-slate-200"
                              }`}
                          >
                            {enr.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 py-3">No historical enrolment progression records logged.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB: Class Schedule / Timetable */}
        {activeTab === "timetable" && (
          <div className="space-y-6 animate-fade-in">
            {/* Active Placement Card */}
            <div className="bg-card-comfort rounded-xl border border-comfort p-6 shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                    <Icon name="calendar" className="h-5 w-5 text-[#1657D9]" />
                    <span>Current Class Schedule</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Persisted weekly academic timetable derived from your active semester enrolment and division.
                  </p>
                </div>

                {timetable?.placement ? (
                  <div className="inline-flex items-center space-x-2 bg-blue-50 border border-blue-200 rounded-lg px-3 py-1.5 text-xs text-blue-900 font-semibold">
                    <span>{timetable.placement.programmeCode}</span>
                    <span>•</span>
                    <span>Semester {timetable.placement.semesterNumber}</span>
                    <span>•</span>
                    <span>Division {timetable.placement.divisionName}</span>
                    <span>•</span>
                    <span className="text-blue-600">{timetable.placement.academicYearName}</span>
                  </div>
                ) : activePlacement ? (
                  <div className="inline-flex items-center space-x-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-700 font-semibold">
                    <span>Semester {activePlacement.semesterNumber}</span>
                    <span>•</span>
                    <span>Division {activePlacement.divisionName}</span>
                  </div>
                ) : null}
              </div>
            </div>

            {/* Timetable State Rendering */}
            {isLoadingTimetable ? (
              <div className="bg-card-comfort rounded-xl border border-comfort p-12 text-center shadow-2xs">
                <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-[#1657D9] border-t-transparent mb-3" />
                <p className="text-sm font-semibold text-slate-700">Loading Academic Schedule...</p>
                <p className="text-xs text-slate-500 mt-1">Retrieving scheduled class sessions for your active placement.</p>
              </div>
            ) : timetableError ? (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-8 text-center shadow-2xs">
                <Icon name="exclamation-triangle" className="h-10 w-10 text-amber-500 mx-auto mb-3" />
                <h3 className="text-base font-bold text-amber-900">Enrolment Notice</h3>
                <p className="text-xs text-amber-800 max-w-md mx-auto mt-1">
                  {timetableError === "No active semester enrolment found for authenticated student." ||
                    timetableError.includes("enrolment")
                    ? "No active semester enrolment found for your account. Please contact the Academic Office."
                    : timetableError}
                </p>
              </div>
            ) : timetable && timetable.entries.length === 0 ? (
              <div className="bg-card-comfort rounded-xl border border-comfort p-12 text-center shadow-2xs">
                <div className="h-12 w-12 rounded-xl bg-slate-100 flex items-center justify-center mx-auto mb-3 text-slate-400">
                  <Icon name="calendar" className="h-6 w-6" />
                </div>
                <h3 className="text-base font-bold text-slate-800">Schedule Notice</h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto mt-1.5 leading-relaxed">
                  No timetable has been published for your current semester and division yet.
                </p>
              </div>
            ) : timetable && timetable.entries.length > 0 ? (
              <div className="space-y-4">
                {(["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"] as const).map((day) => {
                  const dayEntries = timetable.entries
                    .filter((e) => e.dayOfWeek === day)
                    .sort((a, b) => a.startTime.localeCompare(b.startTime));

                  if (dayEntries.length === 0) return null;

                  return (
                    <div
                      key={day}
                      className="bg-card-comfort rounded-xl border border-comfort overflow-hidden shadow-2xs"
                    >
                      <div className="bg-slate-50 px-5 py-3 border-b border-slate-200 flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <span className="h-2 w-2 rounded-full bg-[#1657D9]" />
                          <h3 className="text-xs font-bold text-slate-900 tracking-wider uppercase">
                            {day}
                          </h3>
                        </div>
                        <span className="text-xs font-medium text-slate-500">
                          {dayEntries.length} {dayEntries.length === 1 ? "Session" : "Sessions"}
                        </span>
                      </div>

                      <div className="divide-y divide-slate-100">
                        {dayEntries.map((entry) => (
                          <div
                            key={entry.id}
                            className="p-4 sm:p-5 hover:bg-slate-50/60 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="flex items-start space-x-3.5">
                              {/* Time Pill */}
                              <div className="bg-blue-50 border border-blue-200 text-[#1657D9] rounded-lg px-3 py-1.5 text-center min-w-[95px] shrink-0">
                                <p className="text-xs font-bold font-mono">{entry.startTime}</p>
                                <p className="text-[10px] text-blue-600 font-medium">to {entry.endTime}</p>
                              </div>

                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-xs font-mono font-bold text-[#1657D9] bg-blue-50 px-2 py-0.5 rounded border border-blue-200/50">
                                    {entry.subject.code}
                                  </span>
                                  <h4 className="text-sm font-bold text-slate-900">
                                    {entry.subject.title}
                                  </h4>
                                  <span
                                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${entry.sessionType === "PRACTICAL_KITCHEN" || entry.sessionType === "PRACTICAL"
                                      ? "bg-amber-50 text-amber-800 border-amber-200"
                                      : "bg-slate-100 text-slate-700 border-slate-200"
                                      }`}
                                  >
                                    {entry.sessionType === "PRACTICAL_KITCHEN"
                                      ? "Kitchen Practical"
                                      : entry.sessionType}
                                  </span>
                                </div>

                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                                  <span>
                                    Faculty: <strong className="text-slate-700">{entry.staffName}</strong>
                                  </span>
                                  {entry.room && (
                                    <>
                                      <span>•</span>
                                      <span>
                                        Room / Facility: <strong className="text-slate-700">{entry.room}</strong>
                                      </span>
                                    </>
                                  )}
                                  <span>•</span>
                                  <span>
                                    Credits: <strong className="text-slate-700">{entry.subject.credits}</strong>
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="sm:self-center">
                              <span
                                className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${entry.status === "ACTIVE" || entry.status === "SCHEDULED"
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : "bg-slate-100 text-slate-700 border-slate-200"
                                  }`}
                              >
                                {entry.status}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
        )}

        {/* TAB: Attendance */}
        {activeTab === "attendance" && (
          <div className="space-y-6 animate-fade-in">
            {/* 1. Mandatory Neutral Institutional Advisory Banner */}
            <div className="bg-amber-50/90 border border-amber-200/90 rounded-xl p-4 sm:p-5 flex items-start space-x-3.5 text-amber-900 shadow-2xs">
              <Icon name="shield-alert" className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed space-y-1">
                <p className="font-bold text-amber-950 text-sm">Recorded attendance data</p>
                <p className="text-amber-900">
                  This view reports recorded sessions and attendance counts. It does not apply an attendance threshold or determine examination eligibility.
                </p>
              </div>
            </div>

            {/* Attendance State Rendering */}
            {isLoadingAttendance ? (
              <div className="bg-card-comfort rounded-xl border border-comfort p-12 text-center shadow-2xs">
                <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-[#1657D9] border-t-transparent mb-3" />
                <p className="text-sm font-semibold text-slate-700">Loading Attendance Metrics...</p>
                <p className="text-xs text-slate-500 mt-1">Retrieving recorded session attendance records for your profile.</p>
              </div>
            ) : attendanceError ? (
              <div className="bg-rose-50 border border-rose-200 rounded-xl p-8 text-center shadow-2xs">
                <Icon name="exclamation-triangle" className="h-10 w-10 text-rose-500 mx-auto mb-3" />
                <h3 className="text-base font-bold text-rose-900">Unable to Load Attendance</h3>
                <p className="text-xs text-rose-800 max-w-md mx-auto mt-1">{attendanceError}</p>
              </div>
            ) : attendance ? (
              <>
                {/* 2. Transparent Raw Counts KPI Cards */}
                <div className="space-y-2">
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    <div className="bg-card-comfort rounded-xl border border-comfort p-4 shadow-2xs">
                      <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                        Sessions Held
                      </span>
                      <p className="text-2xl font-bold text-slate-900 mt-1">
                        {attendance.summary.totalConductedSessions}
                      </p>
                      <span className="text-[10px] text-slate-400">Total sessions</span>
                    </div>

                    <div className="bg-card-comfort rounded-xl border border-emerald-300/70 bg-emerald-50/30 p-4 shadow-2xs">
                      <span className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wider">
                        Present
                      </span>
                      <p className="text-2xl font-bold text-emerald-600 mt-1">
                        {attendance.summary.presentCount}
                      </p>
                      <span className="text-[10px] text-emerald-700/80">Attended on time</span>
                    </div>

                    <div className="bg-card-comfort rounded-xl border border-amber-300/70 bg-amber-50/30 p-4 shadow-2xs">
                      <span className="text-[11px] font-semibold text-amber-700 uppercase tracking-wider">
                        Late
                      </span>
                      <p className="text-2xl font-bold text-amber-600 mt-1">
                        {attendance.summary.lateCount}
                      </p>
                      <span className="text-[10px] text-amber-700/80">Admitted with delay</span>
                    </div>

                    <div className="bg-card-comfort rounded-xl border border-rose-300/70 bg-rose-50/30 p-4 shadow-2xs">
                      <span className="text-[11px] font-semibold text-rose-700 uppercase tracking-wider">
                        Absent
                      </span>
                      <p className="text-2xl font-bold text-rose-600 mt-1">
                        {attendance.summary.absentCount}
                      </p>
                      <span className="text-[10px] text-rose-700/80">Unattended sessions</span>
                    </div>

                    <div className="bg-card-comfort rounded-xl border border-indigo-300/70 bg-indigo-50/30 p-4 shadow-2xs">
                      <span className="text-[11px] font-semibold text-indigo-700 uppercase tracking-wider">
                        Excused
                      </span>
                      <p className="text-2xl font-bold text-indigo-600 mt-1">
                        {attendance.summary.excusedCount}
                      </p>
                      <span className="text-[10px] text-indigo-700/80">Approved leaves</span>
                    </div>

                    <div className="bg-card-comfort rounded-xl border border-comfort p-4 shadow-2xs">
                      <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                        Recorded Total
                      </span>
                      <p className="text-2xl font-bold text-slate-900 mt-1">
                        {attendance.summary.totalRecordedOpportunities}
                      </p>
                      <span className="text-[10px] text-slate-400">Total opportunities</span>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-500 italic px-1">
                    * Present and Late represent attended sessions; Excused represents approved institutional or medical absences. All metrics display verifiable recorded counts; no automated compliance verdicts or examination exclusions are calculated.
                  </p>
                </div>

                {attendance.summary.totalRecordedOpportunities === 0 && attendance.records.length === 0 ? (
                  <div className="bg-card-comfort rounded-xl border border-comfort p-12 text-center shadow-2xs">
                    <div className="h-12 w-12 rounded-xl bg-slate-100 flex items-center justify-center mx-auto mb-3 text-slate-400">
                      <Icon name="clipboard-check" className="h-6 w-6" />
                    </div>
                    <h3 className="text-base font-bold text-slate-800">No Attendance Records</h3>
                    <p className="text-xs text-slate-500 max-w-md mx-auto mt-1.5 leading-relaxed">
                      No attendance records logged for your classes yet. Attendance records will appear here as faculty conduct sessions.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* 3. Subject-wise Session Counts Table */}
                    <div className="bg-card-comfort rounded-xl border border-comfort p-6 shadow-2xs">
                      <div className="mb-4">
                        <h3 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                          <Icon name="chart-bar" className="h-5 w-5 text-[#1657D9]" />
                          <span>Subject-Wise Session Counts</span>
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Verifiable count of sessions conducted and attendance statuses recorded per enrolled subject.
                        </p>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs text-slate-600">
                          <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                            <tr>
                              <th className="py-3 px-4">Code</th>
                              <th className="py-3 px-4">Subject Title</th>
                              <th className="py-3 px-4 text-center">Conducted</th>
                              <th className="py-3 px-4 text-center text-emerald-700">Present</th>
                              <th className="py-3 px-4 text-center text-amber-700">Late</th>
                              <th className="py-3 px-4 text-center text-rose-700">Absent</th>
                              <th className="py-3 px-4 text-center text-indigo-700">Excused</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {attendance.summary.subjectBreakdown.map((sb) => (
                              <tr key={sb.subjectId} className="hover:bg-slate-50/60 transition-colors">
                                <td className="py-3 px-4 font-mono font-bold text-[#1657D9]">
                                  {sb.subjectCode}
                                </td>
                                <td className="py-3 px-4 font-semibold text-slate-900">
                                  {sb.subjectTitle}
                                </td>
                                <td className="py-3 px-4 text-center font-bold text-slate-900">
                                  {sb.conductedSessions}
                                </td>
                                <td className="py-3 px-4 text-center font-semibold text-emerald-600">
                                  {sb.presentCount}
                                </td>
                                <td className="py-3 px-4 text-center font-semibold text-amber-600">
                                  {sb.lateCount}
                                </td>
                                <td className="py-3 px-4 text-center font-semibold text-rose-600">
                                  {sb.absentCount}
                                </td>
                                <td className="py-3 px-4 text-center font-semibold text-indigo-600">
                                  {sb.excusedCount}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* 4. Chronological Attendance Session History */}
                    <div className="bg-card-comfort rounded-xl border border-comfort p-6 shadow-2xs">
                      <div className="mb-4">
                        <h3 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                          <Icon name="clock" className="h-5 w-5 text-[#1657D9]" />
                          <span>Chronological Session Ledger</span>
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Individual session attendance entries recorded by faculty members.
                        </p>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs text-slate-600">
                          <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                            <tr>
                              <th className="py-3 px-4">Date</th>
                              <th className="py-3 px-4">Time Slot</th>
                              <th className="py-3 px-4">Subject</th>
                              <th className="py-3 px-4">Type</th>
                              <th className="py-3 px-4">Topic Covered</th>
                              <th className="py-3 px-4">Faculty</th>
                              <th className="py-3 px-4 text-center">Status</th>
                              <th className="py-3 px-4">Remarks</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {attendance.records.map((rec) => (
                              <tr key={rec.id} className="hover:bg-slate-50/60 transition-colors">
                                <td className="py-3 px-4 whitespace-nowrap font-medium text-slate-900">
                                  {new Date(rec.sessionDate).toLocaleDateString("en-IN", {
                                    year: "numeric",
                                    month: "short",
                                    day: "numeric",
                                  })}
                                </td>
                                <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                                  {rec.startTime} - {rec.endTime}
                                </td>
                                <td className="py-3 px-4">
                                  <span className="font-mono font-bold text-[#1657D9] mr-1.5">
                                    {rec.subjectCode}
                                  </span>
                                  <span className="text-slate-900 font-medium">{rec.subjectTitle}</span>
                                </td>
                                <td className="py-3 px-4">
                                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                                    {rec.sessionType}
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-slate-700 max-w-[200px] truncate">
                                  {rec.topicCovered || "—"}
                                </td>
                                <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                                  {rec.facultyName}
                                </td>
                                <td className="py-3 px-4 text-center">
                                  <span
                                    className={`inline-block px-2.5 py-0.5 rounded-full font-semibold text-[10px] border ${rec.status === "PRESENT"
                                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                      : rec.status === "LATE"
                                        ? "bg-amber-50 text-amber-700 border-amber-200"
                                        : rec.status === "EXCUSED"
                                          ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                                          : "bg-rose-50 text-rose-700 border-rose-200"
                                      }`}
                                  >
                                    {rec.status}
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-slate-500 max-w-[150px] truncate">
                                  {rec.remarks || "—"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </>
                )}
              </>
            ) : null}
          </div>
        )}

        {/* TAB: Examinations */}
        {activeTab === "examinations" && (
          <div className="space-y-6 animate-fade-in">
            {/* Header Card */}
            <div className="bg-card-comfort rounded-xl border border-comfort p-6 shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                    <Icon name="award" className="h-5 w-5 text-[#1657D9]" />
                    <span>Published Examination Results</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Official evaluation scorecards released by the Examination Office. Only published results are shown.
                  </p>
                </div>

                <div className="inline-flex items-center space-x-2 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5 text-xs text-emerald-800 font-semibold">
                  <Icon name="check-circle" className="h-4 w-4 text-emerald-600" />
                  <span>Published</span>
                </div>
              </div>
            </div>

            {/* Results State Rendering */}
            {isLoadingExamResults ? (
              <div className="bg-card-comfort rounded-xl border border-comfort p-12 text-center shadow-2xs">
                <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-[#1657D9] border-t-transparent mb-3" />
                <p className="text-sm font-semibold text-slate-700">Loading Examination Scorecards...</p>
                <p className="text-xs text-slate-500 mt-1">Retrieving official published results for your account.</p>
              </div>
            ) : examResultsError ? (
              <div className="bg-rose-50 border border-rose-200 rounded-xl p-8 text-center shadow-2xs">
                <Icon name="exclamation-triangle" className="h-10 w-10 text-rose-500 mx-auto mb-3" />
                <h3 className="text-base font-bold text-rose-900">Unable to Load Results</h3>
                <p className="text-xs text-rose-800 max-w-md mx-auto mt-1">{examResultsError}</p>
              </div>
            ) : examResults && examResults.results.length === 0 ? (
              <div className="bg-card-comfort rounded-xl border border-comfort p-12 text-center shadow-2xs">
                <div className="h-12 w-12 rounded-xl bg-slate-100 flex items-center justify-center mx-auto mb-3 text-slate-400">
                  <Icon name="award" className="h-6 w-6" />
                </div>
                <h3 className="text-base font-bold text-slate-800">Examination Results & Scorecards</h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto mt-1.5 leading-relaxed">
                  No examination results have been published for your account yet. Published results will appear here when they become available.
                </p>
              </div>
            ) : examResults && examResults.results.length > 0 ? (
              <div className="space-y-6">
                {examResults.results.map((res) => (
                  <div
                    key={res.id}
                    className="bg-card-comfort rounded-xl border border-comfort overflow-hidden shadow-2xs"
                  >
                    {/* Scorecard Header */}
                    <div className="bg-slate-50 p-5 sm:p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className="font-mono text-xs font-bold text-[#1657D9] bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded">
                            {res.examSession.sessionCode}
                          </span>
                          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                            {res.examSession.sessionType}
                          </span>
                          <span className="text-xs text-slate-400">•</span>
                          <span className="text-xs text-slate-600 font-medium">
                            {res.semester.programmeName}
                          </span>
                        </div>

                        <h3 className="text-lg font-bold text-slate-900">
                          {res.examSession.name}
                        </h3>

                        <p className="text-xs text-slate-500 mt-0.5">
                          Semester {res.semester.semesterNumber} •{" "}
                          {res.publishedAt
                            ? `Officially published on ${new Date(res.publishedAt).toLocaleDateString("en-IN", {
                              year: "numeric",
                              month: "long",
                              day: "numeric",
                            })}`
                            : "Published Record"}
                        </p>
                      </div>

                      {/* Result Verdict Badge */}
                      <div className="sm:text-right">
                        <span
                          className={`inline-block px-3.5 py-1.5 rounded-full font-bold text-xs border tracking-wide ${res.resultStatus === "PASSED"
                            ? "bg-emerald-50 text-emerald-800 border-emerald-300 shadow-2xs"
                            : res.resultStatus === "ATKT"
                              ? "bg-amber-50 text-amber-800 border-amber-300 shadow-2xs"
                              : res.resultStatus === "FAILED"
                                ? "bg-rose-50 text-rose-800 border-rose-300 shadow-2xs"
                                : "bg-blue-50 text-blue-800 border-blue-300 shadow-2xs"
                            }`}
                        >
                          {res.resultStatus}
                        </span>
                      </div>
                    </div>

                    {/* Aggregate Performance Strip */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 bg-slate-50/40 border-b border-slate-200">
                      <div className="p-4 text-center">
                        <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                          Total Marks
                        </span>
                        <p className="text-lg font-bold text-slate-900 mt-0.5">
                          {res.totalMarksObtained !== null ? res.totalMarksObtained : "—"}{" "}
                          <span className="text-xs text-slate-400 font-normal">/ {res.totalMaxMarks}</span>
                        </p>
                      </div>

                      <div className="p-4 text-center">
                        <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                          Percentage
                        </span>
                        <p className="text-lg font-bold text-slate-900 mt-0.5">
                          {res.percentage !== null ? `${res.percentage.toFixed(1)}%` : "—"}
                        </p>
                      </div>

                      <div className="p-4 text-center">
                        <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                          SGPA
                        </span>
                        <p className="text-lg font-bold text-[#1657D9] mt-0.5 font-mono">
                          {res.sgpa !== null ? res.sgpa.toFixed(2) : "—"}
                        </p>
                      </div>

                      <div className="p-4 text-center">
                        <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                          Letter Grade
                        </span>
                        <p className="text-lg font-bold text-slate-900 mt-0.5 font-mono">
                          {res.letterGrade || "—"}
                        </p>
                      </div>
                    </div>

                    {/* Subject Breakdown Table */}
                    <div className="p-5 sm:p-6">
                      <div className="mb-3">
                        <h4 className="text-sm font-bold text-slate-900">
                          Course-Wise Evaluation Breakdown
                        </h4>
                        <p className="text-xs text-slate-500">
                          Individual subject evaluation marks, credit ratings, and grade allocations.
                        </p>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs text-slate-600">
                          <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                            <tr>
                              <th className="py-3 px-4">Subject Code</th>
                              <th className="py-3 px-4">Subject Title</th>
                              <th className="py-3 px-4">Type</th>
                              <th className="py-3 px-4 text-center">Credits</th>
                              <th className="py-3 px-4 text-center">Max</th>
                              <th className="py-3 px-4 text-center">Obtained</th>
                              <th className="py-3 px-4 text-center font-mono">GP</th>
                              <th className="py-3 px-4 text-center font-mono">Grade</th>
                              <th className="py-3 px-4 text-center">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {res.subjectResults.map((sr) => (
                              <tr key={sr.id} className="hover:bg-slate-50/60 transition-colors">
                                <td className="py-3 px-4 font-mono font-bold text-[#1657D9]">
                                  {sr.subjectCode}
                                </td>
                                <td className="py-3 px-4 font-semibold text-slate-900">
                                  {sr.subjectTitle}
                                </td>
                                <td className="py-3 px-4">
                                  <span
                                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${sr.subjectType === "PRACTICAL_KITCHEN" || sr.subjectType === "PRACTICAL"
                                      ? "bg-amber-50 text-amber-800 border-amber-200"
                                      : "bg-blue-50 text-blue-800 border-blue-200"
                                      }`}
                                  >
                                    {sr.subjectType === "PRACTICAL_KITCHEN" ? "Practical Kitchen" : "Theory"}
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-center font-bold text-slate-900">
                                  {sr.credits}
                                </td>
                                <td className="py-3 px-4 text-center text-slate-500">
                                  {sr.totalMaxMarks}
                                </td>
                                <td className="py-3 px-4 text-center font-bold text-slate-900">
                                  {sr.totalMarksObtained !== null ? sr.totalMarksObtained : "—"}
                                </td>
                                <td className="py-3 px-4 text-center font-mono text-slate-700">
                                  {sr.gradePoint !== null ? sr.gradePoint.toFixed(1) : "—"}
                                </td>
                                <td className="py-3 px-4 text-center font-mono font-bold text-slate-900">
                                  {sr.letterGrade || "—"}
                                </td>
                                <td className="py-3 px-4 text-center">
                                  <span
                                    className={`inline-block px-2.5 py-0.5 rounded-full font-semibold text-[10px] border ${sr.status === "PASS"
                                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                      : sr.status === "FAIL"
                                        ? "bg-rose-50 text-rose-700 border-rose-200"
                                        : "bg-slate-100 text-slate-700 border-slate-200"
                                      }`}
                                  >
                                    {sr.status}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        )}

        {/* TAB 5: Fee Ledger & Receipts */}
        {activeTab === "fees" && (
          <div className="space-y-6 animate-fade-in">
            {/* Header & Status Card */}
            <div className="bg-card-comfort rounded-xl border border-comfort p-6 shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                    <Icon name="currency-rupee" className="h-5 w-5 text-[#1657D9]" />
                    <span>Student Fee Ledger & Receipts</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Record of academic invoices, recorded collections, and electronic payment receipts.
                  </p>
                </div>
                {feeLedger && (
                  <div className="flex items-center space-x-2 self-start sm:self-auto">
                    <span
                      className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border tracking-wider uppercase ${feeLedger.summary.feeClearanceStatus === "CLEARED"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : feeLedger.summary.feeClearanceStatus === "PARTIALLY_CLEARED"
                          ? "bg-amber-50 text-amber-700 border-amber-200"
                          : feeLedger.summary.feeClearanceStatus === "PENDING_DUES"
                            ? "bg-rose-50 text-rose-700 border-rose-200"
                            : "bg-slate-100 text-slate-700 border-slate-200"
                        }`}
                    >
                      <Icon
                        name={
                          feeLedger.summary.feeClearanceStatus === "CLEARED"
                            ? "check-circle"
                            : "shield-alert"
                        }
                        className="h-3.5 w-3.5 mr-1.5"
                      />
                      {feeLedger.summary.feeClearanceStatus.replace("_", " ")}
                    </span>
                  </div>
                )}
              </div>

              {/* Four Financial KPI Summary Cards */}
              {feeLedger && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
                  <div className="bg-slate-50 rounded-lg p-4 border border-slate-200/80">
                    <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                      Billed Demand
                    </div>
                    <div className="text-xl font-extrabold text-slate-900">
                      ₹{feeLedger.summary.totalDemand.toLocaleString("en-IN")}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1">
                      Sum of issued invoices
                    </div>
                  </div>

                  <div className="bg-slate-50 rounded-lg p-4 border border-slate-200/80">
                    <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                      Recorded Payments
                    </div>
                    <div className="text-xl font-extrabold text-emerald-700">
                      ₹{feeLedger.summary.totalPaid.toLocaleString("en-IN")}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1">
                      Recorded collections
                    </div>
                  </div>

                  <div className="bg-slate-50 rounded-lg p-4 border border-slate-200/80">
                    <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                      Outstanding Balance
                    </div>
                    <div
                      className={`text-xl font-extrabold ${feeLedger.summary.outstandingBalance > 0
                        ? "text-rose-700"
                        : "text-slate-900"
                        }`}
                    >
                      ₹{feeLedger.summary.outstandingBalance.toLocaleString("en-IN")}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1">
                      Payable to institution
                    </div>
                  </div>

                  <div className="bg-slate-50 rounded-lg p-4 border border-slate-200/80">
                    <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                      Overpayment Credit
                    </div>
                    <div className="text-xl font-extrabold text-blue-700">
                      ₹{feeLedger.summary.overpaymentCredit.toLocaleString("en-IN")}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1">
                      Unapplied credit balance
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Financial Transparency / Tracking Scope Notice */}
            <div className="bg-blue-50/70 border border-blue-200/80 rounded-xl p-4 flex items-start space-x-3 text-xs text-blue-900 leading-relaxed">
              <Icon name="information-circle" className="h-5 w-5 text-[#1657D9] flex-shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">Financial Scope Notice: </span>
                CampusOS currently supports single-direction student invoice and recorded-payment tracking. It is not a full accounting or reconciliation system. A receipt confirms a payment recorded in CampusOS; independent bank settlement is not implied.
              </div>
            </div>

            {/* Error Message */}
            {feeLedgerError && (
              <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-center space-x-3 text-xs text-rose-800">
                <Icon name="shield-alert" className="h-5 w-5 text-rose-600 flex-shrink-0" />
                <span>{feeLedgerError}</span>
              </div>
            )}

            {/* Loading State */}
            {isLoadingFeeLedger ? (
              <div className="bg-card-comfort rounded-xl border border-comfort p-12 text-center shadow-2xs">
                <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-slate-200 border-t-[#1657D9] mb-3" />
                <p className="text-xs font-medium text-slate-600">
                  Retrieving student fee ledger records...
                </p>
              </div>
            ) : feeLedger && feeLedger.invoices.length === 0 ? (
              /* Neutral Empty State: No Invoices */
              <div className="bg-card-comfort rounded-xl border border-comfort p-12 text-center shadow-2xs">
                <div className="h-12 w-12 rounded-xl bg-slate-100 flex items-center justify-center mx-auto mb-3 text-slate-400">
                  <Icon name="document-text" className="h-6 w-6" />
                </div>
                <h3 className="text-base font-bold text-slate-800">No Invoices Issued</h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto mt-1.5 leading-relaxed">
                  No fee invoices have been issued for your account yet. If you require fee demand details, please contact the Accounts Office.
                </p>
              </div>
            ) : feeLedger && feeLedger.invoices.length > 0 ? (
              /* Invoices and Receipts Breakdown */
              <div className="space-y-6">
                {feeLedger.invoices.map((inv) => (
                  <div
                    key={inv.id}
                    className="bg-card-comfort rounded-xl border border-comfort shadow-2xs overflow-hidden"
                  >
                    {/* Invoice Header */}
                    <div className="p-5 border-b border-slate-100 bg-slate-50/60 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                      <div>
                        <div className="flex items-center space-x-2">
                          <span className="font-mono text-xs font-bold text-slate-900 bg-card-surface px-2 py-0.5 rounded border border-comfort">
                            {inv.invoiceNumber}
                          </span>
                          <span className="text-sm font-bold text-slate-800">
                            {inv.structureName}
                          </span>
                        </div>
                        <div className="flex items-center space-x-4 mt-1.5 text-xs text-slate-500">
                          <span>
                            Issued: {new Date(inv.createdAt).toLocaleDateString("en-IN")}
                          </span>
                          <span>•</span>
                          <span>
                            Due Date: {new Date(inv.dueDate).toLocaleDateString("en-IN")}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center space-x-4">
                        <div className="text-right">
                          <div className="text-[11px] text-slate-400 uppercase tracking-wider font-semibold">
                            Invoice Demand
                          </div>
                          <div className="text-base font-extrabold text-slate-900">
                            ₹{inv.totalDemand.toLocaleString("en-IN")}
                          </div>
                        </div>
                        <span
                          className={`inline-block px-3 py-1 rounded-full text-xs font-bold border tracking-wider uppercase ${inv.status === "PAID"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : inv.status === "PARTIAL"
                              ? "bg-amber-50 text-amber-700 border-amber-200"
                              : "bg-rose-50 text-rose-700 border-rose-200"
                            }`}
                        >
                          {inv.status}
                        </span>
                      </div>
                    </div>

                    <div className="p-5 space-y-5">
                      {/* Fee Heads Breakdown */}
                      <div>
                        <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center space-x-1.5">
                          <Icon name="clipboard-check" className="h-4 w-4 text-slate-400" />
                          <span>Fee Components</span>
                        </h4>
                        <div className="overflow-x-auto rounded-lg border border-slate-200">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                              <tr>
                                <th className="py-2.5 px-3">Component / Fee Head</th>
                                <th className="py-2.5 px-3 text-right">Demand Amount</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {inv.feeHeads.map((head, idx) => (
                                <tr key={idx} className="hover:bg-slate-50/50">
                                  <td className="py-2 px-3 text-slate-700 font-medium">
                                    {head.headName}
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono text-slate-900 font-semibold">
                                    ₹{head.amount.toLocaleString("en-IN")}
                                  </td>
                                </tr>
                              ))}
                              <tr className="bg-slate-50/80 font-bold text-slate-900 border-t border-slate-200">
                                <td className="py-2.5 px-3">Total Invoice Demand</td>
                                <td className="py-2.5 px-3 text-right font-mono">
                                  ₹{inv.totalDemand.toLocaleString("en-IN")}
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Recorded Receipts */}
                      <div>
                        <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center space-x-1.5">
                          <Icon name="banknotes" className="h-4 w-4 text-emerald-600" />
                          <span>Recorded Payment Receipts ({inv.receipts.length})</span>
                        </h4>

                        {inv.receipts.length === 0 ? (
                          <div className="bg-slate-50/70 border border-dashed border-slate-200 rounded-lg p-4 text-center text-xs text-slate-500">
                            No payment receipts recorded for this invoice yet.
                          </div>
                        ) : (
                          <div className="overflow-x-auto rounded-lg border border-slate-200">
                            <table className="w-full text-left text-xs">
                              <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                                <tr>
                                  <th className="py-2.5 px-3">Receipt No</th>
                                  <th className="py-2.5 px-3">Payment Date</th>
                                  <th className="py-2.5 px-3">Method</th>
                                  <th className="py-2.5 px-3">Transaction Ref</th>
                                  <th className="py-2.5 px-3 text-right">Amount Paid</th>
                                  <th className="py-2.5 px-3">Collected By</th>
                                  <th className="py-2.5 px-3 text-center">Action</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {inv.receipts.map((r) => (
                                  <tr key={r.id} className="hover:bg-slate-50/50">
                                    <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                                      {r.receiptNumber}
                                    </td>
                                    <td className="py-2.5 px-3 text-slate-600">
                                      {new Date(r.paymentDate).toLocaleDateString("en-IN")}
                                    </td>
                                    <td className="py-2.5 px-3">
                                      <span className="inline-block px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold">
                                        {r.paymentMethod}
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                                      {r.transactionReference}
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">
                                      ₹{r.amountPaid.toLocaleString("en-IN")}
                                    </td>
                                    <td className="py-2.5 px-3 text-slate-600 text-[11px]">
                                      {r.collectedByName}
                                    </td>
                                    <td className="py-2.5 px-3 text-center">
                                      <button
                                        type="button"
                                        onClick={() => handleViewReceipt(r.id)}
                                        disabled={isLoadingReceipt}
                                        className="inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-semibold bg-[#1657D9]/10 text-[#1657D9] hover:bg-[#1657D9]/20 transition-colors disabled:opacity-50"
                                      >
                                        <Icon name="eye" className="h-3.5 w-3.5 mr-1" />
                                        <span>View Voucher</span>
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            {/* Receipt Voucher Modal */}
            {selectedReceipt && (
              <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto animate-fade-in">
                <div className="bg-card-comfort rounded-2xl max-w-lg w-full p-6 border border-comfort shadow-2xl relative">
                  {/* Close button */}
                  <button
                    type="button"
                    onClick={() => setSelectedReceipt(null)}
                    className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
                  >
                    <Icon name="x-mark" className="h-5 w-5" />
                  </button>

                  {/* Voucher Header */}
                  <div className="text-center pb-4 border-b border-slate-200">
                    <div className="text-[11px] font-bold text-[#1657D9] uppercase tracking-wider">
                      RAJENDRA PRASAD INSTITUTE OF HOTEL MANAGEMENT
                    </div>
                    <h3 className="text-base font-extrabold text-slate-900 mt-0.5">
                      PAYMENT RECEIPT VOUCHER
                    </h3>
                    <div className="mt-2 inline-flex items-center space-x-2 bg-slate-50 px-3 py-1 rounded-full border border-slate-200 text-xs font-mono">
                      <span className="text-slate-500">Receipt No:</span>
                      <span className="font-bold text-slate-900">{selectedReceipt.receiptNumber}</span>
                    </div>
                  </div>

                  {/* Voucher Details */}
                  <div className="py-4 space-y-3 text-xs">
                    <div className="grid grid-cols-2 gap-2 p-3 bg-slate-50 rounded-lg border border-slate-100">
                      <div>
                        <div className="text-slate-400 text-[10px] uppercase font-semibold">Student Name</div>
                        <div className="font-bold text-slate-900">{selectedReceipt.student.fullName}</div>
                      </div>
                      <div>
                        <div className="text-slate-400 text-[10px] uppercase font-semibold">Roll No / PRN</div>
                        <div className="font-mono text-slate-800">
                          {selectedReceipt.student.rollNumber} / {selectedReceipt.student.prn}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 p-3 bg-slate-50 rounded-lg border border-slate-100">
                      <div>
                        <div className="text-slate-400 text-[10px] uppercase font-semibold">Invoice Number</div>
                        <div className="font-mono font-bold text-slate-900">
                          {selectedReceipt.invoice.invoiceNumber}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400 text-[10px] uppercase font-semibold">Fee Structure</div>
                        <div className="text-slate-800">{selectedReceipt.invoice.feeStructureName}</div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 p-3 bg-slate-50 rounded-lg border border-slate-100">
                      <div>
                        <div className="text-slate-400 text-[10px] uppercase font-semibold">Payment Date</div>
                        <div className="text-slate-800">
                          {new Date(selectedReceipt.paymentDate).toLocaleDateString("en-IN", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400 text-[10px] uppercase font-semibold">Payment Mode</div>
                        <div className="font-semibold text-slate-900">
                          {selectedReceipt.paymentMethod}
                        </div>
                      </div>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                      <div className="text-slate-400 text-[10px] uppercase font-semibold">Transaction Reference</div>
                      <div className="font-mono text-slate-800 break-all">
                        {selectedReceipt.transactionReference}
                      </div>
                    </div>

                    {/* Prominent Amount Box */}
                    <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-200 text-center">
                      <div className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider">
                        Amount Successfully Paid
                      </div>
                      <div className="text-2xl font-black text-emerald-700 mt-1">
                        ₹{selectedReceipt.amountPaid.toLocaleString("en-IN")}
                      </div>
                    </div>

                    <div className="flex justify-between items-center text-[11px] text-slate-500 pt-1">
                      <span>Recorded By: <strong className="text-slate-700">{selectedReceipt.collectedByName}</strong></span>
                      <span className="text-emerald-700 font-semibold flex items-center">
                        <Icon name="check-circle" className="h-3.5 w-3.5 mr-1" />
                        Recorded in CampusOS
                      </span>
                    </div>
                  </div>

                  {/* Voucher Actions */}
                  <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2.5">
                    <Link
                      href={`/portal/student/receipts/${selectedReceipt.id}`}
                      className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#0B1528] text-white hover:bg-slate-800 transition-colors inline-flex items-center space-x-1.5"
                    >
                      <span>Open A4 Printable Receipt</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors inline-flex items-center space-x-1.5"
                    >
                      <Icon name="arrow-down-tray" className="h-4 w-4" />
                      <span>Print Voucher</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedReceipt(null)}
                      className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#1657D9] text-white hover:bg-[#1246b0] transition-colors"
                    >
                      Done
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: Compliance Documents */}
        {activeTab === "documents" && (
          <div className="bg-card-comfort rounded-xl border border-comfort p-6 shadow-2xs animate-fade-in">
            <div className="mb-4">
              <h2 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                <Icon name="document-duplicate" className="h-5 w-5 text-[#1657D9]" />
                <span>Student Compliance Documents</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Upload and inspect your official admission credentials. Supported categories are listed below.
                Replacing an existing document preserves version history and prior verification notes.
              </p>
            </div>

            {/* Reused Production Document Management Component in Student Self-Service Mode */}
            <StudentDocumentsTab
              studentId={student.id}
              studentName={student.fullName}
              userRole="STUDENT_VIEWER"
              canWrite={true}
            />
          </div>
        )}

        {/* TAB 8: INSTITUTIONAL NOTICES & OFFICIAL CIRCULARS */}
        {activeTab === "notices" && (
          <div className="space-y-6 animate-fade-in">
            {/* Notices Header Banner */}
            <div className="bg-card-comfort rounded-xl border border-comfort p-6 shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center space-x-2">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#1657D9] flex items-center justify-center font-bold">
                      <Icon name="bell" className="h-4.5 w-4.5" />
                    </div>
                    <h2 className="text-base font-bold text-slate-900">
                      Official Institutional Notices & Circulars
                    </h2>
                  </div>
                  <p className="text-xs text-slate-500">
                    Official broadcasts, exam schedules, and administrative circulars issued by the Registrar and Academic Administration.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={fetchNotices}
                  disabled={isLoadingNotices}
                  className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 shadow-2xs transition-all disabled:opacity-50 cursor-pointer self-start sm:self-auto"
                >
                  <Icon name="arrow-path" className={`h-3.5 w-3.5 ${isLoadingNotices ? "animate-spin text-[#1657D9]" : "text-slate-500"}`} />
                  <span>Refresh Feed</span>
                </button>
              </div>

              {/* Four KPI Counter Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-5 border-t border-slate-100">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Total Circulars</span>
                  <p className="text-lg font-black text-slate-900 mt-0.5">{notices ? notices.length : 0}</p>
                  <span className="text-[10px] text-slate-500 font-medium">Eligible broadcasts</span>
                </div>
                <div className="p-3 bg-blue-50/50 rounded-xl border border-blue-200">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 block">Unread</span>
                  <p className="text-lg font-black text-[#1657D9] mt-0.5">{unreadNoticesCount}</p>
                  <span className="text-[10px] text-blue-600 font-medium">Awaiting view</span>
                </div>
                <div className={`p-3 rounded-xl border ${pendingAckCount > 0 ? "bg-amber-50 border-amber-300" : "bg-slate-50 border-slate-200"}`}>
                  <span className={`text-[10px] font-bold uppercase tracking-wider block ${pendingAckCount > 0 ? "text-amber-800" : "text-slate-400"}`}>
                    Action Required
                  </span>
                  <p className={`text-lg font-black mt-0.5 ${pendingAckCount > 0 ? "text-amber-900" : "text-slate-700"}`}>{pendingAckCount}</p>
                  <span className={`text-[10px] font-medium ${pendingAckCount > 0 ? "text-amber-700 font-bold" : "text-slate-500"}`}>
                    Mandatory acknowledgements
                  </span>
                </div>
                <div className="p-3 bg-emerald-50/50 rounded-xl border border-emerald-200">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">Acknowledged</span>
                  <p className="text-lg font-black text-emerald-700 mt-0.5">
                    {notices ? notices.filter((n) => n.requiresAcknowledgement && n.isAcknowledged).length : 0}
                  </p>
                  <span className="text-[10px] text-emerald-600 font-medium">Formally confirmed</span>
                </div>
              </div>
            </div>

            {/* Filter and Search Controls */}
            <div className="bg-card-comfort rounded-xl border border-comfort p-4 shadow-2xs space-y-3">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                {/* Search Bar */}
                <div className="relative flex-1">
                  <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={noticeSearchQuery}
                    onChange={(e) => setNoticeSearchQuery(e.target.value)}
                    placeholder="Search circulars by subject, reference number, or keywords..."
                    className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-[#1657D9] focus:bg-white transition-all"
                  />
                  {noticeSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setNoticeSearchQuery("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs p-1"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {/* Filter Dropdowns */}
                <div className="flex items-center space-x-2 flex-wrap gap-y-2">
                  <select
                    value={noticeCategoryFilter}
                    onChange={(e) => setNoticeCategoryFilter(e.target.value)}
                    className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:ring-1 focus:ring-[#1657D9] cursor-pointer"
                    aria-label="Filter notices by category"
                  >
                    <option value="ALL">All Categories</option>
                    <option value="ACADEMIC">Academic</option>
                    <option value="ADMINISTRATIVE">Administrative</option>
                    <option value="EXAMINATION">Examination</option>
                    <option value="FACILITY">Facility</option>
                    <option value="EVENT">Event</option>
                  </select>

                  <select
                    value={noticePriorityFilter}
                    onChange={(e) => setNoticePriorityFilter(e.target.value)}
                    className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:ring-1 focus:ring-[#1657D9] cursor-pointer"
                    aria-label="Filter notices by priority"
                  >
                    <option value="ALL">All Priorities</option>
                    <option value="URGENT">Urgent</option>
                    <option value="HIGH">High</option>
                    <option value="NORMAL">Normal</option>
                  </select>

                  {/* Status Pills */}
                  <div className="flex items-center space-x-1 bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs">
                    {(
                      [
                        { id: "ALL", label: "All" },
                        { id: "UNREAD", label: "Unread" },
                        { id: "ACTION_REQUIRED", label: "Action Required" },
                      ] as const
                    ).map((status) => (
                      <button
                        key={status.id}
                        type="button"
                        onClick={() => setNoticeStatusFilter(status.id)}
                        className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-all cursor-pointer ${noticeStatusFilter === status.id
                          ? "bg-white text-[#1657D9] shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                          }`}
                      >
                        {status.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Circulars List */}
            {isLoadingNotices ? (
              <div className="p-12 text-center bg-card-comfort rounded-xl border border-comfort shadow-2xs space-y-3">
                <div className="h-6 w-6 border-2 border-[#1657D9] border-t-transparent rounded-full animate-spin mx-auto"></div>
                <p className="text-xs font-medium text-slate-500">Retrieving official institutional circulars...</p>
              </div>
            ) : noticesError ? (
              <div className="p-8 text-center bg-red-50 rounded-xl border border-red-200 text-red-800 space-y-3 shadow-2xs">
                <p className="text-xs font-bold">{noticesError}</p>
                <button
                  type="button"
                  onClick={fetchNotices}
                  className="px-4 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-700 transition-colors cursor-pointer"
                >
                  Retry Loading
                </button>
              </div>
            ) : filteredNotices.length === 0 ? (
              <div className="p-12 text-center bg-card-comfort rounded-xl border border-comfort shadow-2xs space-y-2">
                <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                  <Icon name="bell" className="h-6 w-6" />
                </div>
                <h3 className="text-sm font-bold text-slate-800">No Circulars Found</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  {noticeSearchQuery || noticeCategoryFilter !== "ALL" || noticePriorityFilter !== "ALL" || noticeStatusFilter !== "ALL"
                    ? "No circulars matched the specified filter criteria."
                    : "No institutional circulars are currently issued for your cohort."}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredNotices.map((n) => {
                  const isAckRequired = n.requiresAcknowledgement;
                  const isAcked = n.isAcknowledged;
                  const isUnread = !n.isRead;

                  return (
                    <div
                      key={n.id}
                      className={`p-5 rounded-xl border transition-all bg-card-comfort shadow-2xs hover:shadow-xs ${isAckRequired && !isAcked
                        ? "border-amber-300 ring-1 ring-amber-200/50"
                        : isUnread
                          ? "border-blue-300 ring-1 ring-blue-100"
                          : "border-comfort hover:border-slate-300"
                        }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                        <div className="space-y-2 flex-1 min-w-0">
                          {/* Reference Number & Badges */}
                          <div className="flex items-center space-x-2 flex-wrap gap-y-1.5">
                            <span className="font-mono text-[11px] font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                              {n.noticeNumber || "OFFICIAL CIRCULAR"}
                            </span>

                            <span
                              className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${n.priority === "URGENT"
                                ? "bg-red-100 text-[#D92534] border border-red-200"
                                : n.priority === "HIGH"
                                  ? "bg-amber-100 text-amber-800 border border-amber-200"
                                  : "bg-slate-100 text-slate-600 border border-slate-200"
                                }`}
                            >
                              {n.priority}
                            </span>

                            <span className="text-[10px] font-semibold bg-slate-100 text-slate-700 px-2 py-0.5 rounded border border-slate-200">
                              {n.category}
                            </span>

                            <span className="text-[11px] text-slate-400">
                              Published: {n.publishedAt ? new Date(n.publishedAt).toLocaleDateString() : "Active"}
                            </span>
                          </div>

                          {/* Title */}
                          <h3 className="text-sm sm:text-base font-bold text-slate-900 font-serif leading-snug">
                            {n.title}
                          </h3>

                          {/* Excerpt */}
                          <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                            {n.content}
                          </p>

                          {/* Metadata Badges Footer */}
                          <div className="flex items-center space-x-3 pt-2 text-[11px] text-slate-500 flex-wrap gap-y-1.5 border-t border-slate-100">
                            <span>
                              Authority: <strong>{n.authorNameSnapshot}</strong>
                              {n.authorTitleSnapshot ? ` (${n.authorTitleSnapshot})` : ""}
                            </span>

                            <span>•</span>

                            <span className="font-medium text-slate-600">
                              Scope: {n.departmentName ? `Dept: ${n.departmentName}` : n.programmeName ? `Prog: ${n.programmeName}` : n.targetAudience.replace("_", " ")}
                            </span>

                            {/* Status Indicators */}
                            <div className="flex items-center space-x-2 ml-auto">
                              {isUnread && (
                                <span className="inline-flex items-center space-x-1 text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
                                  <span className="h-1.5 w-1.5 rounded-full bg-[#1657D9]"></span>
                                  <span>Unread</span>
                                </span>
                              )}

                              {isAckRequired && !isAcked && (
                                <span className="inline-flex items-center space-x-1 text-[10px] font-bold text-amber-900 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-full">
                                  <Icon name="exclamation-triangle" className="h-3 w-3 text-amber-700" />
                                  <span>Ack Required</span>
                                </span>
                              )}

                              {isAckRequired && isAcked && (
                                <span className="inline-flex items-center space-x-1 text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                                  <Icon name="check" className="h-3 w-3 text-emerald-600" />
                                  <span>Acknowledged</span>
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Action CTA */}
                        <div className="sm:self-center shrink-0">
                          <button
                            type="button"
                            onClick={() => setSelectedNoticeForDetail(n)}
                            className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center space-x-1.5 transition-all shadow-2xs cursor-pointer ${isAckRequired && !isAcked
                              ? "bg-amber-600 hover:bg-amber-700 text-white shadow-xs"
                              : "bg-[#1657D9] hover:bg-[#1348B2] text-white"
                              }`}
                          >
                            <span>{isAckRequired && !isAcked ? "Review & Acknowledge" : "Read Circular"}</span>
                            <Icon name="arrow-right" className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB: LEARNING RESOURCES */}
        {activeTab === "resources" && (
          <div className="animate-fade-in">
            <StudentLearningResourcesView />
          </div>
        )}

        {/* TAB 9: ACADEMIC CALENDAR & INSTITUTIONAL EVENTS */}
        {activeTab === "calendar" && (
          <div className="animate-fade-in">
            <PortalCalendarView
              userRole="STUDENT_VIEWER"
              contextTitle="Student Academic Calendar & Events"
              contextSubtitle="Institutional master schedule of terms, examination windows, holidays, and workshops."
              departmentName={profile.activePlacement?.programmeName}
            />
          </div>
        )}

        {/* TAB 10: LEAVE SELF-SERVICE */}
        {activeTab === "leave" && (
          <div className="animate-fade-in">
            <LeaveManagementPanel />
          </div>
        )}

        {/* TAB 11: HELP & SUPPORT TICKETING */}
        {activeTab === "support" && (
          <div className="animate-fade-in">
            <SupportTicketingPanel />
          </div>
        )}
      </div>

      {/* Shared Recipient Notice Detail & Acknowledgement Modal */}
      <RecipientNoticeDetailModal
        key={activeDetailNotice?.id || "modal"}
        isOpen={Boolean(activeDetailNotice)}
        notice={activeDetailNotice}
        onClose={handleCloseDetailModal}
        currentUserRole="STUDENT_VIEWER"
        onNoticeUpdated={handleNoticeUpdated}
      />
    </div>
  );
};
