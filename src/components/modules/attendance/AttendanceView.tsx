"use client";

import React, { useState, useEffect, useMemo, useRef, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import { Icon } from "@/components/common/Icon";
import { IdentityPhoto } from "@/components/common/IdentityPhoto";
import { TactileButton } from "@/components/ui/tactile";
import { GlassSurface } from "@/components/ui/glass";
import { useAcademicYear } from "@/components/layout/AcademicYearContext";
import {
  TimetableViewToggle,
  TimetableViewMode,
} from "./TimetableViewToggle";
import { TimetableMatrixGrid } from "./TimetableMatrixGrid";
import { FacultyWorkloadPanel } from "./FacultyWorkloadPanel";
import { LeaveManagementPanel } from "./LeaveManagementPanel";
import { listLeaveRequestsAction } from "@/lib/actions/leave";
import {
  TimetableCardItem,
  extractGroundedRoomSuggestions,
} from "./timetableLayout";
import {
  getProgrammesAction,
  getProgrammeDetailsAction,
  getSubjectsAction,
} from "@/lib/actions/academics";
import {
  getTimetableAction,
  createTimetableEntryAction,
  updateTimetableEntryAction,
  cancelTimetableEntryAction,
} from "@/lib/actions/timetable";
import {
  getCohortForSessionAction,
  recordAttendanceSessionAction,
  getAttendanceSessionsAction,
  getSessionDetailsAction,
  amendAttendanceRecordAction,
  finalizeAttendanceSessionAction,
  getAttendanceSummaryAction,
} from "@/lib/actions/attendance";

interface ProgrammeOption {
  id: string;
  code: string;
  name: string;
}

interface SemesterOption {
  id: string;
  semesterNumber: number;
  termType: string;
  divisions?: DivisionOption[];
}

interface DivisionOption {
  id: string;
  name: string;
  maxCapacity: number;
}

interface TeachingAssignmentOption {
  id: string;
  staffId: string;
  weeklyHours: number;
  staff?: { id: string; fullName: string };
  division?: { id: string; name: string };
}

interface SubjectOption {
  id: string;
  code: string;
  title: string;
  subjectType: string;
  teachingAssignments?: TeachingAssignmentOption[];
}

interface CohortStudentItem {
  enrolmentId: string;
  studentId: string;
  rollNumber: string;
  prn: string;
  fullName: string;
  gender: string | null;
  divisionName: string;
  divisionId: string;
  semesterNumber: number;
  programmeCode: string;
  currentAttendanceRate: number | null;
}

interface AttendanceSessionItem {
  id: string;
  timetableEntryId: string | null;
  sessionDate: Date;
  startTime: string;
  endTime: string;
  sessionType: string;
  status: string;
  topicCovered: string | null;
  subjectCode: string;
  subjectTitle: string;
  programmeCode: string;
  semesterNumber: number;
  divisionName: string;
  facultyName: string;
  recordedByName: string;
  finalizedAt: Date | null;
  counts: {
    total: number;
    present: number;
    late: number;
    absent: number;
    excused: number;
    attendanceRate: number;
  };
}



interface SubjectAttendanceBreakdown {
  subjectId: string;
  subjectCode: string;
  subjectTitle: string;
  conductedSessions: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  excusedCount: number;
  eligibleTotal: number;
  attendanceRate: number | null;
}

interface AttendanceSummaryItem {
  totalConductedSessions: number;
  totalRecords: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  excusedCount: number;
  eligibleTotal?: number;
  hasRecordedSessions?: boolean;
  attendanceRate: number | null;
  subjectBreakdown?: SubjectAttendanceBreakdown[];
  formula: string;
  notes: string;
}

interface SessionAuditRecordItem {
  id: string;
  status: "PRESENT" | "ABSENT" | "LATE" | "EXCUSED";
  remarks: string | null;
  markedAt: Date;
  amendedAt: Date | null;
  student: { rollNumber: string; prn: string; fullName: string };
  amendedBy?: { fullName: string };
}

interface SessionAuditDetails {
  id: string;
  sessionDate: Date;
  createdAt: Date;
  recordedBy: { fullName: string; role: string };
  attendanceRecords: SessionAuditRecordItem[];
}

interface AttendanceViewProps {
  initialTab?: "mark" | "ledger" | "timetable" | "analytics" | "leave";
}

export const AttendanceView: React.FC<AttendanceViewProps> = ({ initialTab = "mark" }) => {
  const searchParams = useSearchParams();
  const requestedTab = searchParams?.get("tab");
  const resolvedInitialTab =
    requestedTab === "leave" ||
    requestedTab === "ledger" ||
    requestedTab === "timetable" ||
    requestedTab === "analytics" ||
    requestedTab === "mark"
      ? requestedTab
      : initialTab;
  const { selectedYearCode, selectedYear } = useAcademicYear();
  const [activeTab, setActiveTab] = useState<"mark" | "ledger" | "timetable" | "analytics" | "leave">(resolvedInitialTab);
  const [pendingLeaveCount, setPendingLeaveCount] = useState<number>(0);

  const refreshPendingLeaveCount = () => {
    listLeaveRequestsAction({ status: "PENDING" })
      .then((res) => {
        if (res.success) setPendingLeaveCount(res.data.length);
      })
      .catch(() => {});
  };

  useEffect(() => {
    refreshPendingLeaveCount();
  }, []);
  const [isPending, startTransition] = useTransition();
  const [rosterSearch, setRosterSearch] = useState("");
  const [rosterStatusFilter, setRosterStatusFilter] = useState<"ALL" | "PRESENT" | "LATE" | "ABSENT" | "EXCUSED">("ALL");

  // Reference Master Data
  const [programmes, setProgrammes] = useState<ProgrammeOption[]>([]);
  const [selectedProgrammeId, setSelectedProgrammeId] = useState<string>("");
  const [semesters, setSemesters] = useState<SemesterOption[]>([]);
  const [selectedSemesterId, setSelectedSemesterId] = useState<string>("");
  const [divisions, setDivisions] = useState<DivisionOption[]>([]);
  const [selectedDivisionId, setSelectedDivisionId] = useState<string>("");
  const [subjects, setSubjects] = useState<SubjectOption[]>([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>("");

  // Tab 1: Mark Attendance State
  const [sessionDate, setSessionDate] = useState<string>(new Date().toISOString().split("T")[0]);
  const [startTime, setStartTime] = useState<string>("09:00");
  const [endTime, setEndTime] = useState<string>("10:00");
  const [sessionType, setSessionType] = useState<string>("THEORY");
  const [roomLocation, setRoomLocation] = useState<string>("Basic Training Kitchen 1");
  const [topicCovered, setTopicCovered] = useState<string>("");
  const [cohortStudents, setCohortStudents] = useState<CohortStudentItem[]>([]);
  const [isLoadingCohort, setIsLoadingCohort] = useState<boolean>(false);
  const [attendanceSheet, setAttendanceSheet] = useState<Record<string, { status: "PRESENT" | "ABSENT" | "LATE" | "EXCUSED"; remarks?: string }>>({});
  const programmeReqRef = useRef(0);
  const cohortReqRef = useRef(0);
  const [actionMessage, setActionMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Tab 2: Ledger State
  const [sessionsList, setSessionsList] = useState<AttendanceSessionItem[]>([]);
  const [selectedSessionAudit, setSelectedSessionAudit] = useState<SessionAuditDetails | null>(null);
  const [amendModalOpen, setAmendModalOpen] = useState(false);
  const [recordToAmend, setRecordToAmend] = useState<SessionAuditRecordItem | null>(null);
  const [amendStatus, setAmendStatus] = useState<"PRESENT" | "ABSENT" | "LATE" | "EXCUSED">("PRESENT");
  const [amendRemarks, setAmendRemarks] = useState<string>("");

  // Tab 3: Timetable State
  const [timetableEntries, setTimetableEntries] = useState<TimetableCardItem[]>([]);
  const [timetableViewMode, setTimetableViewMode] = useState<TimetableViewMode>("grid");
  const [showFacultyWorkloadPanel, setShowFacultyWorkloadPanel] = useState<boolean>(false);
  const [showAddTimetableModal, setShowAddTimetableModal] = useState(false);
  const [newEntryDay, setNewEntryDay] = useState<string>("MONDAY");
  const [newEntryStart, setNewEntryStart] = useState<string>("09:00");
  const [newEntryEnd, setNewEntryEnd] = useState<string>("10:00");
  const [newEntryRoom, setNewEntryRoom] = useState<string>("");
  const [newEntryAssignmentId, setNewEntryAssignmentId] = useState<string>("");
  const [newEntryError, setNewEntryError] = useState<string | null>(null);

  // Tab 3: Grounded Room Suggestions (Strictly derived from loaded entries)
  const groundedRoomSuggestions = useMemo(() => {
    return extractGroundedRoomSuggestions(timetableEntries);
  }, [timetableEntries]);

  // Tab 3: Edit Timetable State
  const [showEditTimetableModal, setShowEditTimetableModal] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<string>("");
  const [editDay, setEditDay] = useState<string>("MONDAY");
  const [editStart, setEditStart] = useState<string>("09:00");
  const [editEnd, setEditEnd] = useState<string>("10:00");
  const [editRoom, setEditRoom] = useState<string>("");
  const [editSessionType, setEditSessionType] = useState<string>("THEORY");
  const [editAssignmentId, setEditAssignmentId] = useState<string>("");
  const [editEntryError, setEditEntryError] = useState<string | null>(null);

  // Tab 3: Schedule Filters
  const [timetableDayFilter, setTimetableDayFilter] = useState<string>("ALL");
  const [timetableFacultyFilter, setTimetableFacultyFilter] = useState<string>("ALL");

  // Tab 4: Analytics State
  const [summaryData, setSummaryData] = useState<AttendanceSummaryItem | null>(null);

  // 1. Initial Load of Master Data
  useEffect(() => {
    loadProgrammes();
  }, []);

  async function loadProgrammes() {
    const res = await getProgrammesAction();
    if (res.success && res.data && res.data.length > 0) {
      setProgrammes(res.data as ProgrammeOption[]);
      handleProgrammeChange(res.data[0].id);
    }
  }

  // When Programme changes
  async function handleProgrammeChange(progId: string) {
    const reqId = ++programmeReqRef.current;
    setSelectedProgrammeId(progId);
    setSemesters([]);
    setSelectedSemesterId("");
    setDivisions([]);
    setSelectedDivisionId("");
    setSubjects([]);
    setSelectedSubjectId("");
    setCohortStudents([]);
    setAttendanceSheet({});
    setIsLoadingCohort(true);
    const detailsRes = await getProgrammeDetailsAction(progId);
    if (reqId !== programmeReqRef.current) return;
    if (detailsRes.success && detailsRes.data) {
      const progDetails = detailsRes.data as unknown as { semesters?: SemesterOption[] };
      const sems = progDetails.semesters || [];
      setSemesters(sems);
      if (sems.length > 0) {
        handleSemesterChange(sems[0].id, sems);
      } else {
        setIsLoadingCohort(false);
      }
    } else {
      setIsLoadingCohort(false);
    }
  }

  // When Semester changes
  function handleSemesterChange(semId: string, currentSemesters = semesters) {
    setSelectedSemesterId(semId);
    setSubjects([]);
    setSelectedSubjectId("");
    setCohortStudents([]);
    setAttendanceSheet({});
    const sem = currentSemesters.find((s) => s.id === semId);
    if (sem) {
      const divs = sem.divisions || [];
      setDivisions(divs);
      if (divs.length > 0) {
        setSelectedDivisionId(divs[0].id);
      } else {
        setSelectedDivisionId("");
      }
    }
  }

  // Load Subjects and Cohort when Semester/Division changes
  useEffect(() => {
    if (!selectedSemesterId) return;
    const reqId = ++cohortReqRef.current;
    setCohortStudents([]);
    setAttendanceSheet({});
    setSubjects([]);
    setSelectedSubjectId("");
    setIsLoadingCohort(true);

    let active = true;
    Promise.all([
      loadSubjectsForSemester(selectedSemesterId, () => active && reqId === cohortReqRef.current),
      loadCohort(selectedSemesterId, selectedDivisionId, () => active && reqId === cohortReqRef.current),
      loadTimetable(selectedSemesterId, selectedDivisionId, () => active && reqId === cohortReqRef.current),
      loadLedgerSessions(selectedSemesterId, selectedDivisionId, () => active && reqId === cohortReqRef.current),
      loadSummary(selectedSemesterId, selectedDivisionId, () => active && reqId === cohortReqRef.current),
    ]).finally(() => {
      if (active && reqId === cohortReqRef.current) {
        setIsLoadingCohort(false);
      }
    });

    return () => {
      active = false;
    };
  }, [selectedSemesterId, selectedDivisionId, selectedYear?.id]);

  async function loadSubjectsForSemester(semId: string, isCurrent: () => boolean = () => true) {
    const res = await getSubjectsAction(semId);
    if (!isCurrent()) return;
    if (res.success && res.data) {
      const subs = res.data as SubjectOption[];
      setSubjects(subs);
      if (subs.length > 0) {
        setSelectedSubjectId(subs[0].id);
        if (subs[0].teachingAssignments && subs[0].teachingAssignments.length > 0) {
          setNewEntryAssignmentId(subs[0].teachingAssignments[0].id);
        }
      }
    }
  }

  async function loadCohort(semId: string, divId?: string, isCurrent: () => boolean = () => true) {
    const res = await getCohortForSessionAction(semId, divId || null, selectedYear?.id || null);
    if (!isCurrent()) return;
    if (res.success && res.data) {
      const cohort = res.data as CohortStudentItem[];
      setCohortStudents(cohort);
      const initialSheet: Record<string, { status: "PRESENT" | "ABSENT" | "LATE" | "EXCUSED"; remarks?: string }> = {};
      for (const st of cohort) {
        initialSheet[st.studentId] = { status: "PRESENT" };
      }
      setAttendanceSheet(initialSheet);
    }
  }

  async function loadTimetable(semId: string, divId?: string, isCurrent: () => boolean = () => true) {
    const res = await getTimetableAction({ academicYearId: selectedYear?.id, semesterId: semId, divisionId: divId || undefined });
    if (!isCurrent()) return;
    if (res.success && res.data) {
      setTimetableEntries(res.data as TimetableCardItem[]);
    }
  }

  async function loadLedgerSessions(semId: string, divId?: string, isCurrent: () => boolean = () => true) {
    const res = await getAttendanceSessionsAction({ academicYearId: selectedYear?.id, semesterId: semId, divisionId: divId || undefined });
    if (!isCurrent()) return;
    if (res.success && res.data) {
      setSessionsList(res.data as AttendanceSessionItem[]);
    }
  }

  async function loadSummary(semId: string, divId?: string, isCurrent: () => boolean = () => true) {
    const res = await getAttendanceSummaryAction({ academicYearId: selectedYear?.id, semesterId: semId, divisionId: divId || undefined });
    if (!isCurrent()) return;
    if (res.success && res.data) {
      setSummaryData(res.data as AttendanceSummaryItem);
    }
  }

  // Attendance Marking Handlers
  function setStudentStatus(studentId: string, status: "PRESENT" | "ABSENT" | "LATE" | "EXCUSED") {
    setAttendanceSheet((prev) => ({
      ...prev,
      [studentId]: {
        ...prev[studentId],
        status,
      },
    }));
  }

  function setStudentRemarks(studentId: string, remarks: string) {
    setAttendanceSheet((prev) => ({
      ...prev,
      [studentId]: {
        ...prev[studentId],
        remarks,
      },
    }));
  }

  function markAll(status: "PRESENT" | "ABSENT") {
    const updated: Record<string, { status: "PRESENT" | "ABSENT" | "LATE" | "EXCUSED"; remarks?: string }> = {};
    for (const st of cohortStudents) {
      updated[st.studentId] = {
        ...attendanceSheet[st.studentId],
        status,
      };
    }
    setAttendanceSheet(updated);
  }

  async function handleSaveAttendance(status: "DRAFT" | "FINALIZED") {
    setActionMessage(null);
    if (status === "FINALIZED") {
      const confirmed = window.confirm(
        "Are you sure you want to finalize this attendance ledger?\n\nOnce finalized, this session will be locked against ordinary faculty edits. Any subsequent adjustments will require administrative authorization and will be permanently recorded in the audit trail."
      );
      if (!confirmed) return;
    }
    if (!selectedSubjectId) {
      setActionMessage({ type: "error", text: "Please select an accredited subject." });
      return;
    }

    const currentSubject = subjects.find((s) => s.id === selectedSubjectId);
    let facultyId = "";
    if (currentSubject?.teachingAssignments && currentSubject.teachingAssignments.length > 0) {
      facultyId = currentSubject.teachingAssignments[0].staffId;
    } else {
      setActionMessage({ type: "error", text: "No teaching faculty assigned to this subject. Assign a faculty member before recording attendance." });
      return;
    }

    const records = cohortStudents.map((st) => ({
      studentId: st.studentId,
      enrolmentId: st.enrolmentId,
      status: attendanceSheet[st.studentId]?.status || "PRESENT",
      remarks: attendanceSheet[st.studentId]?.remarks,
    }));

    startTransition(async () => {
      const res = await recordAttendanceSessionAction({
        semesterId: selectedSemesterId,
        divisionId: selectedDivisionId || null,
        subjectId: selectedSubjectId,
        facultyId,
        sessionDate,
        startTime,
        endTime,
        sessionType,
        status,
        topicCovered,
        records,
      });

      if (res.success) {
        const savedSession = res.data as { id?: string } | undefined;
        setActionMessage({
          type: "success",
          text: `Attendance session successfully recorded and saved to SQLite (${status === "FINALIZED" ? "Finalized Ledger Entry" : "Draft Session"}). Session ID: ${savedSession?.id || "Saved"}`,
        });
        loadLedgerSessions(selectedSemesterId, selectedDivisionId);
        loadSummary(selectedSemesterId, selectedDivisionId);
      } else {
        setActionMessage({
          type: "error",
          text: res.error || "Failed to record attendance session.",
        });
      }
    });
  }

  // Create Timetable Slot Handler
  async function handleCreateTimetableEntry() {
    setNewEntryError(null);
    if (!newEntryAssignmentId) {
      setNewEntryError("Please select an active teaching assignment.");
      return;
    }

    startTransition(async () => {
      const res = await createTimetableEntryAction({
        semesterId: selectedSemesterId,
        divisionId: selectedDivisionId || null,
        subjectId: selectedSubjectId,
        teachingAssignmentId: newEntryAssignmentId,
        dayOfWeek: newEntryDay,
        startTime: newEntryStart,
        endTime: newEntryEnd,
        room: newEntryRoom,
        sessionType,
      });

      if (res.success) {
        setShowAddTimetableModal(false);
        loadTimetable(selectedSemesterId, selectedDivisionId);
      } else {
        setNewEntryError(res.error || "Conflict or validation failure.");
      }
    });
  }

  // Cancel Timetable Entry Handler
  async function handleCancelTimetableEntry(entryId: string) {
    if (!confirm("Are you sure you want to cancel this scheduled timetable slot?")) return;
    const res = await cancelTimetableEntryAction(entryId);
    if (res.success) {
      loadTimetable(selectedSemesterId, selectedDivisionId);
    } else {
      alert(res.error || "Failed to cancel timetable slot.");
    }
  }

  // Open Edit Timetable Slot Modal
  function handleOpenEditModal(ent: TimetableCardItem) {
    setEditingEntryId(ent.id);
    setEditDay(ent.dayOfWeek);
    setEditStart(ent.startTime);
    setEditEnd(ent.endTime);
    setEditRoom(ent.room || "");
    setEditSessionType(ent.sessionType || "THEORY");
    setEditAssignmentId(ent.teachingAssignmentId);
    setEditEntryError(null);
    setShowEditTimetableModal(true);
  }

  // Update Timetable Entry Handler
  async function handleUpdateTimetableEntry() {
    setEditEntryError(null);
    startTransition(async () => {
      try {
        const res = await updateTimetableEntryAction(editingEntryId, {
          dayOfWeek: editDay,
          startTime: editStart,
          endTime: editEnd,
          room: editRoom ? editRoom.trim() : null,
          sessionType: editSessionType,
          teachingAssignmentId: editAssignmentId,
        });

        if (res.success) {
          setShowEditTimetableModal(false);
          loadTimetable(selectedSemesterId, selectedDivisionId);
        } else {
          setEditEntryError(res.error || "Failed to update timetable slot.");
        }
      } catch (err) {
        setEditEntryError(err instanceof Error ? err.message : "Network error");
      }
    });
  }

  // Audit Sheet Inspector
  async function handleInspectSession(sessionId: string) {
    const res = await getSessionDetailsAction(sessionId);
    if (res.success && res.data) {
      setSelectedSessionAudit(res.data as SessionAuditDetails);
    }
  }

  // Finalize an existing draft session
  async function handleFinalizeExistingSession(sessionId: string) {
    const res = await finalizeAttendanceSessionAction(sessionId);
    if (res.success) {
      loadLedgerSessions(selectedSemesterId, selectedDivisionId);
      if (selectedSessionAudit?.id === sessionId) {
        handleInspectSession(sessionId);
      }
      alert("Session finalized successfully. Ledger records are now locked against standard modification.");
    } else {
      alert(res.error || "Failed to finalize session.");
    }
  }

  // Amend Record Handler
  async function handleAmendRecordSubmit() {
    if (!recordToAmend) return;
    const res = await amendAttendanceRecordAction(recordToAmend.id, amendStatus, amendRemarks);
    if (res.success) {
      setAmendModalOpen(false);
      if (selectedSessionAudit) {
        handleInspectSession(selectedSessionAudit.id);
      }
      loadLedgerSessions(selectedSemesterId, selectedDivisionId);
      loadSummary(selectedSemesterId, selectedDivisionId);
      alert("Attendance record successfully amended with administrative audit trail.");
    } else {
      alert(res.error || "Failed to amend record.");
    }
  }

  // Calculations for current sheet
  const sheetTotal = cohortStudents.length;
  const sheetPresent = Object.values(attendanceSheet).filter((r) => r.status === "PRESENT").length;
  const sheetLate = Object.values(attendanceSheet).filter((r) => r.status === "LATE").length;
  const sheetAbsent = Object.values(attendanceSheet).filter((r) => r.status === "ABSENT").length;
  const sheetExcused = Object.values(attendanceSheet).filter((r) => r.status === "EXCUSED").length;
  const currentSheetRate = sheetTotal > 0 ? Math.round(((sheetPresent + sheetLate) / sheetTotal) * 1000) / 10 : 0;
  const draftSessionsCount = sessionsList.filter((s) => s.status === "DRAFT").length;

  const selectedSubjectObj = useMemo(
    () => subjects.find((s) => s.id === selectedSubjectId) || null,
    [subjects, selectedSubjectId]
  );

  const assignedFacultyName = useMemo(() => {
    const assignments = selectedSubjectObj?.teachingAssignments || [];
    if (assignments.length === 0) return null;
    const match = selectedDivisionId
      ? assignments.find((a) => a.division?.id === selectedDivisionId) || assignments[0]
      : assignments[0];
    return match?.staff?.fullName || null;
  }, [selectedSubjectObj, selectedDivisionId]);

  const filteredRosterStudents = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    return cohortStudents.filter((st) => {
      const status = attendanceSheet[st.studentId]?.status || "PRESENT";
      const matchesStatus = rosterStatusFilter === "ALL" || status === rosterStatusFilter;
      const matchesQuery =
        !q ||
        st.fullName.toLowerCase().includes(q) ||
        st.prn.toLowerCase().includes(q) ||
        st.rollNumber.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [cohortStudents, attendanceSheet, rosterSearch, rosterStatusFilter]);

  return (
    <div className="space-y-6 rpihm-reveal">
      {/* Top Header Card */}
      <div className="rpihm-card-tactile p-5 sm:p-6 space-y-5">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center space-x-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-[#1657D9] border border-blue-100 shrink-0">
              <Icon name="clipboard-check" className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl sm:text-[28px] font-extrabold text-slate-900 tracking-tight font-serif">
                  Attendance Operations
                </h1>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Live SQLite Ledger{selectedYearCode ? ` • AY ${selectedYearCode}` : ""}
                </span>
              </div>
              <p className="text-[14px] text-slate-600 mt-0.5">
                Session marking, ledger audit history, timetable coordination, and cohort attendance summaries.
              </p>
            </div>
          </div>

          {/* Quick Context Selectors */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-slate-50/90 p-3 rounded-xl border border-slate-200/80">
            <div>
              <label htmlFor="att-programme-select" className="block text-[12px] font-semibold text-slate-600 mb-1">
                Programme
              </label>
              <select
                id="att-programme-select"
                value={selectedProgrammeId}
                onChange={(e) => handleProgrammeChange(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 min-h-[38px] text-[13px] text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-[#1657D9]/25 focus:border-[#1657D9] cursor-pointer"
              >
                {programmes.map((p) => (
                  <option key={p.id} value={p.id}>{p.code} - {p.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="att-semester-select" className="block text-[12px] font-semibold text-slate-600 mb-1">
                Semester
              </label>
              <select
                id="att-semester-select"
                value={selectedSemesterId}
                onChange={(e) => handleSemesterChange(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 min-h-[38px] text-[13px] text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-[#1657D9]/25 focus:border-[#1657D9] cursor-pointer"
              >
                {semesters.map((s) => (
                  <option key={s.id} value={s.id}>Semester {s.semesterNumber} ({s.termType})</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="att-division-select" className="block text-[12px] font-semibold text-slate-600 mb-1">
                Division
              </label>
              <select
                id="att-division-select"
                value={selectedDivisionId}
                onChange={(e) => setSelectedDivisionId(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 min-h-[38px] text-[13px] text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-[#1657D9]/25 focus:border-[#1657D9] cursor-pointer"
              >
                <option value="">Cohort-Wide (All Divisions)</option>
                {divisions.map((d) => (
                  <option key={d.id} value={d.id}>{d.name} (Cap: {d.maxCapacity})</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Grounded Real-Time Overview Strip */}
        <div className="pt-4 border-t border-slate-200/80 grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <GlassSurface intensity="strong" refraction={false} fallbackMode="frosted" radius={12} className="p-3.5">
            <div className="text-[12px] font-semibold text-slate-600">Active Cohort Roster</div>
            <div className="text-2xl font-extrabold text-[#0B1528] mt-0.5 rpihm-tabular">{sheetTotal}</div>
            <div className="text-[12px] text-slate-500 mt-0.5">Enrolled in selected scope</div>
          </GlassSurface>

          <GlassSurface intensity="strong" refraction={false} fallbackMode="frosted" radius={12} className="p-3.5">
            <div className="text-[12px] font-semibold text-slate-600">Current Sheet Breakdown</div>
            <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-[12px] font-bold rpihm-tabular">
              <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">{sheetPresent} P</span>
              <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200">{sheetLate} L</span>
              <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200">{sheetAbsent} A</span>
              <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">{sheetExcused} E</span>
            </div>
          </GlassSurface>

          <GlassSurface intensity="strong" refraction={false} fallbackMode="frosted" radius={12} className="p-3.5">
            <div className="flex items-center justify-between text-[12px] font-semibold text-slate-600">
              <span>Current Sheet Rate</span>
              <span className="font-mono text-[#1657D9] rpihm-tabular">{currentSheetRate}%</span>
            </div>
            <div className="mt-2.5 h-2 w-full rounded-full bg-slate-200/80 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#1657D9] to-emerald-500 transition-all duration-300"
                style={{ width: `${currentSheetRate}%` }}
              />
            </div>
            <div className="text-[12px] text-slate-500 mt-1.5">{sheetPresent + sheetLate} of {sheetTotal} present/late</div>
          </GlassSurface>

          <GlassSurface intensity="strong" refraction={false} fallbackMode="frosted" radius={12} className="p-3.5">
            <div className="text-[12px] font-semibold text-slate-600">Ledger Sessions</div>
            <div className="text-2xl font-extrabold text-slate-900 mt-0.5 rpihm-tabular">
              {sessionsList.length}
            </div>
            <div className="text-[12px] mt-0.5">
              {draftSessionsCount > 0 ? (
                <span className="font-semibold text-amber-700">{draftSessionsCount} draft awaiting finalization</span>
              ) : (
                <span className="text-slate-500">
                  {summaryData?.attendanceRate !== null && summaryData?.attendanceRate !== undefined
                    ? `Cohort avg: ${summaryData.attendanceRate}%`
                    : "All recorded sessions finalized"}
                </span>
              )}
            </div>
          </GlassSurface>
        </div>
      </div>

      {/* Main Tab Switcher */}
      <div className="flex items-center gap-1.5 overflow-x-auto bg-white p-1.5 rounded-2xl border border-slate-200 shadow-2xs text-[13px] font-semibold">
        <button
          type="button"
          onClick={() => setActiveTab("mark")}
          className={`flex items-center space-x-2 px-4 py-2 rounded-xl whitespace-nowrap transition-all cursor-pointer ${
            activeTab === "mark"
              ? "bg-[#0B1528] text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          }`}
        >
          <Icon name="clipboard-check" className="h-4 w-4" />
          <span>Mark Class Attendance</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("ledger")}
          className={`flex items-center space-x-2 px-4 py-2 rounded-xl whitespace-nowrap transition-all cursor-pointer ${
            activeTab === "ledger"
              ? "bg-[#0B1528] text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          }`}
        >
          <Icon name="document-text" className="h-4 w-4" />
          <span>Ledger &amp; Sessions ({sessionsList.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("timetable")}
          className={`flex items-center space-x-2 px-4 py-2 rounded-xl whitespace-nowrap transition-all cursor-pointer ${
            activeTab === "timetable"
              ? "bg-[#0B1528] text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          }`}
        >
          <Icon name="calendar" className="h-4 w-4" />
          <span>Timetable ({timetableEntries.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("analytics")}
          className={`flex items-center space-x-2 px-4 py-2 rounded-xl whitespace-nowrap transition-all cursor-pointer ${
            activeTab === "analytics"
              ? "bg-[#0B1528] text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          }`}
        >
          <Icon name="chart-bar" className="h-4 w-4" />
          <span>Calculations &amp; Summaries</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("leave")}
          className={`flex items-center space-x-2 px-4 py-2 rounded-xl whitespace-nowrap transition-all cursor-pointer ${
            activeTab === "leave"
              ? "bg-[#0B1528] text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          }`}
        >
          <Icon name="calendar" className="h-4 w-4" />
          <span>Leave Requests ({pendingLeaveCount})</span>
        </button>
      </div>

      {/* Action Notification Banner */}
      {actionMessage && (
        <div
          className={`p-4 rounded-xl text-xs flex items-start space-x-3 border ${
            actionMessage.type === "success"
              ? "bg-emerald-50 text-emerald-900 border-emerald-200"
              : "bg-rose-50 text-rose-900 border-rose-200"
          }`}
        >
          <Icon
            name={actionMessage.type === "success" ? "check-circle" : "exclamation-circle"}
            className={`h-5 w-5 shrink-0 ${actionMessage.type === "success" ? "text-emerald-600" : "text-rose-600"}`}
          />
          <div>
            <span className="font-bold">{actionMessage.type === "success" ? "Operation Successful: " : "Operation Failed: "}</span>
            <span>{actionMessage.text}</span>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 1: MARK CLASS ATTENDANCE */}
      {/* ========================================================================= */}
      {activeTab === "mark" && (
        <div className="space-y-6">
          {/* Step 1: Class Session Parameters Bar */}
          <div className="rpihm-card-tactile p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#0B1528] text-white text-[12px] font-bold">
                  1
                </span>
                <h2 className="text-[16px] font-bold text-slate-900">Class Session Setup</h2>
              </div>
              <div className="text-[13px]">
                {assignedFacultyName ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 text-[#1657D9] border border-blue-100 font-semibold">
                    <Icon name="users" className="h-3.5 w-3.5" />
                    <span>Assigned Faculty: {assignedFacultyName}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 font-semibold">
                    No faculty assigned to selected subject
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label htmlFor="att-session-date" className="block text-[12px] font-semibold text-slate-700 mb-1">Academic Date</label>
                <input
                  id="att-session-date"
                  type="date"
                  value={sessionDate}
                  onChange={(e) => setSessionDate(e.target.value)}
                  className="rpihm-input-recessed px-3 py-2 min-h-[38px] text-[13px]"
                />
              </div>

              <div>
                <label htmlFor="att-subject-select" className="block text-[12px] font-semibold text-slate-700 mb-1">Subject / Course</label>
                <select
                  id="att-subject-select"
                  value={selectedSubjectId}
                  onChange={(e) => {
                    setSelectedSubjectId(e.target.value);
                    const sub = subjects.find((s) => s.id === e.target.value);
                    if (sub?.teachingAssignments && sub.teachingAssignments.length > 0) {
                      setNewEntryAssignmentId(sub.teachingAssignments[0].id);
                    }
                  }}
                  className="w-full px-3 py-2 min-h-[38px] text-[13px] rounded-xl border border-slate-200 bg-white text-slate-800 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#1657D9]/25 focus:border-[#1657D9] font-medium cursor-pointer"
                >
                  {subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.code} - {sub.title} ({sub.subjectType})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-slate-700 mb-1">Time Slot</label>
                <div className="flex items-center space-x-1">
                  <input
                    type="time"
                    aria-label="Session start time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="rpihm-input-recessed w-1/2 px-2 py-2 min-h-[38px] text-center font-mono text-[12px]"
                  />
                  <span className="text-slate-400">-</span>
                  <input
                    type="time"
                    aria-label="Session end time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="rpihm-input-recessed w-1/2 px-2 py-2 min-h-[38px] text-center font-mono text-[12px]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="att-session-type" className="block text-[12px] font-semibold text-slate-700 mb-1">Session Type</label>
                <select
                  id="att-session-type"
                  value={sessionType}
                  onChange={(e) => setSessionType(e.target.value)}
                  className="w-full px-3 py-2 min-h-[38px] text-[13px] rounded-xl border border-slate-200 bg-white text-slate-800 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#1657D9]/25 focus:border-[#1657D9] cursor-pointer"
                >
                  <option value="THEORY">Theory Lecture</option>
                  <option value="PRACTICAL_LAB">Laboratory / Kitchen Practical</option>
                  <option value="TUTORIAL">Academic Tutorial</option>
                </select>
              </div>

              <div>
                <label htmlFor="att-room-location" className="block text-[12px] font-semibold text-slate-700 mb-1">Facility / Room</label>
                <input
                  id="att-room-location"
                  type="text"
                  value={roomLocation}
                  onChange={(e) => setRoomLocation(e.target.value)}
                  placeholder="e.g. Basic Training Kitchen 1"
                  className="rpihm-input-recessed px-3 py-2 min-h-[38px] text-[13px]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="att-topic-covered" className="block text-[12px] font-semibold text-slate-700 mb-1">Topic Covered / Syllabus Milestone (Optional)</label>
              <input
                id="att-topic-covered"
                type="text"
                value={topicCovered}
                onChange={(e) => setTopicCovered(e.target.value)}
                placeholder="e.g. Unit 3: Classical Mother Sauces & Béchamel Practical Demonstration"
                className="rpihm-input-recessed px-3.5 py-2 min-h-[38px] text-[13px]"
              />
            </div>
          </div>

          {/* Step 2: Real Student Cohort Roster Sheet */}
          <div className="rpihm-card-tactile p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
              <div className="flex items-start gap-2.5">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#0B1528] text-white text-[12px] font-bold shrink-0 mt-0.5">
                  2
                </span>
                <div>
                  <h3 className="text-[16px] font-bold text-slate-900 flex flex-wrap items-center gap-2">
                    <span>Student Roster Marking</span>
                    <span className="px-2.5 py-0.5 rounded-full text-[12px] bg-blue-50 text-[#1657D9] border border-blue-100 font-bold rpihm-tabular">
                      {cohortStudents.length} Students
                    </span>
                  </h3>
                  <p className="text-[13px] text-slate-500 mt-0.5">
                    Enforced against relational semester &amp; division enrolment.
                  </p>
                </div>
              </div>

              {/* Quick Batch Controls & Sheet Summary */}
              <div className="flex flex-wrap items-center gap-2">
                <TactileButton
                  variant="secondary"
                  size="sm"
                  onClick={() => markAll("PRESENT")}
                  className="text-emerald-700 border-emerald-200"
                >
                  Mark All Present
                </TactileButton>
                <TactileButton
                  variant="secondary"
                  size="sm"
                  onClick={() => markAll("ABSENT")}
                  className="text-rose-700 border-rose-200"
                >
                  Mark All Absent
                </TactileButton>
              </div>
            </div>

            {/* Roster Search, Filter Pills & Status Legend */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-50/80 p-3 rounded-xl border border-slate-200/80">
              <div className="relative flex-1 max-w-md">
                <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                <input
                  id="att-roster-search"
                  type="text"
                  value={rosterSearch}
                  onChange={(e) => setRosterSearch(e.target.value)}
                  placeholder="Filter roster by name, roll no, or PRN..."
                  aria-label="Filter roster by name, roll number, or PRN"
                  className="rpihm-input-recessed pl-9 pr-8 py-2 min-h-[38px] text-[13px]"
                />
                {rosterSearch && (
                  <button
                    type="button"
                    onClick={() => setRosterSearch("")}
                    aria-label="Clear roster search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <Icon name="x-mark" className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
                {(["ALL", "PRESENT", "LATE", "ABSENT", "EXCUSED"] as const).map((stKey) => (
                  <button
                    key={stKey}
                    type="button"
                    onClick={() => setRosterStatusFilter(stKey)}
                    className={`px-2.5 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                      rosterStatusFilter === stKey
                        ? "bg-[#0B1528] text-white"
                        : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {stKey === "ALL" ? `All (${sheetTotal})` : stKey === "PRESENT" ? `Present (${sheetPresent})` : stKey === "LATE" ? `Late (${sheetLate})` : stKey === "ABSENT" ? `Absent (${sheetAbsent})` : `Excused (${sheetExcused})`}
                  </button>
                ))}
              </div>
            </div>

            {isLoadingCohort ? (
              <div className="py-12 text-center text-slate-500 text-[14px]">
                Loading cohort roster...
              </div>
            ) : cohortStudents.length === 0 ? (
              <div className="py-12 text-center text-slate-500 text-[14px]">
                No active students enrolled in the selected semester / division cohort.
              </div>
            ) : filteredRosterStudents.length === 0 ? (
              <div className="py-10 text-center text-slate-500 text-[14px] space-y-2">
                <p>No students match the current roster filter.</p>
                <TactileButton
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setRosterSearch("");
                    setRosterStatusFilter("ALL");
                  }}
                >
                  Reset Roster Filter
                </TactileButton>
              </div>
            ) : (
              <>
                {/* Desktop Roster Table (Solid & Readable 14px) */}
                <div className="hidden md:block rpihm-table-wrap rounded-xl border border-slate-200">
                  <table className="w-full text-left text-[14px]">
                    <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider text-[12px] border-b border-slate-200">
                      <tr>
                        <th scope="col" className="px-4 py-3">Roll / PRN</th>
                        <th scope="col" className="px-4 py-3">Student</th>
                        <th scope="col" className="px-4 py-3">Division</th>
                        <th scope="col" className="px-4 py-3 text-center">Attendance Status</th>
                        <th scope="col" className="px-4 py-3">Remarks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {filteredRosterStudents.map((st) => {
                        const curStatus = attendanceSheet[st.studentId]?.status || "PRESENT";
                        return (
                          <tr key={st.studentId} className="hover:bg-slate-50/80 transition-colors">
                            <td className="px-4 py-3 font-mono font-bold text-[13px] text-slate-800 rpihm-tabular">
                              <div>{st.rollNumber}</div>
                              <div className="text-[12px] text-slate-500 font-normal">PRN: {st.prn}</div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2.5">
                                <IdentityPhoto fullName={st.fullName} status="NONE" size="sm" />
                                <div>
                                  <div className="font-semibold text-[14px] text-slate-900">{st.fullName}</div>
                                  {st.currentAttendanceRate !== null && (
                                    <div className="text-[12px] text-slate-500 rpihm-tabular">
                                      Prior rate: <span className="font-semibold text-slate-700">{st.currentAttendanceRate}%</span>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <span className="px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[12px] font-medium">
                                {st.divisionName}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-center">
                              <div className="inline-flex items-center space-x-1 bg-slate-100 p-1 rounded-xl border border-slate-200/70" role="group" aria-label={`Mark attendance for ${st.fullName}`}>
                                {(["PRESENT", "LATE", "ABSENT", "EXCUSED"] as const).map((statusKey) => {
                                  const isSelected = curStatus === statusKey;
                                  const activeStyle =
                                    statusKey === "PRESENT"
                                      ? "bg-emerald-600 text-white shadow-2xs"
                                      : statusKey === "LATE"
                                      ? "bg-amber-500 text-white shadow-2xs"
                                      : statusKey === "ABSENT"
                                      ? "bg-[#D92534] text-white shadow-2xs"
                                      : "bg-[#1657D9] text-white shadow-2xs";
                                  const label =
                                    statusKey === "PRESENT"
                                      ? "Present"
                                      : statusKey === "LATE"
                                      ? "Late"
                                      : statusKey === "ABSENT"
                                      ? "Absent"
                                      : "Excused";
                                  return (
                                    <button
                                      key={statusKey}
                                      type="button"
                                      aria-pressed={isSelected}
                                      onClick={() => setStudentStatus(st.studentId, statusKey)}
                                      className={`px-3 py-1.5 text-[12px] font-bold rounded-lg transition-all active:translate-y-[0.5px] cursor-pointer ${
                                        isSelected ? activeStyle : "text-slate-600 hover:bg-slate-200/80"
                                      }`}
                                    >
                                      {label}
                                    </button>
                                  );
                                })}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <input
                                type="text"
                                placeholder="Optional remark..."
                                aria-label={`Remarks for ${st.fullName}`}
                                value={attendanceSheet[st.studentId]?.remarks || ""}
                                onChange={(e) => setStudentRemarks(st.studentId, e.target.value)}
                                className="rpihm-input-recessed px-2.5 py-1.5 min-h-[34px] text-[13px]"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Touch-Friendly Roster Cards (md:hidden — zero horizontal table scrolling) */}
                <div className="md:hidden space-y-3">
                  {filteredRosterStudents.map((st) => {
                    const curStatus = attendanceSheet[st.studentId]?.status || "PRESENT";
                    return (
                      <div key={st.studentId} className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3 shadow-2xs">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <IdentityPhoto fullName={st.fullName} status="NONE" size="sm" />
                            <div className="min-w-0">
                              <div className="font-bold text-[14px] text-slate-900 truncate">{st.fullName}</div>
                              <div className="text-[12px] font-mono text-slate-500 truncate rpihm-tabular">
                                {st.rollNumber} • {st.divisionName}
                              </div>
                            </div>
                          </div>
                          {st.currentAttendanceRate !== null && (
                            <span className="text-[12px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 shrink-0 rpihm-tabular">
                              {st.currentAttendanceRate}%
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2" role="group" aria-label={`Mark attendance for ${st.fullName}`}>
                          {(["PRESENT", "LATE", "ABSENT", "EXCUSED"] as const).map((statusKey) => {
                            const isSelected = curStatus === statusKey;
                            const activeStyle =
                              statusKey === "PRESENT"
                                ? "bg-emerald-600 text-white border-emerald-700"
                                : statusKey === "LATE"
                                ? "bg-amber-500 text-white border-amber-600"
                                : statusKey === "ABSENT"
                                ? "bg-[#D92534] text-white border-red-800"
                                : "bg-[#1657D9] text-white border-blue-800";
                            const label =
                              statusKey === "PRESENT"
                                ? "Present"
                                : statusKey === "LATE"
                                ? "Late"
                                : statusKey === "ABSENT"
                                ? "Absent"
                                : "Excused";
                            return (
                              <button
                                key={statusKey}
                                type="button"
                                aria-pressed={isSelected}
                                onClick={() => setStudentStatus(st.studentId, statusKey)}
                                className={`min-h-[40px] rounded-xl text-[13px] font-bold border transition-all active:translate-y-[0.5px] cursor-pointer ${
                                  isSelected
                                    ? activeStyle
                                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                                }`}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>

                        <input
                          type="text"
                          placeholder="Optional remark..."
                          aria-label={`Remarks for ${st.fullName}`}
                          value={attendanceSheet[st.studentId]?.remarks || ""}
                          onChange={(e) => setStudentRemarks(st.studentId, e.target.value)}
                          className="rpihm-input-recessed px-3 py-2 min-h-[38px] text-[13px]"
                        />
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* Bottom Actions */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
              <div className="text-[13px] text-slate-600 rpihm-tabular">
                Calculated Session Attendance: <span className="font-bold text-slate-900">{currentSheetRate}%</span> ({sheetPresent + sheetLate} of {sheetTotal} present/late)
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <TactileButton
                  variant="secondary"
                  size="md"
                  disabled={isPending || isLoadingCohort || cohortStudents.length === 0 || !selectedSubjectId}
                  onClick={() => handleSaveAttendance("DRAFT")}
                >
                  Save as Draft
                </TactileButton>
                <TactileButton
                  variant="primary"
                  size="md"
                  disabled={isPending || isLoadingCohort || cohortStudents.length === 0 || !selectedSubjectId}
                  onClick={() => handleSaveAttendance("FINALIZED")}
                >
                  {isPending ? "Recording..." : "Finalize Attendance Ledger"}
                </TactileButton>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: ATTENDANCE LEDGER & SESSION AUDIT */}
      {/* ========================================================================= */}
      {activeTab === "ledger" && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Institutional Attendance Ledger</h2>
                <p className="text-xs text-slate-500">
                  Conducted sessions recorded in SQLite with cryptographic audit logs and modification history.
                </p>
              </div>
            </div>

            {sessionsList.length === 0 ? (
              <div className="py-12 text-center text-slate-500 text-[14px]">
                No recorded attendance sessions found for this cohort. Mark attendance in the first tab to begin the ledger.
              </div>
            ) : (
              <>
                <div className="hidden md:block rpihm-table-wrap rounded-xl border border-slate-200">
                  <table className="w-full text-left text-[14px]">
                    <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider text-[12px] border-b border-slate-200">
                      <tr>
                        <th scope="col" className="px-4 py-3">Date &amp; Time</th>
                        <th scope="col" className="px-4 py-3">Subject &amp; Type</th>
                        <th scope="col" className="px-4 py-3">Cohort</th>
                        <th scope="col" className="px-4 py-3">Faculty Member</th>
                        <th scope="col" className="px-4 py-3 text-center">Attendance Stats</th>
                        <th scope="col" className="px-4 py-3 text-center">Ledger Status</th>
                        <th scope="col" className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {sessionsList.map((ses) => (
                        <tr key={ses.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="px-4 py-3 font-mono text-[13px] text-slate-800 rpihm-tabular">
                            <div className="font-bold">{new Date(ses.sessionDate).toISOString().split("T")[0]}</div>
                            <div className="text-[12px] text-slate-500">{ses.startTime} - {ses.endTime}</div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-[14px] text-slate-900">{ses.subjectTitle}</div>
                            <div className="text-[12px] text-slate-500 font-mono">{ses.subjectCode} • {ses.sessionType}</div>
                          </td>
                          <td className="px-4 py-3 text-[13px] text-slate-700">
                            <div>{ses.programmeCode} • Sem {ses.semesterNumber}</div>
                            <div className="text-[12px] text-slate-500">{ses.divisionName}</div>
                          </td>
                          <td className="px-4 py-3 text-[13px] text-slate-800 font-medium">
                            {ses.facultyName}
                          </td>
                          <td className="px-4 py-3 text-center rpihm-tabular">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[12px] font-bold bg-blue-50 text-[#1657D9]">
                              {ses.counts.present + ses.counts.late} / {ses.counts.total} ({ses.counts.attendanceRate}%)
                            </span>
                          </td>
                          <td className="px-4 py-3 text-center">
                            {ses.status === "FINALIZED" ? (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                Finalized
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                Draft
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right space-x-2">
                            <TactileButton
                              variant="secondary"
                              size="sm"
                              onClick={() => handleInspectSession(ses.id)}
                              className="text-[#1657D9] border-blue-200"
                            >
                              Inspect Audit Sheet
                            </TactileButton>
                            {ses.status === "DRAFT" && (
                              <TactileButton
                                variant="secondary"
                                size="sm"
                                onClick={() => handleFinalizeExistingSession(ses.id)}
                                className="text-emerald-700 border-emerald-200"
                              >
                                Finalize
                              </TactileButton>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Ledger Cards (md:hidden) */}
                <div className="md:hidden space-y-3">
                  {sessionsList.map((ses) => (
                    <div key={ses.id} className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5 shadow-2xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[14px] font-bold text-slate-900 truncate">{ses.subjectTitle}</div>
                          <div className="text-[12px] font-mono text-slate-500 rpihm-tabular">
                            {new Date(ses.sessionDate).toISOString().split("T")[0]} • {ses.startTime}-{ses.endTime}
                          </div>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[12px] font-semibold border shrink-0 ${
                          ses.status === "FINALIZED"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-amber-50 text-amber-800 border-amber-200"
                        }`}>
                          {ses.status === "FINALIZED" ? "Finalized" : "Draft"}
                        </span>
                      </div>
                      <div className="text-[13px] text-slate-600">
                        {ses.facultyName} • {ses.programmeCode} Sem {ses.semesterNumber} ({ses.divisionName})
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-[12px] font-bold px-2.5 py-0.5 rounded-md bg-blue-50 text-[#1657D9] rpihm-tabular">
                          {ses.counts.present + ses.counts.late} / {ses.counts.total} ({ses.counts.attendanceRate}%)
                        </span>
                        <div className="flex items-center gap-2">
                          <TactileButton variant="secondary" size="sm" onClick={() => handleInspectSession(ses.id)}>
                            Audit Sheet
                          </TactileButton>
                          {ses.status === "DRAFT" && (
                            <TactileButton variant="primary" size="sm" onClick={() => handleFinalizeExistingSession(ses.id)}>
                              Finalize
                            </TactileButton>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Detailed Audit Modal / Inspector */}
          {selectedSessionAudit && (
            <div className="rounded-2xl border border-slate-300 bg-white p-6 shadow-md space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                    <span>Attendance Session Audit Dossier</span>
                    <span className="text-xs font-mono font-normal text-slate-400">({selectedSessionAudit.id})</span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    Recorded by <span className="font-bold text-slate-800">{selectedSessionAudit.recordedBy.fullName}</span> ({selectedSessionAudit.recordedBy.role}) on {new Date(selectedSessionAudit.createdAt).toLocaleString()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSessionAudit(null)}
                  className="px-3 py-1 text-xs font-bold text-slate-500 hover:text-slate-800 rounded-lg border border-slate-200"
                >
                  Close Dossier
                </button>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider text-[11px] border-b border-slate-200">
                    <tr>
                      <th scope="col" className="px-4 py-3">Student Roll / PRN</th>
                      <th scope="col" className="px-4 py-3">Name</th>
                      <th scope="col" className="px-4 py-3">Status</th>
                      <th scope="col" className="px-4 py-3">Remarks</th>
                      <th scope="col" className="px-4 py-3">Audit Trail</th>
                      <th scope="col" className="px-4 py-3 text-right">Correction</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedSessionAudit.attendanceRecords.map((rec) => (
                      <tr key={rec.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-mono font-bold text-slate-800">
                          {rec.student.rollNumber}
                          <div className="text-[10px] text-slate-400 font-normal">PRN: {rec.student.prn}</div>
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-slate-900">
                          {rec.student.fullName}
                        </td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              rec.status === "PRESENT"
                                ? "bg-emerald-100 text-emerald-800"
                                : rec.status === "LATE"
                                ? "bg-amber-100 text-amber-800"
                                : rec.status === "ABSENT"
                                ? "bg-rose-100 text-rose-800"
                                : "bg-blue-100 text-blue-800"
                            }`}
                          >
                            {rec.status}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">
                          {rec.remarks || "—"}
                        </td>
                        <td className="px-4 py-2.5 text-[10px] text-slate-400">
                          {rec.amendedAt ? (
                            <div>
                              Amended by {rec.amendedBy?.fullName || "Admin"} on {new Date(rec.amendedAt).toLocaleDateString()}
                            </div>
                          ) : (
                            <div>Marked at {new Date(rec.markedAt).toLocaleTimeString()}</div>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setRecordToAmend(rec);
                              setAmendStatus(rec.status);
                              setAmendRemarks(rec.remarks || "");
                              setAmendModalOpen(true);
                            }}
                            className="px-2 py-1 text-[11px] font-bold text-[#1657D9] hover:bg-blue-50 rounded-lg border border-blue-200"
                          >
                            Amend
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

      {/* ========================================================================= */}
      {/* TAB 3: TIMETABLE & SCHEDULING MATRIX */}
      {/* ========================================================================= */}
      {activeTab === "timetable" && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Weekly Academic Timetable Schedule</h2>
                <p className="text-xs text-slate-500">
                  Official clash-free lecture and laboratory timetable. Validates faculty, room, and cohort schedules.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setNewEntryError(null);
                    setShowAddTimetableModal(true);
                  }}
                  className="flex items-center space-x-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-[#1657D9] text-white hover:bg-[#1246B0] shadow-xs cursor-pointer"
                >
                  <Icon name="calendar" className="h-4 w-4" />
                  <span>Add Timetable Slot</span>
                </button>
              </div>
            </div>

            {/* Timetable View Toggle & Workload Engine Button */}
            <TimetableViewToggle
              viewMode={timetableViewMode}
              onViewModeChange={setTimetableViewMode}
              filteredCount={
                timetableEntries.filter((t) => {
                  if (timetableDayFilter !== "ALL" && t.dayOfWeek !== timetableDayFilter) return false;
                  if (timetableFacultyFilter !== "ALL" && t.teachingAssignment?.staffId !== timetableFacultyFilter) return false;
                  return true;
                }).length
              }
              totalCount={timetableEntries.length}
              showWorkloadPanel={showFacultyWorkloadPanel}
              onToggleWorkloadPanel={() => setShowFacultyWorkloadPanel((prev) => !prev)}
            />

            {/* Collapsible Faculty Workload Panel */}
            {showFacultyWorkloadPanel && (
              <FacultyWorkloadPanel semesterId={selectedSemesterId} />
            )}

            {/* Timetable Sub-filters: Day & Faculty */}
            <div className="flex flex-wrap items-center gap-3 pt-1 pb-2 border-b border-slate-100 text-xs">
              <div className="flex items-center space-x-1.5">
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Day Filter:</span>
                <select
                  value={timetableDayFilter}
                  onChange={(e) => setTimetableDayFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-slate-800 font-medium text-xs focus:ring-1 focus:ring-[#1657D9]"
                >
                  <option value="ALL">All Academic Days (Mon-Sat)</option>
                  {["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"].map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center space-x-1.5">
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Faculty Filter:</span>
                <select
                  value={timetableFacultyFilter}
                  onChange={(e) => setTimetableFacultyFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-slate-800 font-medium text-xs focus:ring-1 focus:ring-[#1657D9]"
                >
                  <option value="ALL">All Instructors ({timetableEntries.length} slots)</option>
                  {Array.from(
                    new Map(
                      timetableEntries
                        .filter((e) => e.teachingAssignment?.staffId && e.teachingAssignment?.staff?.fullName)
                        .map((e) => [e.teachingAssignment!.staffId!, e.teachingAssignment!.staff!.fullName])
                    ).entries()
                  ).map(([staffId, fullName]) => (
                    <option key={staffId} value={staffId}>{fullName}</option>
                  ))}
                </select>
              </div>

              {(timetableDayFilter !== "ALL" || timetableFacultyFilter !== "ALL") && (
                <button
                  type="button"
                  onClick={() => {
                    setTimetableDayFilter("ALL");
                    setTimetableFacultyFilter("ALL");
                  }}
                  className="text-xs text-[#1657D9] font-medium hover:underline"
                >
                  Reset filters
                </button>
              )}
            </div>

            {/* Timetable Presentation: Matrix Grid vs Card List */}
            {timetableViewMode === "grid" ? (
              <TimetableMatrixGrid
                entries={timetableEntries}
                onSelectEntry={handleOpenEditModal}
                onCancelEntry={handleCancelTimetableEntry}
                dayFilter={timetableDayFilter}
                facultyFilter={timetableFacultyFilter}
              />
            ) : (
              /* Weekly Schedule Days Cards (List View) */
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
              {["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"]
                .filter((day) => timetableDayFilter === "ALL" || timetableDayFilter === day)
                .map((day) => {
                  const dayEntries = timetableEntries.filter((t) => {
                    if (t.dayOfWeek !== day) return false;
                    if (timetableFacultyFilter !== "ALL" && t.teachingAssignment?.staffId !== timetableFacultyFilter) return false;
                    return true;
                  });
                  return (
                    <div key={day} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                      <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                        <span className="text-xs font-bold text-slate-800 tracking-wide">{day}</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white text-slate-600 border border-slate-200">
                          {dayEntries.length} Classes
                        </span>
                      </div>

                      {dayEntries.length === 0 ? (
                        <div className="py-6 text-center text-slate-400 text-[11px]">
                          No scheduled sessions
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {dayEntries.map((ent) => (
                            <div
                              key={ent.id}
                              className="rounded-lg border border-slate-200 bg-white p-3 shadow-2xs hover:border-[#1657D9]/40 transition-all space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-blue-50 text-[#1657D9]">
                                    {ent.startTime} - {ent.endTime}
                                  </span>
                                  <h4 className="text-xs font-bold text-slate-900 mt-1">
                                    {ent.subject.title}
                                  </h4>
                                  <div className="text-[10px] text-slate-500 font-mono">
                                    {ent.subject.code} • {ent.sessionType}
                                  </div>
                                </div>
                                <div className="flex items-center space-x-1">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditModal(ent)}
                                    title="Edit timetable slot"
                                    className="text-slate-400 hover:text-[#1657D9] p-1 rounded hover:bg-slate-50 cursor-pointer"
                                  >
                                    <Icon name="pencil" className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleCancelTimetableEntry(ent.id)}
                                    title="Cancel or delete timetable slot"
                                    className="text-slate-400 hover:text-rose-600 p-1 rounded hover:bg-slate-50 cursor-pointer"
                                  >
                                    <Icon name="x-mark" className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>

                              <div className="text-[11px] text-slate-600 space-y-0.5 pt-1 border-t border-slate-100">
                                <div className="flex items-center space-x-1">
                                  <span className="text-slate-400 text-[10px]">Faculty:</span>
                                  <span className="font-medium text-slate-800">{ent.teachingAssignment?.staff?.fullName || "Assigned"}</span>
                                </div>
                                {ent.room && (
                                  <div className="flex items-center space-x-1">
                                    <span className="text-slate-400 text-[10px]">Room:</span>
                                    <span className="font-medium text-slate-700">{ent.room}</span>
                                  </div>
                                )}
                                <div className="flex items-center space-x-1">
                                  <span className="text-slate-400 text-[10px]">Cohort:</span>
                                  <span className="font-medium text-slate-700">{ent.division?.name || "Cohort-Wide"}</span>
                                </div>
                              </div>

                              {/* Direct launch into attendance */}
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedSubjectId(ent.subjectId);
                                  setStartTime(ent.startTime);
                                  setEndTime(ent.endTime);
                                  setSessionType(ent.sessionType);
                                  if (ent.room) setRoomLocation(ent.room);
                                  setActiveTab("mark");
                                }}
                                className="w-full mt-1 px-2 py-1 text-[11px] font-bold text-center text-[#1657D9] hover:bg-blue-50 rounded-lg border border-blue-200 transition-colors"
                              >
                                Launch Attendance Sheet
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: CALCULATIONS & SUMMARIES */}
      {/* ========================================================================= */}
      {activeTab === "analytics" && (
        <div className="space-y-6">
          {/* Institutional Policy & Formula Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
            <div className="flex items-center space-x-2">
              <div className="p-1.5 rounded-lg bg-blue-50 text-[#1657D9]">
                <Icon name="chart-bar" className="h-5 w-5" />
              </div>
              <h2 className="text-sm font-bold text-slate-900">Attendance Rate Calculation Methodology &amp; Policy</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs pt-2">
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
                <h4 className="font-bold text-slate-900 mb-1">Numerator Definition</h4>
                <p className="text-slate-600">
                  Sum of verified <span className="font-semibold text-emerald-700">PRESENT (1.0)</span> and <span className="font-semibold text-amber-700">LATE (1.0)</span> marks attended by the student.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
                <h4 className="font-bold text-slate-900 mb-1">Denominator Definition</h4>
                <p className="text-slate-600">
                  Total recorded, eligible sessions conducted for the student&apos;s enrolled cohort. Cancelled sessions and unconducted timetable slots are completely excluded.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
                <h4 className="font-bold text-slate-900 mb-1">Institutional Restraint</h4>
                <p className="text-slate-600">
                  Missing records are never assumed to be absences. CampusOS does not automatically trigger examination debarment without authorized University of Mumbai directives.
                </p>
              </div>
            </div>
          </div>

          {/* Real Metrics Summary */}
          {summaryData && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="p-5 rounded-2xl border border-slate-200 bg-white shadow-xs">
                <span className="text-xs text-slate-500 font-medium">Total Conducted Sessions</span>
                <div className="text-2xl font-bold text-slate-900 mt-1">{summaryData.totalConductedSessions}</div>
                <span className="text-[10px] text-slate-400">Finalized sessions only</span>
              </div>

              <div className="p-5 rounded-2xl border border-slate-200 bg-white shadow-xs">
                <span className="text-xs text-slate-500 font-medium">Total Attendance Marks</span>
                <div className="text-2xl font-bold text-slate-900 mt-1">{summaryData.totalRecords}</div>
                <span className="text-[10px] text-slate-400">Recorded in SQLite ledger</span>
              </div>

              <div className="p-5 rounded-2xl border border-slate-200 bg-white shadow-xs">
                <span className="text-xs text-slate-500 font-medium">Cohort Average Rate</span>
                <div className="text-2xl font-bold text-[#1657D9] mt-1">
                  {summaryData.attendanceRate !== null ? `${summaryData.attendanceRate}%` : "—"}
                </div>
                <span className={`text-[10px] font-medium ${summaryData.attendanceRate !== null ? "text-emerald-600" : "text-slate-400"}`}>
                  {summaryData.attendanceRate !== null ? "Eligible attendance ratio" : "No sessions recorded"}
                </span>
              </div>

              <div className="p-5 rounded-2xl border border-slate-200 bg-white shadow-xs">
                <span className="text-xs text-slate-500 font-medium">Absentee Marks</span>
                <div className="text-2xl font-bold text-rose-600 mt-1">{summaryData.absentCount}</div>
                <span className="text-[10px] text-slate-400">Unexcused class absences</span>
              </div>
            </div>
          )}

          {/* Course & Subject Attendance Breakdown */}
          {summaryData && summaryData.subjectBreakdown && summaryData.subjectBreakdown.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Course &amp; Subject Attendance Breakdown</h3>
              <p className="text-xs text-slate-500">
                Independent subject metrics calculated without double-counting.
              </p>
              <div className="rpihm-table-wrap rounded-xl border border-slate-200">
                <table className="w-full text-left text-[14px]">
                  <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider text-[12px] border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3">Subject / Course</th>
                      <th className="px-4 py-3 text-center">Conducted</th>
                      <th className="px-4 py-3 text-center">Present</th>
                      <th className="px-4 py-3 text-center">Late</th>
                      <th className="px-4 py-3 text-center">Absent</th>
                      <th className="px-4 py-3 text-center">Excused</th>
                      <th className="px-4 py-3 text-right">Attendance Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {summaryData.subjectBreakdown.map((sb) => (
                      <tr key={sb.subjectId} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3">
                          <span className="font-mono font-bold text-[#1657D9] text-[13px]">{sb.subjectCode}</span>
                          <span className="text-slate-800 ml-2 font-medium text-[14px]">{sb.subjectTitle}</span>
                        </td>
                        <td className="px-4 py-3 text-center font-bold text-slate-800 rpihm-tabular">{sb.conductedSessions}</td>
                        <td className="px-4 py-3 text-center text-emerald-700 font-semibold rpihm-tabular">{sb.presentCount}</td>
                        <td className="px-4 py-3 text-center text-amber-700 font-semibold rpihm-tabular">{sb.lateCount}</td>
                        <td className="px-4 py-3 text-center text-rose-700 font-semibold rpihm-tabular">{sb.absentCount}</td>
                        <td className="px-4 py-3 text-center text-blue-700 font-semibold rpihm-tabular">{sb.excusedCount}</td>
                        <td className="px-4 py-3 text-right rpihm-tabular">
                          {sb.attendanceRate !== null ? (
                            <div className="inline-flex items-center gap-2">
                              <div className="w-16 h-1.5 rounded-full bg-slate-100 overflow-hidden hidden sm:block">
                                <div
                                  className="h-full rounded-full bg-[#1657D9]"
                                  style={{ width: `${sb.attendanceRate}%` }}
                                />
                              </div>
                              <span className="font-mono font-bold text-slate-900">{sb.attendanceRate}%</span>
                            </div>
                          ) : (
                            <span className="font-mono text-slate-400">—</span>
                          )}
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

      {/* ========================================================================= */}
      {/* MODAL: ADD TIMETABLE SLOT */}
      {/* ========================================================================= */}
      {showAddTimetableModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Provision Timetable Slot</h3>
              <button
                type="button"
                onClick={() => setShowAddTimetableModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <Icon name="x-mark" className="h-4 w-4" />
              </button>
            </div>

            {newEntryError && (
              <div className="p-3 rounded-xl bg-rose-50 text-rose-900 border border-rose-200 text-xs">
                <span className="font-bold">Schedule Conflict / Error: </span>
                <span>{newEntryError}</span>
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Subject</label>
                <select
                  value={selectedSubjectId}
                  onChange={(e) => {
                    setSelectedSubjectId(e.target.value);
                    const sub = subjects.find((s) => s.id === e.target.value);
                    if (sub?.teachingAssignments && sub.teachingAssignments.length > 0) {
                      setNewEntryAssignmentId(sub.teachingAssignments[0].id);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                >
                  {subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>{sub.code} - {sub.title}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Teaching Assignment (Faculty &amp; Division)</label>
                <select
                  value={newEntryAssignmentId}
                  onChange={(e) => setNewEntryAssignmentId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                >
                  <option value="">Select faculty assignment...</option>
                  {subjects.find((s) => s.id === selectedSubjectId)?.teachingAssignments?.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.staff?.fullName} ({a.division?.name || "Cohort-Wide"}) • {a.weeklyHours} hrs/wk
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Academic Day</label>
                  <select
                    value={newEntryDay}
                    onChange={(e) => setNewEntryDay(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                  >
                    {["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"].map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Room / Facility</label>
                  <input
                    type="text"
                    list="timetable-room-suggestions"
                    value={newEntryRoom}
                    onChange={(e) => setNewEntryRoom(e.target.value)}
                    placeholder="e.g. Basic Training Kitchen 1, Room 302"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                  />
                  <datalist id="timetable-room-suggestions">
                    {groundedRoomSuggestions.map((room) => (
                      <option key={room} value={room} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Start Time</label>
                  <input
                    type="time"
                    value={newEntryStart}
                    onChange={(e) => setNewEntryStart(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-mono text-center"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">End Time</label>
                  <input
                    type="time"
                    value={newEntryEnd}
                    onChange={(e) => setNewEntryEnd(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-mono text-center"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowAddTimetableModal(false)}
                className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleCreateTimetableEntry}
                className="px-5 py-2 text-xs font-bold rounded-xl bg-[#1657D9] text-white hover:bg-[#1246B0] shadow-xs disabled:opacity-50"
              >
                {isPending ? "Validating Overlaps..." : "Save Timetable Slot"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: EDIT TIMETABLE SLOT */}
      {/* ========================================================================= */}
      {showEditTimetableModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Edit Timetable Allocation</h3>
              <button
                type="button"
                onClick={() => setShowEditTimetableModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <Icon name="x-mark" className="h-4 w-4" />
              </button>
            </div>

            {editEntryError && (
              <div className="p-3 rounded-xl bg-rose-50 text-rose-900 border border-rose-200 text-xs">
                <span className="font-bold">Schedule Conflict / Error: </span>
                <span>{editEntryError}</span>
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Academic Day</label>
                  <select
                    value={editDay}
                    onChange={(e) => setEditDay(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                  >
                    {["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"].map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Session Type</label>
                  <select
                    value={editSessionType}
                    onChange={(e) => setEditSessionType(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                  >
                    <option value="THEORY">THEORY (Classroom Lecture)</option>
                    <option value="PRACTICAL_LAB">PRACTICAL_LAB (Kitchen / Practical Lab)</option>
                    <option value="TUTORIAL">TUTORIAL (Small Group Mentoring)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Start Time</label>
                  <input
                    type="time"
                    value={editStart}
                    onChange={(e) => setEditStart(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-mono text-center"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">End Time</label>
                  <input
                    type="time"
                    value={editEnd}
                    onChange={(e) => setEditEnd(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-mono text-center"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Room / Facility Location</label>
                <input
                  type="text"
                  list="timetable-room-suggestions"
                  value={editRoom}
                  onChange={(e) => setEditRoom(e.target.value)}
                  placeholder="e.g. Basic Training Kitchen 1, Room 302"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                />
              </div>
            </div>

            <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowEditTimetableModal(false)}
                className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleUpdateTimetableEntry}
                className="px-5 py-2 text-xs font-bold rounded-xl bg-[#1657D9] text-white hover:bg-[#1246B0] shadow-xs disabled:opacity-50"
              >
                {isPending ? "Validating Conflicts..." : "Commit Slot Changes"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: AMEND ATTENDANCE RECORD */}
      {/* ========================================================================= */}
      {amendModalOpen && recordToAmend && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Amend Attendance Ledger Entry</h3>
              <button
                type="button"
                onClick={() => setAmendModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <Icon name="x-mark" className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="font-bold text-slate-900">{recordToAmend.student.fullName}</div>
                <div className="text-slate-500 font-mono">Roll: {recordToAmend.student.rollNumber} • PRN: {recordToAmend.student.prn}</div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">New Status</label>
                <select
                  value={amendStatus}
                  onChange={(e) => setAmendStatus(e.target.value as "PRESENT" | "ABSENT" | "LATE" | "EXCUSED")}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                >
                  <option value="PRESENT">PRESENT (Attended)</option>
                  <option value="LATE">LATE (Attended with Late Arrival)</option>
                  <option value="ABSENT">ABSENT (Unexcused)</option>
                  <option value="EXCUSED">EXCUSED (Medical / Official Representation)</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Administrative Justification / Remarks</label>
                <textarea
                  value={amendRemarks}
                  onChange={(e) => setAmendRemarks(e.target.value)}
                  placeholder="Enter official justification for audit trail (e.g. Verified Medical Certificate ref: MC-2026-99)..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 h-20"
                />
              </div>
            </div>

            <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setAmendModalOpen(false)}
                className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleAmendRecordSubmit}
                className="px-5 py-2 text-xs font-bold rounded-xl bg-[#1657D9] text-white hover:bg-[#1246B0] shadow-xs disabled:opacity-50"
              >
                Commit Amendment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: PERSISTENT STUDENT & FACULTY LEAVE MANAGEMENT */}
      {activeTab === "leave" && (
        <LeaveManagementPanel onChanged={refreshPendingLeaveCount} />
      )}
    </div>
  );
};
