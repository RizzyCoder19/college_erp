"use client";

import React, { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { Icon } from "@/components/common/Icon";
import { TactileButton } from "@/components/ui/tactile";
import { GlassSurface } from "@/components/ui/glass";
import { useAcademicYear } from "@/components/layout/AcademicYearContext";
import {
  FacultySelfProfileDTO,
  FacultyTeachingAssignmentDTO,
  FacultyTimetableEntryDTO,
  FacultyClassRosterDTO,
  FacultyAttendanceSessionDTO,
  FacultyAttendanceSessionDetailsDTO,
  getFacultySelfTeachingAssignments,
  getFacultySelfTimetable,
  getFacultyClassRoster,
  getFacultyAttendanceSessions,
  recordFacultyAttendanceSessionAction,
  getFacultyAttendanceSessionDetailsAction,
} from "@/lib/actions/portalFaculty";

import { NoticeDTO } from "@/lib/dal/noticesRepository";
import { getRecipientNoticesAction } from "@/lib/actions/notices";
import { RecipientNoticeDetailModal } from "@/components/modules/portal/RecipientNoticeDetailModal";
import { FacultyWeeklyTimetableMatrix } from "@/components/modules/portal/FacultyWeeklyTimetableMatrix";
import { PortalCalendarView } from "@/components/modules/portal/PortalCalendarView";
import { FacultyGradingWorkspace } from "@/components/modules/portal/FacultyGradingWorkspace";
import { FacultyAcademicResourcesView } from "@/components/modules/portal/FacultyAcademicResourcesView";
import { LeaveManagementPanel } from "@/components/modules/attendance/LeaveManagementPanel";
import { SupportTicketingPanel } from "@/components/modules/help/SupportTicketingPanel";

interface FacultyPortalViewProps {
  initialProfile: FacultySelfProfileDTO;
}

type TabType =
  | "overview"
  | "classes"
  | "timetable"
  | "roster"
  | "attendance"
  | "grading"
  | "resources"
  | "curriculum"
  | "notices"
  | "calendar"
  | "leave"
  | "support";

export const FacultyPortalView: React.FC<FacultyPortalViewProps> = ({ initialProfile }) => {
  const searchParams = useSearchParams();
  const { selectedYearCode } = useAcademicYear();
  const ayCode = selectedYearCode || undefined;
  const initialTab = (searchParams.get("tab") as TabType) || "overview";

  const [activeTab, setActiveTab] = useState<TabType>(initialTab);
  const [profile] = useState<FacultySelfProfileDTO>(initialProfile);

  // Teaching Assignments state
  const [assignments, setAssignments] = useState<FacultyTeachingAssignmentDTO[] | null>(null);
  const [isLoadingAssignments, setIsLoadingAssignments] = useState<boolean>(false);
  const [assignmentsError, setAssignmentsError] = useState<string | null>(null);

  // Timetable state
  const [timetable, setTimetable] = useState<FacultyTimetableEntryDTO[] | null>(null);
  const [isLoadingTimetable, setIsLoadingTimetable] = useState<boolean>(false);
  const [timetableError, setTimetableError] = useState<string | null>(null);

  // Class Roster state
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string | null>(null);
  const [roster, setRoster] = useState<FacultyClassRosterDTO | null>(null);
  const [isLoadingRoster, setIsLoadingRoster] = useState<boolean>(false);
  const [rosterError, setRosterError] = useState<string | null>(null);

  // Attendance Sessions state & Interactive Roll-Call
  const [attendanceSessions, setAttendanceSessions] = useState<FacultyAttendanceSessionDTO[] | null>(null);
  const [isLoadingAttendance, setIsLoadingAttendance] = useState<boolean>(false);
  const [attendanceError, setAttendanceError] = useState<string | null>(null);
  const [attendanceFilter, setAttendanceFilter] = useState<"ALL" | "FINALIZED" | "DRAFT">("ALL");

  // Interactive Roll-Call Marking Modal State
  const [isRecordModalOpen, setIsRecordModalOpen] = useState<boolean>(false);
  const [recordAssignmentId, setRecordAssignmentId] = useState<string>("");
  const [recordTimetableEntryId, setRecordTimetableEntryId] = useState<string | null>(null);
  const [recordDate, setRecordDate] = useState<string>("");
  const [recordStartTime, setRecordStartTime] = useState<string>("09:00");
  const [recordEndTime, setRecordEndTime] = useState<string>("10:00");
  const [recordSessionType, setRecordSessionType] = useState<string>("THEORY");
  const [recordTopic, setRecordTopic] = useState<string>("");
  const [recordStudents, setRecordStudents] = useState<Array<{
    studentId: string;
    rollNumber: string;
    prn: string;
    fullName: string;
    status: "PRESENT" | "ABSENT" | "LATE" | "EXCUSED";
    remarks: string;
  }>>([]);
  const [isLoadingRecordRoster, setIsLoadingRecordRoster] = useState<boolean>(false);
  const [isSubmittingAttendance, setIsSubmittingAttendance] = useState<boolean>(false);
  const [recordModalError, setRecordModalError] = useState<string | null>(null);
  const [recordModalSuccess, setRecordModalSuccess] = useState<string | null>(null);

  // Tab 3: Timetable View Filter
  // (Day and view mode state managed internally in FacultyWeeklyTimetableMatrix)

  // View Attendance Session Details Modal State
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState<boolean>(false);
  const [selectedSessionDetails, setSelectedSessionDetails] = useState<FacultyAttendanceSessionDetailsDTO | null>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState<boolean>(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);

  // Institutional Notices & Broadcasts State
  const [notices, setNotices] = useState<NoticeDTO[] | null>(null);
  const [isLoadingNotices, setIsLoadingNotices] = useState<boolean>(false);
  const [noticesError, setNoticesError] = useState<string | null>(null);
  const [selectedNoticeForDetail, setSelectedNoticeForDetail] = useState<NoticeDTO | null>(null);
  const [noticeSearchQuery, setNoticeSearchQuery] = useState("");
  const [noticeCategoryFilter, setNoticeCategoryFilter] = useState("ALL");
  const [noticePriorityFilter, setNoticePriorityFilter] = useState("ALL");
  const [noticeStatusFilter, setNoticeStatusFilter] = useState<"ALL" | "UNREAD" | "ACTION_REQUIRED">("ALL");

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

  const validFacultyTabs = React.useMemo(
    () =>
      new Set<TabType>([
        "overview",
        "classes",
        "timetable",
        "roster",
        "attendance",
        "grading",
        "resources",
        "curriculum",
        "notices",
        "calendar",
        "leave",
        "support",
      ]),
    []
  );

  // Lazy load data for a target tab when not already fetched
  const ensureTabData = (tab: TabType) => {
    if (tab === "classes" && !assignments && !isLoadingAssignments) {
      loadTeachingAssignments();
    }
    if (tab === "timetable" && !timetable && !isLoadingTimetable) {
      loadTimetable();
    }
    if (tab === "roster" && !assignments && !isLoadingAssignments) {
      loadTeachingAssignments();
    }
    if (tab === "attendance" && !attendanceSessions && !isLoadingAttendance) {
      loadAttendanceSessions();
    }
    if (tab === "curriculum" && !assignments && !isLoadingAssignments) {
      loadTeachingAssignments();
    }
    if (tab === "notices" && !notices && !isLoadingNotices) {
      fetchNotices();
    }
  };

  // Synchronize activeTab when URL query param changes (Sidebar <Link> clicks, Back/Forward, direct nav)
  useEffect(() => {
    const rawTab = searchParams.get("tab") as TabType | null;
    const nextTab: TabType = rawTab && validFacultyTabs.has(rawTab) ? rawTab : "overview";
    setActiveTab((prev) => (prev === nextTab ? prev : nextTab));
    ensureTabData(nextTab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, validFacultyTabs]);

  // Synchronize tab changes with URL query string using pushState so Back/Forward and Sidebar stay in sync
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

  // Helper functions for data fetching
  const loadTeachingAssignments = async (yearCodeOverride?: string) => {
    setIsLoadingAssignments(true);
    setAssignmentsError(null);
    try {
      const res = await getFacultySelfTeachingAssignments(yearCodeOverride ?? ayCode);
      if (res.success && res.data) {
        setAssignments(res.data);
        if (res.data.length > 0 && (!selectedAssignmentId || !res.data.some((a) => a.id === selectedAssignmentId))) {
          setSelectedAssignmentId(res.data[0].id);
          loadClassRoster(res.data[0].id);
        } else if (res.data.length === 0) {
          setSelectedAssignmentId(null);
          setRoster(null);
        }
      } else {
        setAssignmentsError(res.error || "Failed to load teaching assignments.");
      }
    } catch (err: unknown) {
      setAssignmentsError(err instanceof Error ? err.message : "Network error");
    } finally {
      setIsLoadingAssignments(false);
    }
  };

  const loadTimetable = async (yearCodeOverride?: string) => {
    setIsLoadingTimetable(true);
    setTimetableError(null);
    try {
      const res = await getFacultySelfTimetable(yearCodeOverride ?? ayCode);
      if (res.success && res.data) {
        setTimetable(res.data);
      } else {
        setTimetableError(res.error || "Failed to load faculty timetable.");
      }
    } catch (err: unknown) {
      setTimetableError(err instanceof Error ? err.message : "Network error");
    } finally {
      setIsLoadingTimetable(false);
    }
  };

  const loadClassRoster = async (assignmentId: string) => {
    setIsLoadingRoster(true);
    setRosterError(null);
    try {
      const res = await getFacultyClassRoster(assignmentId);
      if (res.success && res.data) {
        setRoster(res.data);
      } else {
        setRosterError(res.error || "Failed to load class roster.");
      }
    } catch (err: unknown) {
      setRosterError(err instanceof Error ? err.message : "Network error");
    } finally {
      setIsLoadingRoster(false);
    }
  };

  const loadAttendanceSessions = async (yearCodeOverride?: string) => {
    setIsLoadingAttendance(true);
    setAttendanceError(null);
    try {
      const res = await getFacultyAttendanceSessions(yearCodeOverride ?? ayCode);
      if (res.success && res.data) {
        setAttendanceSessions(res.data);
      } else {
        setAttendanceError(res.error || "Failed to load attendance session history.");
      }
    } catch (err: unknown) {
      setAttendanceError(err instanceof Error ? err.message : "Network error");
    } finally {
      setIsLoadingAttendance(false);
    }
  };

  const openRecordAttendanceModal = async (
    targetAssignmentId?: string,
    prefillSlot?: {
      timetableEntryId?: string;
      date?: string;
      startTime?: string;
      endTime?: string;
      sessionType?: string;
    }
  ) => {
    const aid = targetAssignmentId || selectedAssignmentId || (assignments && assignments[0]?.id) || "";
    setRecordAssignmentId(aid);
    setRecordTimetableEntryId(prefillSlot?.timetableEntryId || null);
    setRecordDate(prefillSlot?.date || new Date().toISOString().split("T")[0]);
    setRecordStartTime(prefillSlot?.startTime || "09:00");
    setRecordEndTime(prefillSlot?.endTime || "10:00");
    setRecordSessionType(prefillSlot?.sessionType || "THEORY");
    setRecordTopic("");
    setRecordModalError(null);
    setRecordModalSuccess(null);
    setRecordStudents([]);
    if (aid) {
      setIsLoadingRecordRoster(true);
    }
    setIsRecordModalOpen(true);

    if (aid) {
      try {
        const res = await getFacultyClassRoster(aid);
        if (res.success && res.data) {
          setRecordStudents(
            res.data.students.map((s) => ({
              studentId: s.id,
              rollNumber: s.rollNumber,
              prn: s.prn,
              fullName: s.fullName,
              status: "PRESENT",
              remarks: "",
            }))
          );
        } else {
          setRecordModalError(res.error || "Failed to load class roster for attendance.");
        }
      } catch (err) {
        setRecordModalError(err instanceof Error ? err.message : "Network error");
      } finally {
        setIsLoadingRecordRoster(false);
      }
    }
  };

  const handleRecordAssignmentChange = async (aid: string) => {
    setRecordAssignmentId(aid);
    setRecordModalError(null);
    setIsLoadingRecordRoster(true);
    try {
      const res = await getFacultyClassRoster(aid);
      if (res.success && res.data) {
        setRecordStudents(
          res.data.students.map((s) => ({
            studentId: s.id,
            rollNumber: s.rollNumber,
            prn: s.prn,
            fullName: s.fullName,
            status: "PRESENT",
            remarks: "",
          }))
        );
      } else {
        setRecordModalError(res.error || "Failed to load class roster.");
      }
    } catch (err) {
      setRecordModalError(err instanceof Error ? err.message : "Network error");
    } finally {
      setIsLoadingRecordRoster(false);
    }
  };

  const handleStudentStatusChange = (studentId: string, status: "PRESENT" | "ABSENT" | "LATE" | "EXCUSED") => {
    setRecordStudents((prev) =>
      prev.map((s) => (s.studentId === studentId ? { ...s, status } : s))
    );
  };

  const handleStudentRemarksChange = (studentId: string, remarks: string) => {
    setRecordStudents((prev) =>
      prev.map((s) => (s.studentId === studentId ? { ...s, remarks } : s))
    );
  };

  const handleMarkAll = (status: "PRESENT" | "ABSENT") => {
    setRecordStudents((prev) => prev.map((s) => ({ ...s, status })));
  };

  const handleSubmitAttendance = async (status: "DRAFT" | "FINALIZED") => {
    if (!recordAssignmentId) {
      setRecordModalError("Please select a teaching assignment.");
      return;
    }
    if (!recordDate) {
      setRecordModalError("Session date is required.");
      return;
    }
    if (recordStudents.length === 0) {
      setRecordModalError("No students enrolled in this cohort.");
      return;
    }

    if (status === "FINALIZED") {
      const confirmed = typeof window !== "undefined"
        ? window.confirm(
          "FINALIZATION LOCK: Submitting as FINALIZED permanently locks this roll-call attendance sheet. Any subsequent corrections will require administrative authorization. Do you wish to proceed?"
        )
        : true;
      if (!confirmed) return;
    }

    setIsSubmittingAttendance(true);
    setRecordModalError(null);
    setRecordModalSuccess(null);

    try {
      const res = await recordFacultyAttendanceSessionAction({
        teachingAssignmentId: recordAssignmentId,
        timetableEntryId: recordTimetableEntryId || null,
        sessionDate: recordDate,
        startTime: recordStartTime,
        endTime: recordEndTime,
        sessionType: recordSessionType,
        status,
        topicCovered: recordTopic,
        records: recordStudents.map((s) => ({
          studentId: s.studentId,
          status: s.status,
          remarks: s.remarks || undefined,
        })),
      });

      if (res.success && res.data) {
        setRecordModalSuccess(
          status === "FINALIZED"
            ? `Attendance successfully finalized and locked (${res.data.presentCount} / ${res.data.totalCount} present).`
            : `Attendance draft successfully saved.`
        );
        loadAttendanceSessions();
        setTimeout(() => {
          setIsRecordModalOpen(false);
          setRecordModalSuccess(null);
        }, 1500);
      } else {
        setRecordModalError(res.error || "Failed to record attendance.");
      }
    } catch (err) {
      setRecordModalError(err instanceof Error ? err.message : "Network error");
    } finally {
      setIsSubmittingAttendance(false);
    }
  };

  const handleViewSessionDetails = async (sessionId: string) => {
    setIsDetailsModalOpen(true);
    setIsLoadingDetails(true);
    setDetailsError(null);
    setSelectedSessionDetails(null);
    try {
      const res = await getFacultyAttendanceSessionDetailsAction(sessionId);
      if (res.success && res.data) {
        setSelectedSessionDetails(res.data);
      } else {
        setDetailsError(res.error || "Failed to load session details.");
      }
    } catch (err) {
      setDetailsError(err instanceof Error ? err.message : "Network error");
    } finally {
      setIsLoadingDetails(false);
    }
  };

  // Preload and refetch year-dependent faculty datasets whenever the selected academic year changes
  useEffect(() => {
    loadTeachingAssignments(ayCode);
    loadTimetable(ayCode);
    loadAttendanceSessions(ayCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ayCode]);

  // Subscribe to year-independent institutional notices on mount
  useEffect(() => {
    let active = true;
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  const { staff, workloadSummary } = profile;

  // Filter attendance sessions by status
  const filteredAttendance = attendanceSessions?.filter((s) => {
    if (attendanceFilter === "ALL") return true;
    return s.status === attendanceFilter;
  });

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

  const facultyInitial = staff.fullName.replace(/^Prof\.\s*/i, "").replace(/^Dr\.\s*/i, "").trim().charAt(0).toUpperCase() || "F";
  const firstName = staff.fullName.replace(/^Prof\.\s*/i, "").replace(/^Dr\.\s*/i, "").trim().split(" ")[0] || staff.fullName;

  return (
    <div className="space-y-5">
      {/* =========================================================================
          FACULTY WORKSPACE HEADER (Bright Institutional Identity + Navy/Crimson Bar)
          ========================================================================= */}
      <div className="relative overflow-hidden rounded-2xl bg-white border border-slate-200 shadow-xs">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#0B1528] via-[#1657D9] to-[#D92534]" />
        <div className="p-5 sm:p-7 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex items-start sm:items-center gap-4">
              {/* Faculty Avatar Initial Box */}
              <div className="relative shrink-0">
                <div className="h-16 w-16 sm:h-18 sm:w-18 rounded-2xl bg-[#0B1528] text-white flex items-center justify-center font-bold text-2xl shadow-sm border border-slate-200">
                  {facultyInitial}
                </div>
                <div
                  className="absolute -bottom-1 -right-1 h-5 w-5 rounded-full bg-emerald-500 border-2 border-white flex items-center justify-center shadow-2xs"
                  title={`Status: ${staff.status}`}
                >
                  <Icon name="check" className="h-3 w-3 text-white" />
                </div>
              </div>

              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-semibold bg-blue-50 text-[#1657D9] border border-blue-200">
                    Faculty Portal
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    {staff.status}
                  </span>
                  {selectedYearCode && (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-semibold bg-slate-100 text-slate-700 font-mono">
                      AY {selectedYearCode}
                    </span>
                  )}
                </div>

                <h1 className="text-xl sm:text-2xl font-bold font-serif tracking-tight text-[#0B1528]">
                  Welcome back, {firstName}
                </h1>

                <p className="text-[14px] text-slate-700 font-medium">
                  {staff.designation} • {staff.department ? `${staff.department.name} (${staff.department.code})` : "Academic Department"}
                </p>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-slate-600 rpihm-tabular">
                  <span>
                    ID: <strong className="font-mono text-[#0B1528]">{staff.employeeId}</strong>
                  </span>
                  <span className="text-slate-300" aria-hidden="true">|</span>
                  <span>{staff.officeLocation || "Office location not recorded"}</span>
                  <span className="text-slate-300" aria-hidden="true">|</span>
                  <span className="text-slate-700 font-medium">{staff.email}</span>
                </div>
              </div>
            </div>

            {/* Compact Glass Workload Summary */}
            <GlassSurface className="rounded-2xl border border-slate-200/80 shrink-0">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rpihm-tabular">
                <div className="min-w-[84px]">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                    Courses
                  </span>
                  <p className="text-[17px] font-bold text-[#0B1528] mt-0.5">
                    {workloadSummary.activeAssignmentsCount}
                  </p>
                  <span className="text-[12px] text-slate-500">Assigned</span>
                </div>

                <div className="min-w-[92px]">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                    Prescribed
                  </span>
                  <p className="text-[17px] font-bold text-[#1657D9] mt-0.5">
                    {workloadSummary.prescribedWeeklyHours}h
                  </p>
                  <span className="text-[12px] text-slate-500">Per week</span>
                </div>

                <div className="min-w-[92px]">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                    Scheduled
                  </span>
                  <p className="text-[17px] font-bold text-emerald-700 mt-0.5">
                    {workloadSummary.scheduledTimetableHours.toFixed(1)}h
                  </p>
                  <span className="text-[12px] text-slate-500">Timetable</span>
                </div>

                <div className="min-w-[88px]">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                    Sessions
                  </span>
                  <p className="text-[17px] font-bold text-[#0B1528] mt-0.5">
                    {workloadSummary.totalRecordedSessionsCount}
                  </p>
                  <span className="text-[12px] text-slate-500">Roll-calls</span>
                </div>
              </div>
            </GlassSurface>
          </div>

          {/* Concise Faculty-First Navigation Bar */}
          <nav
            className="flex items-center gap-1.5 overflow-x-auto pt-4 border-t border-slate-100"
            aria-label="Faculty Portal Navigation"
          >
            {[
              { id: "overview", label: "Home", icon: "dashboard" },
              { id: "classes", label: "My Classes", icon: "book-open" },
              { id: "timetable", label: "Timetable", icon: "calendar" },
              { id: "roster", label: "Rosters", icon: "user-group" },
              { id: "attendance", label: "Attendance", icon: "clipboard-check" },
              { id: "grading", label: "Examinations", icon: "document-text" },
              { id: "resources", label: "Academic Resources", icon: "book-open" },
              { id: "curriculum", label: "Curriculum", icon: "academic-cap" },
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
                  id={`faculty-tab-${tab.id}`}
                  onClick={() => handleTabChange(tab.id as TabType)}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-[13px] font-semibold transition-all whitespace-nowrap cursor-pointer shrink-0 ${isActive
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
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* =========================================================================
          TAB 1: TEACHING WORKSPACE & OVERVIEW
          ========================================================================= */}
      {activeTab === "overview" && (
        <div className="space-y-6 animate-fade-in">
          {/* Mandatory Circular Acknowledgement Banner */}
          {pendingAckCount > 0 && (
            <div className="p-4 bg-amber-50 border-2 border-amber-300 rounded-xl flex items-center justify-between gap-4 text-amber-950 shadow-xs">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-lg bg-amber-100 flex items-center justify-center shrink-0 text-amber-800">
                  <Icon name="exclamation-triangle" className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-xs sm:text-sm text-amber-950">
                    Mandatory Institutional Circular Acknowledgement Required
                  </h4>
                  <p className="text-[11px] text-amber-900 mt-0.5">
                    You have <strong>{pendingAckCount}</strong> official circular(s) awaiting your formal faculty acknowledgement.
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
          {/* Workload Metric Cards (4 Grid) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-card-comfort rounded-xl border border-comfort p-5 shadow-2xs hover:border-blue-300 transition-all">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Assigned Courses</span>
                <div className="h-8 w-8 rounded-lg bg-blue-50 text-[#1657D9] flex items-center justify-center border border-blue-100">
                  <Icon name="book-open" className="h-4 w-4" />
                </div>
              </div>
              <div className="flex items-baseline space-x-2">
                <span className="text-2xl font-bold text-slate-900 tracking-tight">
                  {workloadSummary.activeAssignmentsCount}
                </span>
                <span className="text-xs text-slate-500 font-medium">Active Section</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Official teaching assignments</p>
            </div>

            <div className="bg-card-comfort rounded-xl border border-comfort p-5 shadow-2xs hover:border-indigo-300 transition-all">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Prescribed Hours</span>
                <div className="h-8 w-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center border border-indigo-100">
                  <Icon name="clock" className="h-4 w-4" />
                </div>
              </div>
              <div className="flex items-baseline space-x-2">
                <span className="text-2xl font-bold text-slate-900 tracking-tight">
                  {workloadSummary.prescribedWeeklyHours}
                </span>
                <span className="text-xs text-slate-500 font-medium">Hours / Week</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Curricular contact target</p>
            </div>

            <div className="bg-card-comfort rounded-xl border border-comfort p-5 shadow-2xs hover:border-emerald-300 transition-all">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Timetable Load</span>
                <div className="h-8 w-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100">
                  <Icon name="calendar" className="h-4 w-4" />
                </div>
              </div>
              <div className="flex items-baseline space-x-2">
                <span className="text-2xl font-bold text-slate-900 tracking-tight">
                  {workloadSummary.scheduledTimetableHours.toFixed(1)}
                </span>
                <span className="text-xs text-slate-500 font-medium">Hours / Week</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Scheduled lecture load</p>
            </div>

            <div className="bg-card-comfort rounded-xl border border-comfort p-5 shadow-2xs hover:border-purple-300 transition-all">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Attendance Register</span>
                <div className="h-8 w-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center border border-purple-100">
                  <Icon name="clipboard-check" className="h-4 w-4" />
                </div>
              </div>
              <div className="flex items-baseline space-x-2">
                <span className="text-2xl font-bold text-slate-900 tracking-tight">
                  {workloadSummary.totalRecordedSessionsCount}
                </span>
                <span className="text-xs text-slate-500 font-medium">Roll-Calls</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Read-Only Session History</p>
            </div>
          </div>

          {/* TWO COLUMN TEACHING WORKSPACE: Primary Teaching Allocation & Schedule (Left 2/3) + Governance Ledger (Right 1/3) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* LEFT 2/3: Teaching Spotlight, Timetable Matrix & Cohort Rosters */}
            <div className="lg:col-span-2 space-y-6">
              {/* PRIMARY COURSE ALLOCATION SPOTLIGHT */}
              <div className="bg-card-comfort rounded-xl border border-comfort p-6 shadow-2xs relative overflow-hidden">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                  <div className="flex items-center space-x-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
                    <h2 className="text-base font-bold text-slate-900">Current Teaching Course Allocation</h2>
                  </div>
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-blue-50 text-[#1657D9] border border-blue-200">
                    Current academic assignments
                  </span>
                </div>

                {/* Course Card */}
                {isLoadingAssignments ? (
                  <p className="p-5 text-sm text-slate-500">Loading teaching assignments…</p>
                ) : assignmentsError ? (
                  <p className="p-5 text-sm text-rose-700">{assignmentsError}</p>
                ) : assignments && assignments.length > 0 ? (
                  assignments.map((assignment) => (
                    <div
                      key={assignment.id}
                      className="p-5 rounded-xl border border-blue-100 bg-gradient-to-br from-blue-50/40 via-white to-slate-50/60 space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 mb-1.5">
                            <span className="font-mono font-bold text-xs px-2.5 py-1 rounded bg-[#1657D9] text-white shadow-2xs">
                              {assignment.subjectCode}
                            </span>
                            <span className="text-xs font-semibold px-2 py-0.5 rounded bg-blue-100 text-blue-900">
                              {assignment.subjectType}
                            </span>
                            <span className="text-xs font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                              {assignment.subjectCredits.toFixed(1)} Credits
                            </span>
                            <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                              {assignment.weeklyHours.toFixed(1)} Prescribed Hrs/Wk
                            </span>
                          </div>
                          <h3 className="text-lg font-bold text-slate-900">
                            {assignment.subjectTitle}
                          </h3>
                          <p className="text-xs text-slate-600 mt-1">
                            {assignment.programmeName} ({assignment.programmeCode}) • {assignment.divisionName}
                          </p>
                        </div>

                        <div className="flex flex-col items-end shrink-0">
                          <span className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                            ● {assignment.enrolledStudentsCount} Enrolled {assignment.enrolledStudentsCount === 1 ? "Student" : "Students"}
                          </span>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center space-x-2 text-xs text-slate-600">
                          <Icon name="clock" className="h-4 w-4 text-[#1657D9]" />
                          <span>Prescribed assignment workload: {assignment.weeklyHours.toFixed(1)} hours per week. Timetable hours are shown separately.</span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <TactileButton
                            variant="primary"
                            size="sm"
                            onClick={() => {
                              setSelectedAssignmentId(assignment.id);
                              loadClassRoster(assignment.id);
                              handleTabChange("roster");
                            }}
                          >
                            <Icon name="user-group" className="h-3.5 w-3.5 mr-1.5" />
                            Open Roster ({assignment.enrolledStudentsCount})
                          </TactileButton>
                          <TactileButton
                            variant="secondary"
                            size="sm"
                            onClick={() => openRecordAttendanceModal(assignment.id)}
                          >
                            Mark Attendance
                          </TactileButton>
                          <TactileButton
                            variant="secondary"
                            size="sm"
                            onClick={() => handleTabChange("curriculum")}
                          >
                            Syllabus
                          </TactileButton>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="p-8 text-center border border-dashed border-slate-200 bg-slate-50/50 rounded-xl">
                    <h3 className="text-sm font-bold text-slate-900">No active teaching assignments</h3>
                    <p className="text-xs text-slate-500 mt-1.5">Assignments will appear here when they are recorded for this faculty profile.</p>
                  </div>
                )}
              </div>

              {/* WEEKLY TEACHING SCHEDULE MATRIX */}
              <div className="bg-card-comfort rounded-xl border border-comfort p-6 shadow-2xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                      <Icon name="calendar" className="h-5 w-5 text-[#1657D9]" />
                      <span>Weekly Teaching Schedule Matrix</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Classroom &amp; laboratory delivery slots assigned to your faculty profile.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTabChange("timetable")}
                    className="text-xs font-semibold text-[#1657D9] hover:text-blue-800 flex items-center space-x-1 cursor-pointer"
                  >
                    <span>View Full Schedule Matrix</span>
                    <Icon name="chevron-right" className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Day selector pill row */}
                <div className="flex items-center space-x-1 bg-slate-100 p-1 rounded-lg border border-slate-200/80 mb-4 overflow-x-auto">
                  {["MON", "TUE", "WED", "THU", "FRI", "SAT"].map((day, idx) => (
                    <div
                      key={day}
                      className={`px-3 py-1.5 rounded text-xs font-bold text-center cursor-default ${idx === 0
                        ? "bg-white text-[#1657D9] shadow-xs"
                        : "text-slate-500"
                        }`}
                    >
                      {day}
                    </div>
                  ))}
                </div>

                {isLoadingTimetable ? (
                  <p className="p-5 text-sm text-slate-500">Loading timetable…</p>
                ) : timetableError ? (
                  <p className="p-5 text-sm text-rose-700">{timetableError}</p>
                ) : timetable && timetable.length > 0 ? (
                  <div className="space-y-3">
                    {timetable.map((slot) => (
                      <div
                        key={slot.id}
                        className="p-4 rounded-xl border border-slate-200 bg-white hover:border-blue-300 transition-all flex items-center justify-between"
                      >
                        <div className="flex items-center space-x-4">
                          <div className="bg-blue-50 text-[#1657D9] rounded-lg px-3 py-1.5 text-center min-w-[90px] border border-blue-200/60 font-mono text-xs font-bold">
                            {slot.startTime} – {slot.endTime}
                          </div>
                          <div>
                            <div className="flex items-center space-x-2">
                              <span className="font-mono font-bold text-xs text-[#1657D9]">{slot.subjectCode}</span>
                              <h4 className="font-bold text-sm text-slate-900">{slot.subjectTitle}</h4>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {slot.programmeCode} Sem {slot.semesterNumber} • {slot.divisionName}{slot.room ? ` • ${slot.room}` : ""}
                            </p>
                          </div>
                        </div>
                        <span className="text-[11px] px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                          Scheduled
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-8 text-center border border-dashed border-slate-200 bg-slate-50/50 rounded-xl">
                    <div className="h-12 w-12 rounded-xl bg-blue-50 text-[#1657D9] flex items-center justify-center mx-auto mb-3 border border-blue-100">
                      <Icon name="calendar" className="h-6 w-6" />
                    </div>
                    <h3 className="text-sm font-bold text-slate-900">
                      No timetable entries recorded
                    </h3>
                    <p className="text-xs text-slate-500 max-w-lg mx-auto mt-1.5 leading-relaxed">
                      There are no published timetable entries for this faculty profile. Prescribed assignment hours do not confirm scheduled class times or rooms.
                    </p>
                    <div className="mt-4 inline-flex items-center space-x-2 px-3 py-1.5 rounded-full bg-white border border-slate-200 text-[11px] text-slate-600 font-medium">
                      <span>No timetable slots recorded</span>
                    </div>
                  </div>
                )}
              </div>

              {/* ACTIVE CLASS COHORTS & ROSTER PREVIEW */}
              <div className="bg-card-comfort rounded-xl border border-comfort p-6 shadow-2xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                      <Icon name="user-group" className="h-5 w-5 text-[#1657D9]" />
                      <span>Active Class Cohorts &amp; Enrolments</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Enrolment totals associated with your recorded teaching assignments.
                    </p>
                  </div>
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Aggregate View
                  </span>
                </div>

                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left text-xs text-slate-700">
                    <thead className="bg-slate-50 border-b border-slate-200 font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="py-3 px-4">Subject</th>
                        <th className="py-3 px-4">Programme / Division</th>
                        <th className="py-3 px-4 text-right">Enrolled Students</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {isLoadingAssignments ? (
                        <tr><td colSpan={3} className="py-6 px-4 text-center text-slate-500">Loading assignment enrolments…</td></tr>
                      ) : assignmentsError ? (
                        <tr><td colSpan={3} className="py-6 px-4 text-center text-rose-700">{assignmentsError}</td></tr>
                      ) : assignments?.map((assignment) => (
                        <tr key={assignment.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-4"><span className="font-mono font-bold">{assignment.subjectCode}</span> · {assignment.subjectTitle}</td>
                          <td className="py-3 px-4 text-slate-600">{assignment.programmeCode} · {assignment.divisionName}</td>
                          <td className="py-3 px-4 text-right">{assignment.enrolledStudentsCount}</td>
                        </tr>
                      ))}
                      {!isLoadingAssignments && !assignmentsError && (!assignments || assignments.length === 0) && (
                        <tr><td colSpan={3} className="py-6 px-4 text-center text-slate-500">No assignment enrolments to summarize.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                  <span>{assignments?.reduce((total, assignment) => total + assignment.enrolledStudentsCount, 0) ?? "—"} enrolments across listed assignments</span>
                  <button
                    type="button"
                    onClick={() => handleTabChange("roster")}
                    className="font-semibold text-[#1657D9] hover:underline cursor-pointer"
                  >
                    Open Authorized Class Rosters &rarr;
                  </button>
                </div>
              </div>
            </div>

            {/* RIGHT 1/3: Workload Distribution, Attendance Ledger & Institutional Credentials */}
            <div className="space-y-6">
              {/* TEACHING WORKLOAD DISTRIBUTION CARD */}
              <div className="bg-card-comfort rounded-xl border border-comfort p-6 shadow-2xs">
                <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center space-x-2">
                  <Icon name="chart-bar" className="h-4 w-4 text-[#1657D9]" />
                  <span>Workload Allocation Breakdown</span>
                </h3>

                <p className="text-xs text-slate-500">Workload categories and a maximum weekly ceiling are not available from the current faculty data source.</p>
                <div className="mt-3 space-y-2 text-xs">
                  <div className="flex justify-between"><span>Prescribed assignment hours</span><strong>{workloadSummary.prescribedWeeklyHours.toFixed(1)} hours/week</strong></div>
                  <div className="flex justify-between"><span>Scheduled timetable hours</span><strong>{workloadSummary.scheduledTimetableHours.toFixed(1)} hours/week</strong></div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span>Assignment count</span>
                  <span className="font-mono font-bold text-slate-900">{workloadSummary.activeAssignmentsCount}</span>
                </div>
              </div>

              {/* ATTENDANCE REGISTER STANDING */}
              <div className="bg-card-comfort rounded-xl border border-comfort p-6 shadow-2xs">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
                    <Icon name="clipboard-check" className="h-4 w-4 text-[#1657D9]" />
                    <span>Attendance Ledger Standing</span>
                  </h3>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                    READ-ONLY
                  </span>
                </div>

                <p className="text-xs text-slate-500 leading-relaxed mb-4">
                  Counts below reflect recorded sessions. This view does not determine attendance eligibility or apply an institutional threshold.
                </p>

                <div className="space-y-2.5 text-xs">
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">Recorded Sessions:</span>
                    <strong className="text-slate-900 font-mono">{workloadSummary.totalRecordedSessionsCount} Sessions Logged</strong>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">Unfinalized Drafts:</span>
                    <strong className="text-slate-900 font-mono">{attendanceSessions?.filter((session) => session.status === "DRAFT").length ?? (isLoadingAttendance ? "Loading" : "Unavailable")}</strong>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-500">Session records:</span>
                    <span className="text-slate-700 font-semibold">{isLoadingAttendance ? "Loading" : attendanceSessions ? "Available to this faculty profile" : "Unavailable"}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleTabChange("attendance")}
                  className="mt-4 w-full py-2 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors text-center cursor-pointer block"
                >
                  View Attendance History Ledger
                </button>
              </div>

              {/* INSTITUTIONAL STAFF DOSSIER */}
              <div className="bg-card-comfort rounded-xl border border-comfort p-6 shadow-2xs">
                <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center space-x-2">
                  <Icon name="document-text" className="h-4 w-4 text-[#1657D9]" />
                  <span>Institutional Staff Dossier</span>
                </h3>

                <div className="space-y-2.5 text-xs">
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">Employee ID:</span>
                    <strong className="text-slate-900 font-mono">{staff.employeeId}</strong>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">Department:</span>
                    <strong className="text-slate-900">
                      {staff.department ? staff.department.code : "Not recorded"}
                    </strong>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">Office Location:</span>
                    <strong className="text-slate-900">{staff.officeLocation || "Not recorded"}</strong>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-500">Institutional Email:</span>
                    <span className="font-mono text-slate-800 text-[11px] truncate max-w-[170px]" title={staff.email}>
                      {staff.email}
                    </span>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center space-x-1.5 text-[11px] text-slate-500">
                  <Icon name="check-circle" className="h-3.5 w-3.5 text-emerald-500" />
                  <span>Identity verified via session token</span>
                </div>
              </div>

              {/* EVENTS & MASTER SCHEDULE PREVIEW */}
              <div className="bg-card-comfort rounded-xl border border-comfort p-6 shadow-2xs">
                <h3 className="text-sm font-bold text-slate-900 mb-2 flex items-center space-x-2">
                  <Icon name="calendar" className="h-4 w-4 text-[#1657D9]" />
                  <span>Events & Master Schedule</span>
                </h3>
                <p className="text-xs text-slate-500 mb-4">
                  Official institutional schedule for semester examinations, holidays, workshops, and department meetings.
                </p>
                <button
                  type="button"
                  onClick={() => handleTabChange("calendar")}
                  className="w-full py-2 rounded-lg text-xs font-semibold bg-[#1657D9] text-white hover:bg-blue-700 transition-colors flex items-center justify-center space-x-1.5 cursor-pointer shadow-2xs"
                >
                  <span>Open Events Calendar</span>
                  <Icon name="arrow-right" className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* ASSESSMENT & GRADING PREVIEW */}
              <div className="bg-card-comfort rounded-xl border border-comfort p-6 shadow-2xs">
                <h3 className="text-sm font-bold text-slate-900 mb-2 flex items-center space-x-2">
                  <Icon name="document-text" className="h-4 w-4 text-[#1657D9]" />
                  <span>Assessment & Grading</span>
                </h3>
                <p className="text-xs text-slate-500 mb-4">
                  Division-isolated grading sheets, continuous internal evaluation, and HOD moderation lifecycle.
                </p>
                <button
                  type="button"
                  onClick={() => handleTabChange("grading")}
                  className="w-full py-2 rounded-lg text-xs font-semibold bg-[#1657D9] text-white hover:bg-blue-700 transition-colors flex items-center justify-center space-x-1.5 cursor-pointer shadow-2xs"
                >
                  <span>Open Grading Workspace</span>
                  <Icon name="arrow-right" className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 2: MY TEACHING & CLASSES
          ========================================================================= */}
      {activeTab === "classes" && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Assigned Classes & Teaching Load</h2>
              <p className="text-xs text-slate-500">
                Official subjects and cohorts assigned to you by Academic Administration.
              </p>
            </div>
            <button
              onClick={() => loadTeachingAssignments()}
              disabled={isLoadingAssignments}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50 cursor-pointer self-start"
            >
              <Icon name="funnel" className={`h-3.5 w-3.5 ${isLoadingAssignments ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
          </div>

          {isLoadingAssignments && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-pulse">
              <div className="h-44 bg-slate-200 rounded-xl" />
              <div className="h-44 bg-slate-200 rounded-xl" />
            </div>
          )}

          {assignmentsError && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center space-x-3">
              <Icon name="shield-alert" className="h-5 w-5 text-[#D92534] shrink-0" />
              <span>{assignmentsError}</span>
            </div>
          )}

          {!isLoadingAssignments && !assignmentsError && assignments && assignments.length === 0 && (
            <div className="bg-white rounded-xl border border-slate-200/80 p-12 text-center shadow-xs">
              <div className="h-12 w-12 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
                <Icon name="book-open" className="h-6 w-6" />
              </div>
              <h3 className="text-sm font-bold text-slate-800">No Teaching Assignments Assigned</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                No active academic teaching assignments are currently mapped to your staff profile.
                Please contact the Academic Dean or Registrar if this requires administrative allocation.
              </p>
            </div>
          )}

          {!isLoadingAssignments && assignments && assignments.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {assignments.map((assignment) => (
                <div
                  key={assignment.id}
                  className="bg-white rounded-xl border border-slate-200/80 p-6 shadow-xs hover:border-slate-300 transition-all flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex items-center space-x-2">
                          <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-blue-50 text-[#1657D9] border border-blue-200">
                            {assignment.subjectCode}
                          </span>
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                            {assignment.subjectType}
                          </span>
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {assignment.subjectCredits} Credits
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900 leading-snug">
                          {assignment.subjectTitle}
                        </h3>
                      </div>
                    </div>

                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-100 text-xs space-y-1.5">
                      <div className="flex items-center justify-between text-slate-600">
                        <span className="text-slate-400">Programme:</span>
                        <strong className="text-slate-800">{assignment.programmeName} ({assignment.programmeCode})</strong>
                      </div>
                      <div className="flex items-center justify-between text-slate-600">
                        <span className="text-slate-400">Term & Division:</span>
                        <strong className="text-slate-800">Semester {assignment.semesterNumber} • {assignment.divisionName}</strong>
                      </div>
                      <div className="flex items-center justify-between text-slate-600">
                        <span className="text-slate-400">Weekly Contact:</span>
                        <strong className="text-slate-800 font-mono">{assignment.weeklyHours} Hours / Week</strong>
                      </div>
                      <div className="flex items-center justify-between text-slate-600">
                        <span className="text-slate-400">Active Enrolment:</span>
                        <span className="inline-flex items-center font-semibold text-emerald-700">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 mr-1.5" />
                          {assignment.enrolledStudentsCount} Enrolled {assignment.enrolledStudentsCount === 1 ? "Student" : "Students"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                    <button
                      onClick={() => {
                        setSelectedAssignmentId(assignment.id);
                        loadClassRoster(assignment.id);
                        handleTabChange("roster");
                      }}
                      className="flex-1 inline-flex items-center justify-center space-x-1.5 px-3 py-2 rounded-lg bg-[#1657D9] text-white text-xs font-semibold hover:bg-blue-700 transition-colors cursor-pointer"
                    >
                      <Icon name="user-group" className="h-3.5 w-3.5" />
                      <span>View Class Roster</span>
                    </button>

                    <button
                      onClick={() => handleTabChange("curriculum")}
                      className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <span>Syllabus</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          TAB 3: WEEKLY SCHEDULE / TIMETABLE
          ========================================================================= */}
      {activeTab === "timetable" && (
        <div className="space-y-6">
          <FacultyWeeklyTimetableMatrix
            timetable={timetable}
            isLoading={isLoadingTimetable}
            error={timetableError}
            onRefresh={loadTimetable}
            onLaunchAttendance={(entry, campusDate) =>
              openRecordAttendanceModal(entry.teachingAssignmentId, {
                timetableEntryId: entry.id,
                date: campusDate,
                startTime: entry.startTime,
                endTime: entry.endTime,
                sessionType: entry.sessionType,
              })
            }
            onInitiateAttendance={(entry, campusDate) =>
              openRecordAttendanceModal(entry.teachingAssignmentId, {
                timetableEntryId: entry.id,
                date: campusDate,
                startTime: entry.startTime,
                endTime: entry.endTime,
                sessionType: entry.sessionType,
              })
            }
          />
        </div>
      )}

      {/* =========================================================================
          TAB 4: CLASS ROSTERS (Strict Privacy: Roll, PRN, Name, Status Only)
          ========================================================================= */}
      {activeTab === "roster" && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Authorized Class Rosters</h2>
              <p className="text-xs text-slate-500">
                Official student enrolment lists scoped strictly to your authorized teaching assignments.
              </p>
            </div>

            {/* Assignment Selector Dropdown */}
            {assignments && assignments.length > 0 && (
              <div className="flex items-center space-x-2">
                <label htmlFor="assignment-select" className="text-xs font-semibold text-slate-600">
                  Select Class:
                </label>
                <select
                  id="assignment-select"
                  value={selectedAssignmentId || ""}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedAssignmentId(id);
                    loadClassRoster(id);
                  }}
                  className="text-xs font-semibold px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 shadow-2xs focus:outline-hidden focus:border-[#1657D9] cursor-pointer"
                >
                  {assignments.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.subjectCode} - {a.divisionName} ({a.programmeCode} Sem {a.semesterNumber})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Rigid FERPA / Institutional Privacy Banner */}
          <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200/80 text-xs text-blue-900 flex items-start space-x-3">
            <Icon name="shield-alert" className="h-5 w-5 text-[#1657D9] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold">Student information</p>
              <p className="text-blue-800/90 leading-relaxed">
                This roster discloses strictly academic identifiers (Roll Number, PRN, Full Name, Enrolment Status).
                Personal contact details, date of birth, guardian records, financial invoices, and compliance dossiers are not included in this roster view.
              </p>
            </div>
          </div>

          {isLoadingRoster && (
            <div className="bg-white rounded-xl border border-slate-200/80 p-8 animate-pulse text-center">
              <div className="h-6 w-48 bg-slate-200 rounded mx-auto mb-4" />
              <div className="h-40 bg-slate-100 rounded-xl" />
            </div>
          )}

          {rosterError && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center space-x-3">
              <Icon name="shield-alert" className="h-5 w-5 text-[#D92534] shrink-0" />
              <span>{rosterError}</span>
            </div>
          )}

          {!isLoadingRoster && !rosterError && roster && (
            <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {roster.assignment.subjectCode}: {roster.assignment.subjectTitle}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {roster.assignment.programmeName} • Semester {roster.assignment.semesterNumber} • {roster.assignment.divisionName}
                  </p>
                </div>
                <div className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-100 text-[#1657D9]">
                  {roster.totalCount} {roster.totalCount === 1 ? "Student Enrolled" : "Students Enrolled"}
                </div>
              </div>

              {roster.students.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No enrolled students found in this division cohort.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200/80 text-slate-500 font-semibold uppercase tracking-wider">
                      <tr>
                        <th className="px-6 py-3.5">Roll Number</th>
                        <th className="px-6 py-3.5">Permanent Reg. No (PRN)</th>
                        <th className="px-6 py-3.5">Student Full Name</th>
                        <th className="px-6 py-3.5 text-right">Enrolment Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {roster.students.map((student) => (
                        <tr key={student.id} className="hover:bg-slate-50/60 transition-colors">
                          <td className="px-6 py-4 font-mono font-bold text-slate-900">
                            {student.rollNumber}
                          </td>
                          <td className="px-6 py-4 font-mono text-slate-600">
                            {student.prn}
                          </td>
                          <td className="px-6 py-4 font-semibold text-slate-900">
                            {student.fullName}
                          </td>
                          <td className="px-6 py-4 text-right">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 mr-1.5" />
                              {student.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          TAB 5: ATTENDANCE ROLL-CALL & SESSION LEDGER (Workstream 1 Implementation)
          ========================================================================= */}
      {activeTab === "attendance" && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-base font-bold text-slate-900">Attendance Session Ledger</h2>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 uppercase tracking-wider">
                  Interactive Mode
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Record daily roll-call attendance, manage drafts, and review locked historical session sheets.
              </p>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              {/* Record Attendance Action Button */}
              <button
                onClick={() => openRecordAttendanceModal()}
                className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-lg bg-[#1657D9] text-white text-xs font-semibold hover:bg-blue-700 shadow-xs transition-colors cursor-pointer"
              >
                <Icon name="clipboard-check" className="h-4 w-4" />
                <span>Record Attendance</span>
              </button>

              {/* Filter buttons */}
              <div className="flex items-center space-x-1.5 bg-slate-100 p-1 rounded-xl">
                {(["ALL", "FINALIZED", "DRAFT"] as const).map((filter) => (
                  <button
                    key={filter}
                    onClick={() => setAttendanceFilter(filter)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${attendanceFilter === filter
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500 hover:text-slate-900"
                      }`}
                  >
                    {filter}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Interactive Attendance & Finalization Policy Notice */}
          <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200/80 text-xs text-blue-900 flex items-start space-x-3">
            <Icon name="shield-alert" className="h-5 w-5 text-[#1657D9] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold">Roll-Call Workflow & Finalization Lock Integrity</p>
              <p className="text-blue-800/90 leading-relaxed">
                Attendance sessions may be saved as <strong>DRAFT</strong> (editable) or submitted as <strong>FINALIZED</strong>.
                Finalizing locks the session immediately, making all individual student records immutable to faculty edits.
                Subsequent amendments require separate administrative authorization and produce an auditable amendment history.
              </p>
            </div>
          </div>

          {isLoadingAttendance && (
            <div className="bg-white rounded-xl border border-slate-200/80 p-8 animate-pulse text-center">
              <div className="h-6 w-48 bg-slate-200 rounded mx-auto mb-4" />
              <div className="h-32 bg-slate-100 rounded-xl" />
            </div>
          )}

          {attendanceError && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center space-x-3">
              <Icon name="shield-alert" className="h-5 w-5 text-[#D92534] shrink-0" />
              <span>{attendanceError}</span>
            </div>
          )}

          {!isLoadingAttendance && !attendanceError && (!filteredAttendance || filteredAttendance.length === 0) && (
            <div className="bg-white rounded-xl border border-slate-200/80 p-12 text-center shadow-xs">
              <div className="h-12 w-12 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
                <Icon name="clipboard-check" className="h-6 w-6" />
              </div>
              <h3 className="text-sm font-bold text-slate-800">No Attendance Sessions Recorded</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                No attendance roll-call sessions have been logged matching this filter.
                Click &ldquo;Record Attendance&rdquo; above to log roll-call for your assigned classes.
              </p>
              <button
                onClick={() => openRecordAttendanceModal()}
                className="mt-4 inline-flex items-center space-x-1.5 px-4 py-2 rounded-lg bg-[#1657D9] text-white text-xs font-semibold hover:bg-blue-700 transition-colors cursor-pointer"
              >
                <Icon name="clipboard-check" className="h-4 w-4" />
                <span>Start New Roll-Call Session</span>
              </button>
            </div>
          )}

          {!isLoadingAttendance && filteredAttendance && filteredAttendance.length > 0 && (
            <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200/80 text-slate-500 font-semibold uppercase tracking-wider">
                    <tr>
                      <th className="px-6 py-3.5">Session Date</th>
                      <th className="px-6 py-3.5">Subject & Division</th>
                      <th className="px-6 py-3.5">Time Slot</th>
                      <th className="px-6 py-3.5">Topic Covered</th>
                      <th className="px-6 py-3.5">Attendance</th>
                      <th className="px-6 py-3.5">Status</th>
                      <th className="px-6 py-3.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAttendance.map((session) => (
                      <tr key={session.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="px-6 py-4 font-medium text-slate-900">
                          {new Date(session.sessionDate).toLocaleDateString("en-IN", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                        </td>
                        <td className="px-6 py-4">
                          <span className="font-bold text-slate-800">{session.subjectCode}</span>
                          <span className="text-slate-500 ml-1.5">• {session.divisionName}</span>
                        </td>
                        <td className="px-6 py-4 font-mono text-slate-600">
                          {session.startTime} – {session.endTime}
                        </td>
                        <td className="px-6 py-4 text-slate-700 max-w-xs truncate">
                          {session.topicCovered || "General Curriculum Delivery"}
                        </td>
                        <td className="px-6 py-4 font-semibold text-slate-900">
                          {session.presentCount} / {session.totalCount} Present
                        </td>
                        <td className="px-6 py-4">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${session.status === "FINALIZED"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-amber-50 text-amber-700 border-amber-200"
                              }`}
                          >
                            {session.status}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <button
                            onClick={() => handleViewSessionDetails(session.id)}
                            className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium text-[11px] cursor-pointer"
                          >
                            <Icon name="clipboard-check" className="h-3.5 w-3.5 text-[#1657D9]" />
                            <span>View Sheet</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          TAB 6: COURSE SPECIFICATIONS / CURRICULUM
          ========================================================================= */}
      {activeTab === "curriculum" && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Course Curriculum & Syllabus Dossier</h2>
              <p className="text-xs text-slate-500">
                Detailed course outlines, academic credit weights, and contact requirements for your subjects.
              </p>
            </div>
          </div>

          {isLoadingAssignments && (
            <div className="grid grid-cols-1 gap-4 animate-pulse">
              <div className="h-44 bg-slate-200 rounded-xl" />
            </div>
          )}

          {!isLoadingAssignments && assignments && (
            <div className="grid grid-cols-1 gap-5">
              {assignments.map((assignment) => (
                <div
                  key={assignment.id}
                  className="bg-white rounded-xl border border-slate-200/80 p-6 shadow-xs space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-mono font-bold text-xs px-2.5 py-1 rounded bg-[#1657D9] text-white">
                          {assignment.subjectCode}
                        </span>
                        <span className="text-xs font-semibold px-2.5 py-1 rounded bg-slate-100 text-slate-700">
                          {assignment.subjectType}
                        </span>
                        <span className="text-xs font-semibold px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {assignment.subjectCredits} Academic Credits
                        </span>
                      </div>
                      <h3 className="text-lg font-bold text-slate-900 mt-2">
                        {assignment.subjectTitle}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {assignment.programmeName} ({assignment.programmeCode}) • Semester {assignment.semesterNumber} • {assignment.divisionName}
                      </p>
                    </div>

                    <div className="text-right sm:border-l sm:border-slate-100 sm:pl-6 space-y-1">
                      <span className="text-xs text-slate-400">Weekly Contact Target</span>
                      <p className="text-xl font-bold text-slate-900 font-mono">{assignment.weeklyHours} Hours</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                    <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-100 space-y-1">
                      <span className="text-slate-400 font-medium">Curricular Type</span>
                      <p className="font-bold text-slate-800">{assignment.subjectType}</p>
                      <p className="text-[11px] text-slate-500">Recorded subject classification</p>
                    </div>

                    <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-100 space-y-1">
                      <span className="text-slate-400 font-medium">Enrolled Cohort</span>
                      <p className="font-bold text-slate-800">{assignment.enrolledStudentsCount} Active Enrolments</p>
                      <p className="text-[11px] text-slate-500">Official division cohort registered</p>
                    </div>

                    <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-100 space-y-1">
                      <span className="text-slate-400 font-medium">Academic Assignment</span>
                      <p className="font-bold text-slate-800">{assignment.weeklyHours.toFixed(1)} hours/week</p>
                      <p className="text-[11px] text-slate-500">Prescribed assignment workload</p>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center justify-between">
                    <span className="flex items-center space-x-2">
                      <Icon name="check-circle" className="h-4 w-4 text-emerald-600" />
                      <span>Assignment and subject details from current academic records.</span>
                    </span>
                    <button
                      onClick={() => {
                        setSelectedAssignmentId(assignment.id);
                        loadClassRoster(assignment.id);
                        handleTabChange("roster");
                      }}
                      className="text-xs font-semibold text-[#1657D9] hover:underline cursor-pointer"
                    >
                      View Student Roster →
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          TAB 7: INSTITUTIONAL NOTICES & OFFICIAL CIRCULARS
          ========================================================================= */}
      {activeTab === "notices" && (
        <div className="space-y-6 animate-fade-in">
          {/* Header Banner */}
          <div className="bg-white rounded-xl border border-slate-200/80 p-6 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center space-x-2">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#1657D9] flex items-center justify-center font-bold">
                    <Icon name="bell" className="h-4.5 w-4.5" />
                  </div>
                  <h2 className="text-base font-bold text-slate-900">
                    Faculty Circulars & Institutional Broadcasts
                  </h2>
                </div>
                <p className="text-xs text-slate-500">
                  Official notices, academic schedules, governance policies, and faculty directives issued by institutional administration.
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
                <span className="text-[10px] text-slate-500 font-medium">Eligible faculty circulars</span>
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
          <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-xs space-y-3">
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
            <div className="p-12 text-center bg-white rounded-xl border border-slate-200/80 shadow-xs space-y-3">
              <div className="h-6 w-6 border-2 border-[#1657D9] border-t-transparent rounded-full animate-spin mx-auto"></div>
              <p className="text-xs font-medium text-slate-500">Retrieving official faculty circulars...</p>
            </div>
          ) : noticesError ? (
            <div className="p-8 text-center bg-red-50 rounded-xl border border-red-200 text-red-800 space-y-3 shadow-xs">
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
            <div className="p-12 text-center bg-white rounded-xl border border-slate-200/80 shadow-xs space-y-2">
              <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <Icon name="bell" className="h-6 w-6" />
              </div>
              <h3 className="text-sm font-bold text-slate-800">No Circulars Found</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                {noticeSearchQuery || noticeCategoryFilter !== "ALL" || noticePriorityFilter !== "ALL" || noticeStatusFilter !== "ALL"
                  ? "No circulars matched the specified filter criteria."
                  : "No institutional circulars are currently active for your department or faculty profile."}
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
                    className={`p-5 rounded-xl border transition-all bg-white shadow-2xs hover:shadow-xs ${isAckRequired && !isAcked
                      ? "border-amber-300 ring-1 ring-amber-200/50"
                      : isUnread
                        ? "border-blue-300 ring-1 ring-blue-100"
                        : "border-slate-200 hover:border-slate-300"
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

      {/* TAB: ACADEMIC RESOURCES & LEARNING CENTRE */}
      {activeTab === "resources" && (
        <div className="animate-fade-in">
          <FacultyAcademicResourcesView assignments={assignments || []} />
        </div>
      )}

      {/* TAB 8: EVENTS & ACADEMIC CALENDAR */}
      {activeTab === "calendar" && (
        <div className="animate-fade-in mt-6">
          <PortalCalendarView
            userRole="FACULTY_MEMBER"
            contextTitle="Faculty Academic Calendar & Institutional Events"
            contextSubtitle="Official master schedule of academic terms, examination windows, holidays, and workshops."
            departmentName={profile.staff.department?.name}
          />
        </div>
      )}

      {/* TAB: ASSESSMENT & GRADING */}
      {activeTab === "grading" && (
        <div className="animate-fade-in mt-6">
          <FacultyGradingWorkspace />
        </div>
      )}

      {/* TAB: LEAVE SELF-SERVICE */}
      {activeTab === "leave" && (
        <div className="animate-fade-in mt-6">
          <LeaveManagementPanel />
        </div>
      )}

      {/* TAB: HELP & SUPPORT TICKETING */}
      {activeTab === "support" && (
        <div className="animate-fade-in mt-6">
          <SupportTicketingPanel />
        </div>
      )}

      {/* =========================================================================
          MODAL 1: RECORD ATTENDANCE ROLL-CALL
          ========================================================================= */}
      {isRecordModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-3xl w-full shadow-2xl border border-slate-200 overflow-hidden my-8 max-h-[90vh] flex flex-col">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Record Daily Roll-Call Attendance</h3>
                <p className="text-xs text-slate-500">Atomic persistence with immutable finalization lock.</p>
              </div>
              <button
                onClick={() => setIsRecordModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
              >
                <Icon name="x-mark" className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-5 flex-1 text-xs">
              {recordModalError && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center space-x-2">
                  <Icon name="shield-alert" className="h-4 w-4 text-[#D92534] shrink-0" />
                  <span>{recordModalError}</span>
                </div>
              )}

              {recordModalSuccess && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center space-x-2">
                  <Icon name="check-circle" className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>{recordModalSuccess}</span>
                </div>
              )}

              {/* Linked Timetable Slot Banner */}
              {recordTimetableEntryId && (
                <div className="p-3.5 rounded-xl bg-blue-50/90 border border-blue-200 text-[#1657D9] text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-2xs">
                  <div className="flex items-start space-x-2.5">
                    <Icon name="calendar" className="h-5 w-5 shrink-0 text-[#1657D9] mt-0.5" />
                    <div>
                      <div className="font-bold flex items-center space-x-1.5">
                        <span>Linked Timetable Slot</span>
                        <span className="px-1.5 py-0.2 rounded-full bg-blue-200/60 text-[#1657D9] font-mono text-[10px] font-bold">
                          {recordSessionType}
                        </span>
                      </div>
                      <div className="text-[11px] text-blue-900 mt-0.5 flex flex-wrap gap-x-2">
                        {assignments?.find((a) => a.id === recordAssignmentId) && (
                          <span>
                            <strong>{assignments.find((a) => a.id === recordAssignmentId)!.subjectCode}</strong>: {assignments.find((a) => a.id === recordAssignmentId)!.subjectTitle} ({assignments.find((a) => a.id === recordAssignmentId)!.divisionName || "Cohort-Wide"})
                          </span>
                        )}
                        <span>• 🕒 {recordStartTime} – {recordEndTime}</span>
                        <span>• 📅 {recordDate}</span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRecordTimetableEntryId(null)}
                    className="self-end sm:self-center text-[11px] underline font-semibold text-blue-700 hover:text-blue-900 cursor-pointer"
                    title="Unlink from scheduled timetable slot to record an ad-hoc session"
                  >
                    Unlink Slot
                  </button>
                </div>
              )}

              {/* Class & Schedule Parameters */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                <div className="space-y-1 sm:col-span-2 md:col-span-3">
                  <label className="font-semibold text-slate-700">Class & Teaching Assignment</label>
                  <select
                    value={recordAssignmentId}
                    onChange={(e) => handleRecordAssignmentChange(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 shadow-2xs focus:border-[#1657D9] focus:outline-hidden"
                  >
                    {assignments?.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.subjectCode}: {a.subjectTitle} • {a.divisionName} ({a.programmeCode} Sem {a.semesterNumber})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Session Date</label>
                  <input
                    type="date"
                    value={recordDate}
                    onChange={(e) => setRecordDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 shadow-2xs focus:border-[#1657D9] focus:outline-hidden font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Start Time</label>
                  <input
                    type="time"
                    value={recordStartTime}
                    onChange={(e) => setRecordStartTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 shadow-2xs focus:border-[#1657D9] focus:outline-hidden font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">End Time</label>
                  <input
                    type="time"
                    value={recordEndTime}
                    onChange={(e) => setRecordEndTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 shadow-2xs focus:border-[#1657D9] focus:outline-hidden font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Session Type</label>
                  <select
                    value={recordSessionType}
                    onChange={(e) => setRecordSessionType(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 shadow-2xs focus:border-[#1657D9] focus:outline-hidden"
                  >
                    <option value="THEORY">Theory Lecture</option>
                    <option value="PRACTICAL_LAB">Practical / Kitchen Lab</option>
                    <option value="TUTORIAL">Tutorial</option>
                  </select>
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <label className="font-semibold text-slate-700">Topic Covered (Optional)</label>
                  <input
                    type="text"
                    value={recordTopic}
                    onChange={(e) => setRecordTopic(e.target.value)}
                    placeholder="e.g. Asymptotic Analysis & Recurrence Relations"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 shadow-2xs focus:border-[#1657D9] focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Student Roll-Call Table */}
              <div className="space-y-3 pt-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200">
                  <div className="flex items-center space-x-2">
                    <span className="font-bold text-slate-900">Student Roll-Call Sheet</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600">
                      {recordStudents.length} Students
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleMarkAll("PRESENT")}
                      className="px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 font-semibold text-[11px] cursor-pointer"
                    >
                      Mark All Present
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMarkAll("ABSENT")}
                      className="px-2.5 py-1 rounded bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 font-semibold text-[11px] cursor-pointer"
                    >
                      Mark All Absent
                    </button>
                  </div>
                </div>

                {isLoadingRecordRoster ? (
                  <div className="p-8 text-center text-slate-400 animate-pulse">Loading class cohort roster...</div>
                ) : recordStudents.length === 0 ? (
                  <div className="p-8 text-center text-slate-500 bg-slate-50 rounded-xl">No enrolled students found in this cohort.</div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500 font-semibold uppercase tracking-wider border-b border-slate-200">
                        <tr>
                          <th className="px-4 py-2.5">Roll No</th>
                          <th className="px-4 py-2.5">PRN</th>
                          <th className="px-4 py-2.5">Student Name</th>
                          <th className="px-4 py-2.5">Status</th>
                          <th className="px-4 py-2.5">Remarks</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {recordStudents.map((s) => (
                          <tr key={s.studentId} className="hover:bg-slate-50/50">
                            <td className="px-4 py-2.5 font-mono font-bold text-slate-900">{s.rollNumber}</td>
                            <td className="px-4 py-2.5 font-mono text-slate-600">{s.prn}</td>
                            <td className="px-4 py-2.5 font-semibold text-slate-900">{s.fullName}</td>
                            <td className="px-4 py-2.5">
                              <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50 gap-0.5">
                                {(["PRESENT", "ABSENT", "LATE", "EXCUSED"] as const).map((st) => {
                                  const isActive = s.status === st;
                                  let activeClass = "bg-[#1657D9] text-white";
                                  if (st === "PRESENT") activeClass = "bg-emerald-600 text-white";
                                  if (st === "ABSENT") activeClass = "bg-rose-600 text-white";
                                  if (st === "LATE") activeClass = "bg-amber-600 text-white";
                                  if (st === "EXCUSED") activeClass = "bg-blue-600 text-white";

                                  return (
                                    <button
                                      key={st}
                                      type="button"
                                      onClick={() => handleStudentStatusChange(s.studentId, st)}
                                      className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all cursor-pointer ${isActive ? activeClass : "text-slate-600 hover:text-slate-900"
                                        }`}
                                    >
                                      {st.charAt(0)}
                                    </button>
                                  );
                                })}
                              </div>
                            </td>
                            <td className="px-4 py-2.5">
                              <input
                                type="text"
                                value={s.remarks}
                                onChange={(e) => handleStudentRemarksChange(s.studentId, e.target.value)}
                                placeholder="Note"
                                className="w-24 px-2 py-1 rounded border border-slate-200 text-[11px] text-slate-800"
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50/80 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setIsRecordModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isSubmittingAttendance || isLoadingRecordRoster || recordStudents.length === 0}
                  onClick={() => handleSubmitAttendance("DRAFT")}
                  className="px-4 py-2 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                >
                  Save as Draft
                </button>
                <button
                  type="button"
                  disabled={isSubmittingAttendance || isLoadingRecordRoster || recordStudents.length === 0}
                  onClick={() => handleSubmitAttendance("FINALIZED")}
                  className="px-4 py-2 rounded-lg bg-[#1657D9] text-white hover:bg-blue-700 text-xs font-semibold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {isSubmittingAttendance ? "Saving..." : isLoadingRecordRoster ? "Loading Roster..." : "Finalize & Submit Session"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 2: VIEW ATTENDANCE SESSION DETAILS (Read-Only Historical Sheet)
          ========================================================================= */}
      {isDetailsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-3xl w-full shadow-2xl border border-slate-200 overflow-hidden my-8 max-h-[90vh] flex flex-col">
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between">
              <div>
                <div className="flex items-center space-x-2">
                  <h3 className="text-base font-bold text-slate-900">Attendance Roll-Call Record Sheet</h3>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-300 uppercase tracking-wider">
                    Read-Only Mode
                  </span>
                </div>
                <p className="text-xs text-slate-500">Official archived attendance record.</p>
              </div>
              <button
                onClick={() => setIsDetailsModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
              >
                <Icon name="x-mark" className="h-5 w-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto space-y-5 flex-1 text-xs">
              {isLoadingDetails && (
                <div className="p-12 text-center text-slate-400 animate-pulse">Loading attendance session details...</div>
              )}

              {detailsError && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center space-x-2">
                  <Icon name="shield-alert" className="h-4 w-4 text-[#D92534] shrink-0" />
                  <span>{detailsError}</span>
                </div>
              )}

              {!isLoadingDetails && !detailsError && selectedSessionDetails && (
                <>
                  {/* Session Overview Header */}
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-blue-50 text-[#1657D9] border border-blue-200">
                          {selectedSessionDetails.subjectCode}
                        </span>
                        <h4 className="text-sm font-bold text-slate-900 mt-1">
                          {selectedSessionDetails.subjectTitle}
                        </h4>
                        <p className="text-xs text-slate-500">
                          {selectedSessionDetails.programmeName} • Semester {selectedSessionDetails.semesterNumber} • {selectedSessionDetails.divisionName}
                        </p>
                      </div>

                      <div className="text-left sm:text-right space-y-1">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${selectedSessionDetails.status === "FINALIZED"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-amber-50 text-amber-700 border-amber-200"
                            }`}
                        >
                          {selectedSessionDetails.status}
                        </span>
                        <p className="text-[11px] text-slate-500 font-mono">
                          {new Date(selectedSessionDetails.sessionDate).toLocaleDateString("en-IN", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })} • {selectedSessionDetails.startTime} - {selectedSessionDetails.endTime}
                        </p>
                      </div>
                    </div>

                    {selectedSessionDetails.topicCovered && (
                      <div className="pt-2 border-t border-slate-200/80 text-xs">
                        <span className="text-slate-400 font-semibold">Topic Covered: </span>
                        <span className="text-slate-800">{selectedSessionDetails.topicCovered}</span>
                      </div>
                    )}
                  </div>

                  {/* Summary Metric Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                      <span className="text-[10px] uppercase font-bold text-slate-400">Total</span>
                      <p className="text-base font-bold text-slate-800">{selectedSessionDetails.summary.total}</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200">
                      <span className="text-[10px] uppercase font-bold text-emerald-600">Present</span>
                      <p className="text-base font-bold text-emerald-700">{selectedSessionDetails.summary.present}</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200">
                      <span className="text-[10px] uppercase font-bold text-rose-600">Absent</span>
                      <p className="text-base font-bold text-rose-700">{selectedSessionDetails.summary.absent}</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200">
                      <span className="text-[10px] uppercase font-bold text-amber-600">Late</span>
                      <p className="text-base font-bold text-amber-700">{selectedSessionDetails.summary.late}</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200">
                      <span className="text-[10px] uppercase font-bold text-blue-600">Excused</span>
                      <p className="text-base font-bold text-blue-700">{selectedSessionDetails.summary.excused}</p>
                    </div>
                  </div>

                  {/* Roster Table */}
                  <div className="rounded-xl border border-slate-200 overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500 font-semibold uppercase tracking-wider border-b border-slate-200">
                        <tr>
                          <th className="px-4 py-2.5">Roll No</th>
                          <th className="px-4 py-2.5">PRN</th>
                          <th className="px-4 py-2.5">Student Full Name</th>
                          <th className="px-4 py-2.5">Status</th>
                          <th className="px-4 py-2.5">Remarks / Audit</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selectedSessionDetails.records.map((r) => {
                          let statusBadge = "bg-slate-100 text-slate-700";
                          if (r.status === "PRESENT") statusBadge = "bg-emerald-50 text-emerald-700 border border-emerald-200";
                          if (r.status === "ABSENT") statusBadge = "bg-rose-50 text-rose-700 border border-rose-200";
                          if (r.status === "LATE") statusBadge = "bg-amber-50 text-amber-700 border border-amber-200";
                          if (r.status === "EXCUSED") statusBadge = "bg-blue-50 text-blue-700 border border-blue-200";

                          return (
                            <tr key={r.id} className="hover:bg-slate-50/50">
                              <td className="px-4 py-2.5 font-mono font-bold text-slate-900">{r.rollNumber}</td>
                              <td className="px-4 py-2.5 font-mono text-slate-600">{r.prn}</td>
                              <td className="px-4 py-2.5 font-semibold text-slate-900">{r.fullName}</td>
                              <td className="px-4 py-2.5">
                                <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold ${statusBadge}`}>
                                  {r.status}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 text-slate-500">
                                {r.remarks || "—"}
                                {r.amendedAt && (
                                  <span className="block text-[10px] text-amber-700 font-medium">
                                    Amended on {new Date(r.amendedAt).toLocaleDateString()}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="text-[11px] text-slate-400 text-right">
                    Recorded By: {selectedSessionDetails.recordedBy.fullName} ({selectedSessionDetails.recordedBy.email})
                    {selectedSessionDetails.finalizedAt && (
                      <span> • Finalized on {new Date(selectedSessionDetails.finalizedAt).toLocaleString()}</span>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50/80 flex justify-end">
              <button
                type="button"
                onClick={() => setIsDetailsModalOpen(false)}
                className="px-4 py-2 rounded-lg bg-[#1657D9] text-white hover:bg-blue-700 text-xs font-semibold shadow-xs transition-colors cursor-pointer"
              >
                Close Sheet
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Shared Recipient Notice Detail & Acknowledgement Modal */}
      <RecipientNoticeDetailModal
        key={activeDetailNotice?.id || "modal"}
        isOpen={Boolean(activeDetailNotice)}
        notice={activeDetailNotice}
        onClose={handleCloseDetailModal}
        currentUserRole="FACULTY_MEMBER"
        onNoticeUpdated={handleNoticeUpdated}
      />
    </div>
  );
};
