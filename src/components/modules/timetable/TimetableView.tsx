"use client";

import React, { useState, useEffect, useMemo, useTransition } from "react";
import { Icon } from "@/components/common/Icon";
import { IdentityPhoto } from "@/components/common/IdentityPhoto";
import { TactileButton } from "@/components/ui/tactile";
import { GlassSurface } from "@/components/ui/glass";
import { useAcademicYear } from "@/components/layout/AcademicYearContext";
import { FacultyWorkloadPanel } from "@/components/modules/attendance/FacultyWorkloadPanel";
import {
  TimetableCardItem,
  computeGridTimeBounds,
  computeDaySlotLayout,
  extractGroundedRoomSuggestions,
  formatMinutesToTime,
} from "@/components/modules/attendance/timetableLayout";
import {
  ACADEMIC_DAYS,
  AcademicDay,
  DAY_FULL_LABELS,
  DAY_SHORT_LABELS,
  formatDurationLabel,
  getSubjectColorTheme,
  getTodayAcademicDay,
  getWeekDates,
} from "./timetableColors";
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

interface ProgrammeOption {
  id: string;
  code: string;
  name: string;
  semesters: Array<{ id: string; semesterNumber: number; termType: string }>;
}

interface DivisionOption {
  id: string;
  name: string;
  capacity: number;
}

interface TeachingAssignmentOption {
  id: string;
  staffId: string;
  divisionId: string | null;
  weeklyHours: number;
  staff: { id: string; fullName: string; staffCode?: string; designation?: string };
  division: { id: string; name: string } | null;
}

interface SubjectOption {
  id: string;
  code: string;
  title: string;
  teachingAssignments: TeachingAssignmentOption[];
}

type TimetablePerspective = "weekly" | "faculty" | "rooms" | "workload";

const SESSION_TYPE_LABELS: Record<string, string> = {
  THEORY: "Theory Lecture",
  PRACTICAL_LAB: "Practical / Lab",
  TUTORIAL: "Tutorial",
};

type ProgrammeDetailsPayload = {
  semesters?: Array<{
    id: string;
    semesterNumber: number;
    termType: string;
    divisions?: Array<{ id: string; name: string; maxCapacity?: number; capacity?: number }>;
  }>;
  divisions?: DivisionOption[];
};

function extractSemesterDivisions(pd: ProgrammeDetailsPayload, semesterId?: string): DivisionOption[] {
  const sems = pd.semesters || [];
  const targetSem = semesterId ? sems.find((s) => s.id === semesterId) : sems[0];
  if (targetSem?.divisions?.length) {
    return targetSem.divisions.map((d) => ({
      id: d.id,
      name: d.name,
      capacity: d.capacity ?? d.maxCapacity ?? 0,
    }));
  }
  return pd.divisions || [];
}

export const TimetableView: React.FC = () => {
  const { selectedYear, selectedYearCode } = useAcademicYear();
  const [isPending, startTransition] = useTransition();

  // Master academic hierarchy selectors
  const [programmes, setProgrammes] = useState<ProgrammeOption[]>([]);
  const [selectedProgrammeId, setSelectedProgrammeId] = useState<string>("");
  const [semesters, setSemesters] = useState<Array<{ id: string; semesterNumber: number; termType: string }>>([]);
  const [selectedSemesterId, setSelectedSemesterId] = useState<string>("");
  const [divisions, setDivisions] = useState<DivisionOption[]>([]);
  const [selectedDivisionId, setSelectedDivisionId] = useState<string>("ALL");
  const [subjects, setSubjects] = useState<SubjectOption[]>([]);

  // Perspective & planning filters
  const [perspective, setPerspective] = useState<TimetablePerspective>("weekly");
  const [weekOffset, setWeekOffset] = useState<number>(0);
  const [dayFilter, setDayFilter] = useState<string>("ALL");
  const [facultyFilter, setFacultyFilter] = useState<string>("ALL");
  const [roomFilter, setRoomFilter] = useState<string>("ALL");
  const [mobileDay, setMobileDay] = useState<AcademicDay>(() => getTodayAcademicDay());

  // Loaded timetable data & UI status
  const [entries, setEntries] = useState<TimetableCardItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshTick, setRefreshTick] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Selected session detail drawer/panel & simultaneous-class chooser
  const [selectedEntry, setSelectedEntry] = useState<TimetableCardItem | null>(null);
  const [slotChoices, setSlotChoices] = useState<TimetableCardItem[] | null>(null);

  // Create & Edit slot modal state
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [addSubjectId, setAddSubjectId] = useState<string>("");
  const [addAssignmentId, setAddAssignmentId] = useState<string>("");
  const [addDay, setAddDay] = useState<string>("MONDAY");
  const [addStart, setAddStart] = useState<string>("09:00");
  const [addEnd, setAddEnd] = useState<string>("10:00");
  const [addRoom, setAddRoom] = useState<string>("");
  const [addSessionType, setAddSessionType] = useState<string>("THEORY");
  const [addError, setAddError] = useState<string | null>(null);

  const [editingEntry, setEditingEntry] = useState<TimetableCardItem | null>(null);
  const [editDay, setEditDay] = useState<string>("MONDAY");
  const [editStart, setEditStart] = useState<string>("09:00");
  const [editEnd, setEditEnd] = useState<string>("10:00");
  const [editRoom, setEditRoom] = useState<string>("");
  const [editSessionType, setEditSessionType] = useState<string>("THEORY");
  const [editError, setEditError] = useState<string | null>(null);

  const todayDay = useMemo(() => getTodayAcademicDay(), []);
  const weekInfo = useMemo(() => getWeekDates(weekOffset), [weekOffset]);

  // 1. Load programmes on mount
  useEffect(() => {
    let active = true;
    async function loadProgrammes() {
      const res = await getProgrammesAction();
      if (!active) return;
      if (res.success && Array.isArray(res.data)) {
        const list = res.data as unknown as ProgrammeOption[];
        setProgrammes(list);
        if (list.length > 0) {
          const first = list[0];
          setSelectedProgrammeId(first.id);
          const detRes = await getProgrammeDetailsAction(first.id);
          if (!active) return;
          if (detRes.success && detRes.data) {
            const pd = detRes.data as ProgrammeDetailsPayload;
            const sems = pd.semesters || [];
            setSemesters(sems);
            setDivisions(extractSemesterDivisions(pd, sems[0]?.id));
            if (sems.length > 0) {
              setSelectedSemesterId(sems[0].id);
            }
          }
        }
      } else {
        setErrorMsg("Unable to load academic programmes.");
      }
      setLoading(false);
    }
    loadProgrammes();
    return () => {
      active = false;
    };
  }, []);

  // 2. Load divisions & subjects when programme/semester/academic year changes
  useEffect(() => {
    if (!selectedProgrammeId || !selectedSemesterId) return;
    let active = true;
    async function loadScope() {
      const [progRes, subRes] = await Promise.all([
        getProgrammeDetailsAction(selectedProgrammeId),
        getSubjectsAction(selectedSemesterId),
      ]);
      if (!active) return;

      if (progRes.success && progRes.data) {
        const pd = progRes.data as ProgrammeDetailsPayload;
        setDivisions(extractSemesterDivisions(pd, selectedSemesterId));
      }

      if (subRes.success && Array.isArray(subRes.data)) {
        const subs = subRes.data as SubjectOption[];
        setSubjects(subs);
        if (subs.length > 0) {
          setAddSubjectId(subs[0].id);
          setAddAssignmentId(subs[0].teachingAssignments?.[0]?.id || "");
        }
      }
    }
    loadScope();
    return () => {
      active = false;
    };
  }, [selectedProgrammeId, selectedSemesterId, selectedYear?.id]);

  // 3. Load timetable entries for active scope
  useEffect(() => {
    if (!selectedSemesterId) return;
    let active = true;
    async function load() {
      const res = await getTimetableAction({
        semesterId: selectedSemesterId,
        divisionId: selectedDivisionId === "ALL" ? undefined : selectedDivisionId,
      });
      if (!active) return;
      if (res.success && Array.isArray(res.data)) {
        setEntries(res.data as TimetableCardItem[]);
        setErrorMsg(null);
      } else {
        setErrorMsg(res.error || "Unable to load timetable entries.");
      }
      setLoading(false);
    }
    load();
    return () => {
      active = false;
    };
  }, [selectedSemesterId, selectedDivisionId, selectedYear?.id, refreshTick]);

  // Derived filter options strictly from loaded records
  const facultyOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of entries) {
      if (e.teachingAssignment?.staffId && e.teachingAssignment?.staff?.fullName) {
        map.set(e.teachingAssignment.staffId, e.teachingAssignment.staff.fullName);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [entries]);

  const roomOptions = useMemo(() => extractGroundedRoomSuggestions(entries), [entries]);

  const filteredEntries = useMemo(() => {
    return entries.filter((e) => {
      if (dayFilter !== "ALL" && e.dayOfWeek !== dayFilter) return false;
      if (facultyFilter !== "ALL" && e.teachingAssignment?.staffId !== facultyFilter) return false;
      if (roomFilter !== "ALL" && (e.room || "").trim() !== roomFilter) return false;
      return true;
    });
  }, [entries, dayFilter, facultyFilter, roomFilter]);

  const subjectLegend = useMemo(() => {
    const map = new Map<string, { id: string; code: string; title: string }>();
    for (const e of filteredEntries) {
      if (e.subject && !map.has(e.subject.id)) {
        map.set(e.subject.id, e.subject);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.code.localeCompare(b.code));
  }, [filteredEntries]);

  const hasActiveFilters =
    dayFilter !== "ALL" ||
    facultyFilter !== "ALL" ||
    roomFilter !== "ALL" ||
    selectedDivisionId !== "ALL";

  function resetFilters() {
    setDayFilter("ALL");
    setFacultyFilter("ALL");
    setRoomFilter("ALL");
    setSelectedDivisionId("ALL");
  }

  // Grid geometry
  const pxPerMinute = 1.3;
  const timeBounds = useMemo(
    () => computeGridTimeBounds(filteredEntries, 480, 1080),
    [filteredEntries]
  );

  const displayDays = useMemo(() => {
    if (dayFilter !== "ALL" && ACADEMIC_DAYS.includes(dayFilter as AcademicDay)) {
      return [dayFilter as AcademicDay];
    }
    return [...ACADEMIC_DAYS];
  }, [dayFilter]);

  const dayLayouts = useMemo(() => {
    const map = new Map<AcademicDay, ReturnType<typeof computeDaySlotLayout>>();
    for (const day of displayDays) {
      const dayItems = filteredEntries.filter((e) => e.dayOfWeek === day);
      map.set(day, computeDaySlotLayout(dayItems, timeBounds.startMinutes, pxPerMinute));
    }
    return map;
  }, [displayDays, filteredEntries, timeBounds.startMinutes]);

  // Present simultaneous classes as one time block with an explicit chooser.
  // This keeps narrow day columns readable without hiding division slots.
  const dayGroups = useMemo(() => {
    const groups = new Map<AcademicDay, Array<{ start: number; end: number; entries: TimetableCardItem[] }>>();
    for (const day of displayDays) {
      const blocks: Array<{ start: number; end: number; entries: TimetableCardItem[] }> = [];
      for (const slot of dayLayouts.get(day) || []) {
        const last = blocks[blocks.length - 1];
        if (last && slot.startMinutes < last.end) {
          last.end = Math.max(last.end, slot.endMinutes);
          last.entries.push(slot.entry);
        } else {
          blocks.push({ start: slot.startMinutes, end: slot.endMinutes, entries: [slot.entry] });
        }
      }
      groups.set(day, blocks);
    }
    return groups;
  }, [displayDays, dayLayouts]);

  // Keep all days visible in the overview strip even when dayFilter is active
  // (respecting faculty, room, division, and academic-year filters).
  const nonDayFilteredEntries = useMemo(() => {
    return entries.filter((e) => {
      if (facultyFilter !== "ALL" && e.teachingAssignment?.staffId !== facultyFilter) return false;
      if (roomFilter !== "ALL" && (e.room || "").trim() !== roomFilter) return false;
      return true;
    });
  }, [entries, facultyFilter, roomFilter]);

  const weeklyOverview = useMemo(() => ACADEMIC_DAYS.map((day) => {
    const dayItems = nonDayFilteredEntries.filter((e) => e.dayOfWeek === day);
    const intervals = dayItems
      .map((item) => {
        const [sh, sm] = item.startTime.split(":").map(Number);
        const [eh, em] = item.endTime.split(":").map(Number);
        return [sh * 60 + sm, eh * 60 + em] as const;
      })
      .filter(([s, f]) => Number.isFinite(s) && Number.isFinite(f) && f > s)
      .sort((a, b) => a[0] - b[0]);
    let minutes = 0;
    let end = -1;
    for (const [start, finish] of intervals) {
      minutes += Math.max(0, finish - Math.max(start, end));
      end = Math.max(end, finish);
    }
    return { day, count: dayItems.length, minutes };
  }), [nonDayFilteredEntries]);

  // Faculty & Room perspective groupings
  const facultyScheduleGroups = useMemo(() => {
    const groups = new Map<
      string,
      { staffId: string; fullName: string; slots: TimetableCardItem[]; totalMinutes: number }
    >();
    for (const e of filteredEntries) {
      const sid = e.teachingAssignment?.staffId || "unassigned";
      const name = e.teachingAssignment?.staff?.fullName || "Unassigned Instructor";
      const [sh, sm] = e.startTime.split(":").map(Number);
      const [eh, em] = e.endTime.split(":").map(Number);
      const mins = Math.max(0, eh * 60 + em - (sh * 60 + sm));
      const existing = groups.get(sid) || { staffId: sid, fullName: name, slots: [], totalMinutes: 0 };
      existing.slots.push(e);
      existing.totalMinutes += Number.isNaN(mins) ? 0 : mins;
      groups.set(sid, existing);
    }
    return Array.from(groups.values()).sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [filteredEntries]);

  const roomScheduleGroups = useMemo(() => {
    const groups = new Map<string, TimetableCardItem[]>();
    for (const r of roomOptions) {
      groups.set(r, []);
    }
    for (const e of filteredEntries) {
      const key = (e.room || "").trim() || "Unspecified Room";
      const arr = groups.get(key) || [];
      arr.push(e);
      groups.set(key, arr);
    }
    return Array.from(groups.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [filteredEntries, roomOptions]);

  // Handlers
  async function handleProgrammeChange(progId: string) {
    setSelectedProgrammeId(progId);
    setSelectedDivisionId("ALL");
    setSelectedEntry(null);
    const detRes = await getProgrammeDetailsAction(progId);
    if (detRes.success && detRes.data) {
      const pd = detRes.data as ProgrammeDetailsPayload;
      const sems = pd.semesters || [];
      setSemesters(sems);
      setDivisions(extractSemesterDivisions(pd, sems[0]?.id));
      setSelectedSemesterId(sems[0]?.id || "");
    } else {
      setSemesters([]);
      setDivisions([]);
      setSelectedSemesterId("");
    }
  }

  function handleOpenEdit(entry: TimetableCardItem) {
    setEditingEntry(entry);
    setEditDay(entry.dayOfWeek);
    setEditStart(entry.startTime);
    setEditEnd(entry.endTime);
    setEditRoom(entry.room || "");
    setEditSessionType(entry.sessionType || "THEORY");
    setEditError(null);
  }

  function handleCreateSlot() {
    setAddError(null);
    setSuccessMsg(null);
    if (!addSubjectId || !addAssignmentId) {
      setAddError("Please select a subject and a teaching assignment.");
      return;
    }
    startTransition(async () => {
      const res = await createTimetableEntryAction({
        academicYearId: selectedYear?.id,
        semesterId: selectedSemesterId,
        divisionId: selectedDivisionId === "ALL" ? null : selectedDivisionId,
        subjectId: addSubjectId,
        teachingAssignmentId: addAssignmentId,
        dayOfWeek: addDay,
        startTime: addStart,
        endTime: addEnd,
        room: addRoom.trim() || null,
        sessionType: addSessionType,
      });
      if (!res.success) {
        setAddError(res.error || "Unable to create timetable slot.");
        return;
      }
      setShowAddModal(false);
      setSuccessMsg("Timetable slot provisioned and validated.");
      setRefreshTick((t) => t + 1);
    });
  }

  function handleUpdateSlot() {
    if (!editingEntry) return;
    setEditError(null);
    setSuccessMsg(null);
    startTransition(async () => {
      const res = await updateTimetableEntryAction(editingEntry.id, {
        dayOfWeek: editDay,
        startTime: editStart,
        endTime: editEnd,
        room: editRoom.trim() || null,
        sessionType: editSessionType,
      });
      if (!res.success) {
        setEditError(res.error || "Unable to update timetable slot.");
        return;
      }
      setEditingEntry(null);
      setSelectedEntry(null);
      setSuccessMsg("Timetable slot updated.");
      setRefreshTick((t) => t + 1);
    });
  }

  function handleCancelSlot(entryId: string) {
    setErrorMsg(null);
    setSuccessMsg(null);
    startTransition(async () => {
      const res = await cancelTimetableEntryAction(entryId);
      if (!res.success) {
        setErrorMsg(res.error || "Unable to cancel timetable slot.");
        return;
      }
      if (selectedEntry?.id === entryId) setSelectedEntry(null);
      setSuccessMsg("Timetable slot removed/cancelled.");
      setRefreshTick((t) => t + 1);
    });
  }

  const activeProgramme = programmes.find((p) => p.id === selectedProgrammeId);
  const activeSemester = semesters.find((s) => s.id === selectedSemesterId);

  return (
    <div className="space-y-5">
      {/* ===================================================================== */}
      {/* ACADEMIC SCHEDULING STUDIO HEADER                                     */}
      {/* ===================================================================== */}
      <div className="rounded-2xl rpihm-glass-panel p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] font-bold bg-[#0B1528] text-white">
                <Icon name="calendar" className="h-3.5 w-3.5 text-blue-300" />
                <span>Academic Planner</span>
              </span>
              {selectedYearCode && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-semibold bg-blue-50 text-[#1657D9] border border-blue-200">
                  AY {selectedYearCode}
                </span>
              )}
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-medium bg-slate-100 text-slate-700">
                Today: {DAY_FULL_LABELS[todayDay]}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0B1528]">
              Weekly Academic Timetable
            </h1>
            <p className="text-[13px] text-slate-600 max-w-2xl">
              {activeProgramme
                ? `${activeProgramme.code} — ${activeProgramme.name}${activeSemester ? ` • Semester ${activeSemester.semesterNumber} (${activeSemester.termType})` : ""}`
                : "Select a programme and semester to inspect or manage weekly class schedules."}
            </p>
          </div>

          {/* Week Navigation & Primary Action */}
          <div className="flex flex-wrap items-center gap-2.5">
            <GlassSurface className="inline-flex items-center gap-1 p-1 rounded-xl border border-slate-200/80">
              <button
                type="button"
                onClick={() => setWeekOffset((w) => w - 1)}
                aria-label="Previous week"
                className="px-2.5 py-1.5 rounded-lg text-[12px] font-semibold text-slate-700 hover:bg-white/90 transition-colors cursor-pointer"
              >
                ← Prev
              </button>
              <button
                type="button"
                onClick={() => setWeekOffset(0)}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-bold rpihm-tabular transition-colors cursor-pointer ${weekOffset === 0
                  ? "bg-white text-[#0B1528] shadow-2xs"
                  : "text-slate-700 hover:bg-white/80"
                  }`}
              >
                {weekInfo.rangeLabel}
              </button>
              <button
                type="button"
                onClick={() => setWeekOffset((w) => w + 1)}
                aria-label="Next week"
                className="px-2.5 py-1.5 rounded-lg text-[12px] font-semibold text-slate-700 hover:bg-white/90 transition-colors cursor-pointer"
              >
                Next →
              </button>
            </GlassSurface>

            <TactileButton
              variant="primary"
              size="md"
              onClick={() => {
                setAddError(null);
                setShowAddModal(true);
              }}
              id="tt-add-slot-btn"
            >
              <Icon name="calendar" className="h-4 w-4 mr-1.5" />
              Provision Slot
            </TactileButton>
          </div>
        </div>

        {/* Compact Primary Filter Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 pt-4 border-t border-slate-100">
          <div>
            <label htmlFor="tt-programme-select" className="block text-[12px] font-semibold text-slate-600 mb-1">
              Programme
            </label>
            <select
              id="tt-programme-select"
              value={selectedProgrammeId}
              onChange={(e) => handleProgrammeChange(e.target.value)}
              className="rpihm-input-recessed w-full px-3 py-2 min-h-[38px] text-[13px]"
            >
              {programmes.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} - {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="tt-semester-select" className="block text-[12px] font-semibold text-slate-600 mb-1">
              Semester
            </label>
            <select
              id="tt-semester-select"
              value={selectedSemesterId}
              onChange={(e) => {
                setSelectedSemesterId(e.target.value);
                setSelectedEntry(null);
              }}
              className="rpihm-input-recessed w-full px-3 py-2 min-h-[38px] text-[13px]"
            >
              {semesters.map((s) => (
                <option key={s.id} value={s.id}>
                  Semester {s.semesterNumber} ({s.termType})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="tt-division-select" className="block text-[12px] font-semibold text-slate-600 mb-1">
              Division
            </label>
            <select
              id="tt-division-select"
              value={selectedDivisionId}
              onChange={(e) => setSelectedDivisionId(e.target.value)}
              className="rpihm-input-recessed w-full px-3 py-2 min-h-[38px] text-[13px]"
            >
              <option value="ALL">Cohort-Wide (All)</option>
              {divisions.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} (Cap: {d.capacity})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="tt-faculty-filter" className="block text-[12px] font-semibold text-slate-600 mb-1">
              Faculty
            </label>
            <select
              id="tt-faculty-filter"
              value={facultyFilter}
              onChange={(e) => setFacultyFilter(e.target.value)}
              className="rpihm-input-recessed w-full px-3 py-2 min-h-[38px] text-[13px]"
            >
              <option value="ALL">All Faculty ({facultyOptions.length})</option>
              {facultyOptions.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="tt-room-filter" className="block text-[12px] font-semibold text-slate-600 mb-1">
              Room / Facility
            </label>
            <select
              id="tt-room-filter"
              value={roomFilter}
              onChange={(e) => setRoomFilter(e.target.value)}
              className="rpihm-input-recessed w-full px-3 py-2 min-h-[38px] text-[13px]"
            >
              <option value="ALL">All Rooms ({roomOptions.length})</option>
              {roomOptions.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="tt-day-filter" className="block text-[12px] font-semibold text-slate-600 mb-1">
              Day Focus
            </label>
            <select
              id="tt-day-filter"
              value={dayFilter}
              onChange={(e) => setDayFilter(e.target.value)}
              className="rpihm-input-recessed w-full px-3 py-2 min-h-[38px] text-[13px]"
            >
              <option value="ALL">Full Week (Mon–Sat)</option>
              {ACADEMIC_DAYS.map((d) => (
                <option key={d} value={d}>
                  {DAY_FULL_LABELS[d]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Perspective Tabs & Filter Reset */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Timetable perspectives">
            {(
              [
                { id: "weekly", label: "Weekly Grid", icon: "calendar" },
                { id: "faculty", label: "Faculty Schedule", icon: "users" },
                { id: "rooms", label: "Room Schedule", icon: "building-office" },
                { id: "workload", label: "Workload Engine", icon: "academic-cap" },
              ] as const
            ).map((tab) => {
              const active = perspective === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setPerspective(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[13px] font-semibold transition-all cursor-pointer ${active
                    ? "bg-[#0B1528] text-white shadow-xs"
                    : "bg-slate-100/80 text-slate-700 hover:bg-slate-200/80"
                    }`}
                >
                  <Icon name={tab.icon} className="h-4 w-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 text-[13px]">
            <span className="text-slate-600 rpihm-tabular">
              <strong className="text-[#0B1528]">{filteredEntries.length}</strong> of {entries.length} slots
            </span>
            {hasActiveFilters && (
              <TactileButton variant="secondary" size="sm" onClick={resetFilters}>
                Reset Filters
              </TactileButton>
            )}
          </div>
        </div>
      </div>

      {/* Feedback Alerts */}
      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] text-rose-900 flex items-center justify-between">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="font-bold text-rose-700 hover:underline">
            Dismiss
          </button>
        </div>
      )}
      {successMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] text-emerald-900 flex items-center justify-between">
          <span>{successMsg}</span>
          <button type="button" onClick={() => setSuccessMsg(null)} className="font-bold text-emerald-700 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* PERSPECTIVE 1: WEEKLY TIMETABLE GRID (DESKTOP) + DAY SCHEDULE (MOBILE) */}
      {/* ===================================================================== */}
      {perspective === "weekly" && (
        <div className="space-y-4">
          {/* Subject Color Legend */}
          {subjectLegend.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px]">
              <span className="font-bold text-slate-600 uppercase tracking-wider text-[11px]">
                Subjects:
              </span>
              {subjectLegend.map((sub) => {
                const theme = getSubjectColorTheme(sub.code || sub.id);
                return (
                  <span key={sub.id} className="inline-flex items-center gap-1.5 text-slate-800 font-medium">
                    <span className={`w-2.5 h-2.5 rounded-full ${theme.dot}`} />
                    <span className="font-mono font-bold text-[#0B1528]">{sub.code}</span>
                    <span className="text-slate-600 truncate max-w-[180px]">{sub.title}</span>
                  </span>
                );
              })}
            </div>
          )}

          {loading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-[14px] text-slate-500">
              Loading weekly academic schedule...
            </div>
          ) : (
            <>
              <div aria-label="Weekly teaching overview" className="flex flex-col sm:flex-row sm:items-stretch gap-2">
                <button
                  type="button"
                  aria-pressed={dayFilter === "ALL"}
                  onClick={() => setDayFilter("ALL")}
                  className={`px-3 py-2 rounded-lg border text-left sm:text-center text-[13px] font-bold shrink-0 transition-colors cursor-pointer ${dayFilter === "ALL"
                    ? "bg-[#0B1528] text-white border-[#0B1528] shadow-xs"
                    : "bg-white/90 text-slate-700 border-slate-200 hover:bg-blue-50 hover:border-blue-200"
                    }`}
                >
                  <span className="block whitespace-nowrap">All Days</span>
                  <span className={`block text-[11px] font-medium ${dayFilter === "ALL" ? "text-slate-300" : "text-slate-500"}`}>
                    {nonDayFilteredEntries.length} total
                  </span>
                </button>
                <div className="flex-1 grid grid-cols-3 md:grid-cols-6 divide-x divide-slate-200 rounded-lg border border-slate-200 bg-white/90 overflow-hidden">
                  {weeklyOverview.map(({ day, count, minutes }) => {
                    const isSelected = dayFilter === day;
                    const isToday = day === todayDay && weekOffset === 0;
                    return (
                      <button
                        key={day}
                        type="button"
                        aria-pressed={isSelected}
                        title={isSelected ? `Showing ${DAY_FULL_LABELS[day]} — click again for All Days` : `Filter to ${DAY_FULL_LABELS[day]}`}
                        onClick={() => {
                          if (isSelected) {
                            setDayFilter("ALL");
                          } else {
                            setDayFilter(day);
                            setMobileDay(day);
                          }
                        }}
                        className={`px-2 py-2 text-left cursor-pointer transition-colors ${isSelected
                          ? "bg-[#1657D9]/10 ring-1 ring-inset ring-[#1657D9]"
                          : isToday
                            ? "bg-blue-50/60 hover:bg-blue-50"
                            : "hover:bg-slate-50"
                          }`}
                      >
                        <span className={`block text-[13px] font-bold ${isSelected ? "text-[#1657D9]" : "text-[#0B1528]"}`}>
                          {DAY_SHORT_LABELS[day]}{" "}
                          {isToday && <span className="text-[10px] font-semibold text-blue-700">Today</span>}
                        </span>
                        <span className="block text-[12px] text-slate-600 rpihm-tabular">
                          {count} {count === 1 ? "class" : "classes"} · {(minutes / 60).toLocaleString("en-IN", { maximumFractionDigits: 2 })}h
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
              {dayFilter !== "ALL" && (
                <div className="hidden md:flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-1.5 text-[12.5px] text-slate-800">
                  <span>
                    Day filter active: <strong className="text-[#0B1528]">{DAY_FULL_LABELS[dayFilter as AcademicDay] || dayFilter}</strong>
                    {" "}({filteredEntries.length} {filteredEntries.length === 1 ? "session" : "sessions"})
                  </span>
                  <button
                    type="button"
                    onClick={() => setDayFilter("ALL")}
                    className="font-semibold text-[#1657D9] hover:underline cursor-pointer"
                  >
                    Show All Days →
                  </button>
                </div>
              )}
              {/* Shared time axis and simultaneous day columns. */}
              <div className="hidden md:block rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                <div className="overflow-auto max-h-[min(65vh,650px)]">
                  <div className={displayDays.length === 1 ? "min-w-full" : "min-w-[700px] xl:min-w-[900px]"}>
                    <div className="sticky top-0 z-20 grid bg-slate-50 border-b border-slate-200"
                      style={{ gridTemplateColumns: `64px repeat(${displayDays.length}, minmax(0, 1fr))` }}>
                      <div className="flex items-center justify-center text-[12px] font-semibold text-slate-600">Time</div>
                      {displayDays.map((day) => (
                        <div key={day} className={`px-2 py-2 text-center border-l border-slate-200 ${day === todayDay && weekOffset === 0 ? "bg-blue-50" : ""}`}>
                          <h3 className="text-[14px] font-bold text-[#0B1528]">{DAY_FULL_LABELS[day]}</h3>
                          <p className="text-[12px] text-slate-600">{weekInfo.dayDates[day].toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}</p>
                        </div>
                      ))}
                    </div>

                    {/* Timeline Body */}
                    <div
                      className="relative grid"
                      style={{
                        gridTemplateColumns: `72px repeat(${displayDays.length}, minmax(145px, 1fr))`,
                        height: `${timeBounds.totalMinutes * pxPerMinute}px`,
                      }}
                    >
                      {/* Time Gutter */}
                      <div className="relative border-r border-slate-200 bg-slate-50/60 select-none">
                        {timeBounds.hourlyMarkers.map((marker, idx) => (
                          <div
                            key={marker}
                            className="absolute left-0 right-0 border-t border-slate-200 px-2 pt-1 text-[12px] font-mono font-semibold text-slate-500 text-center rpihm-tabular"
                            style={{ top: `${idx * 60 * pxPerMinute}px` }}
                          >
                            {marker}
                          </div>
                        ))}
                      </div>
                      {displayDays.map((day) => (
                        <div key={day} className={`relative border-l border-slate-200 ${day === todayDay && weekOffset === 0 ? "bg-blue-50/25" : ""}`}>
                          {timeBounds.hourlyMarkers.slice(0, -1).map((marker, index) => (
                            <div key={marker} className="absolute left-0 right-0 border-t border-slate-200 pointer-events-none"
                              style={{ top: index * 60 * pxPerMinute }} />
                          ))}
                          {(dayGroups.get(day) || []).map((block) => {
                            const ent = block.entries[0];
                            const theme = getSubjectColorTheme(ent.subject.code || ent.subject.id);
                            const height = (block.end - block.start) * pxPerMinute;
                            return (
                              <button key={ent.id} type="button"
                                onClick={() => block.entries.length > 1 ? setSlotChoices(block.entries) : setSelectedEntry(ent)}
                                title={block.entries.length > 1 ? "View simultaneous classes" : `${ent.subject.title} · ${ent.teachingAssignment?.staff?.fullName || "Assigned"}`}
                                className={`absolute left-1 right-1 flex flex-col items-start justify-start rounded-lg border text-left px-2 py-1.5 overflow-hidden cursor-pointer transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-[#1657D9] ${theme.surface} ${theme.border} ${theme.accentBar}`}
                                style={{ top: (block.start - timeBounds.startMinutes) * pxPerMinute + 1, height: Math.max(1, height - 2) }}>
                                <div className="w-full flex items-center justify-between gap-1">
                                  <span className="text-[11px] font-mono font-bold text-slate-700 leading-tight">{formatMinutesToTime(block.start)}–{formatMinutesToTime(block.end)}</span>
                                  {block.entries.length > 1 && (
                                    <span className="shrink-0 inline-flex items-center px-1.5 py-0.5 rounded bg-[#0B1528] text-white text-[10px] font-bold leading-none">
                                      {block.entries.length} classes
                                    </span>
                                  )}
                                </div>
                                {block.entries.length > 1 ? (
                                  <div className="w-full mt-1 space-y-1 overflow-hidden">
                                    {block.entries.slice(0, height >= 140 ? 3 : 2).map((item, idx) => {
                                      const itemTheme = getSubjectColorTheme(item.subject.code || item.subject.id);
                                      return (
                                        <div
                                          key={item.id}
                                          className={`w-full rounded bg-white/85 border border-slate-200/80 px-1.5 py-0.5 ${idx > 0 ? "mt-0.5" : ""}`}
                                        >
                                          <div className="flex items-center gap-1 min-w-0">
                                            <span className={`w-2 h-2 rounded-full shrink-0 ${itemTheme.dot}`} />
                                            <span className="text-[11.5px] font-bold text-[#0B1528] truncate">
                                              {item.subject.code ? `${item.subject.code}: ` : ""}{item.subject.title}
                                            </span>
                                          </div>
                                          <div className="text-[10.5px] text-slate-600 truncate pl-3">
                                            {[item.division?.name, item.room, item.teachingAssignment?.staff?.fullName].filter(Boolean).join(" · ")}
                                          </div>
                                        </div>
                                      );
                                    })}
                                    {block.entries.length > (height >= 140 ? 3 : 2) && (
                                      <div className="text-[10.5px] font-semibold text-[#1657D9] pl-1">
                                        +{block.entries.length - (height >= 140 ? 3 : 2)} more · Click to choose →
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <>
                                    <div className={`text-[13px] font-bold text-[#0B1528] leading-tight ${height < 125 ? "line-clamp-1" : "line-clamp-2"}`}>{ent.subject.title}</div>
                                    {height >= 105 && <div className="text-[11px] text-slate-600 leading-tight">{[ent.room, ent.division?.name, SESSION_TYPE_LABELS[ent.sessionType] || ent.sessionType].filter(Boolean).join(" · ")}</div>}
                                    {ent.teachingAssignment?.staff && height >= 100 && (
                                      <div className="mt-1 flex min-w-0 items-center gap-1.5">
                                        <IdentityPhoto fullName={ent.teachingAssignment.staff.fullName} photoUrl={ent.teachingAssignment.staff.photoUrl} status={ent.teachingAssignment.staff.photoStatus} identityKind="faculty" identityId={ent.teachingAssignment.staff.id} size={height >= 155 ? "timetable" : "compact"} />
                                        <span className="text-[12px] leading-tight text-slate-700 line-clamp-2">{ent.teachingAssignment.staff.fullName}</span>
                                      </div>
                                    )}
                                  </>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* MOBILE DAY-FOCUSED SCHEDULE (visible < md — zero horizontal grid squishing) */}
              <div className="md:hidden space-y-3">
                {/* Day Strip + Prev/Next Day */}
                <div className="rounded-2xl border border-slate-200 bg-white p-3 space-y-3 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => {
                        const idx = ACADEMIC_DAYS.indexOf(mobileDay);
                        setMobileDay(ACADEMIC_DAYS[(idx - 1 + ACADEMIC_DAYS.length) % ACADEMIC_DAYS.length]);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 text-[12px] font-semibold text-slate-700 cursor-pointer"
                    >
                      ← Prev Day
                    </button>
                    <div className="text-center">
                      <div className="text-[14px] font-bold text-[#0B1528]">
                        {DAY_FULL_LABELS[mobileDay]}
                      </div>
                      <div className="text-[12px] text-slate-500 rpihm-tabular">
                        {weekInfo.dayDates[mobileDay].toLocaleDateString("en-GB", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const idx = ACADEMIC_DAYS.indexOf(mobileDay);
                        setMobileDay(ACADEMIC_DAYS[(idx + 1) % ACADEMIC_DAYS.length]);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 text-[12px] font-semibold text-slate-700 cursor-pointer"
                    >
                      Next Day →
                    </button>
                  </div>

                  <div className="grid grid-cols-6 gap-1.5">
                    {ACADEMIC_DAYS.map((d) => {
                      const active = mobileDay === d;
                      const count = filteredEntries.filter((e) => e.dayOfWeek === d).length;
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setMobileDay(d)}
                          className={`py-2 rounded-xl text-center transition-all cursor-pointer border ${active
                            ? "bg-[#0B1528] text-white border-[#0B1528] shadow-xs"
                            : "bg-slate-50 text-slate-700 border-slate-200"
                            }`}
                        >
                          <div className="text-[12px] font-bold">{DAY_SHORT_LABELS[d]}</div>
                          <div className={`text-[11px] rpihm-tabular ${active ? "text-blue-200" : "text-slate-500"}`}>
                            {count}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Day Cards */}
                {(() => {
                  const dayCards = filteredEntries
                    .filter((e) => e.dayOfWeek === mobileDay)
                    .sort((a, b) => a.startTime.localeCompare(b.startTime));
                  if (dayCards.length === 0) {
                    return (
                      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-[14px] text-slate-500">
                        No sessions scheduled for {DAY_FULL_LABELS[mobileDay]}.
                      </div>
                    );
                  }
                  return dayCards.map((ent) => {
                    const theme = getSubjectColorTheme(ent.subject.code || ent.subject.id);
                    return (
                      <button
                        key={ent.id}
                        type="button"
                        onClick={() => setSelectedEntry(ent)}
                        className={`w-full text-left rounded-2xl border p-4 space-y-2 transition-all cursor-pointer shadow-2xs ${theme.surface} ${theme.border} ${theme.accentBar}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`px-2 py-0.5 rounded-md text-[12px] font-mono font-bold rpihm-tabular ${theme.codePill}`}>
                            {ent.startTime} – {ent.endTime}
                          </span>
                          <span className="text-[12px] font-mono font-semibold text-slate-600">
                            {ent.subject.code} • {SESSION_TYPE_LABELS[ent.sessionType] || ent.sessionType}
                          </span>
                        </div>
                        <div className="text-[15px] font-bold text-[#0B1528]">
                          {ent.subject.title}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-slate-700">
                          <span>Faculty: <strong>{ent.teachingAssignment?.staff?.fullName || "Assigned"}</strong></span>
                          {ent.room && <span>Room: <strong>{ent.room}</strong></span>}
                          <span>{ent.division?.name || "Cohort-Wide"}</span>
                        </div>
                      </button>
                    );
                  });
                })()}
              </div>
            </>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* PERSPECTIVE 2: FACULTY SCHEDULE                                       */}
      {/* ===================================================================== */}
      {perspective === "faculty" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {facultyScheduleGroups.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-slate-200 bg-white p-10 text-center text-[14px] text-slate-500">
              No faculty schedule entries found for the selected academic scope.
            </div>
          ) : (
            facultyScheduleGroups.map((group) => (
              <div key={group.staffId} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-[15px] font-bold text-[#0B1528]">{group.fullName}</h3>
                    <p className="text-[12px] text-slate-500 rpihm-tabular">
                      {group.slots.length} weekly slots • {(group.totalMinutes / 60).toFixed(1)} hrs/week
                    </p>
                  </div>
                  <TactileButton
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setFacultyFilter(group.staffId);
                      setPerspective("weekly");
                    }}
                  >
                    View on Grid
                  </TactileButton>
                </div>
                <div className="space-y-2">
                  {group.slots.map((slot) => {
                    const theme = getSubjectColorTheme(slot.subject.code || slot.subject.id);
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => setSelectedEntry(slot)}
                        className={`w-full text-left rounded-xl border p-3 flex items-center justify-between gap-3 cursor-pointer ${theme.surface} ${theme.border} ${theme.accentBar}`}
                      >
                        <div className="min-w-0">
                          <div className="text-[13px] font-bold text-[#0B1528] truncate">
                            {slot.subject.title}
                          </div>
                          <div className="text-[12px] text-slate-600 truncate">
                            {DAY_FULL_LABELS[slot.dayOfWeek as AcademicDay] || slot.dayOfWeek} •{" "}
                            {slot.room || "Room TBA"} • {slot.division?.name || "Cohort-Wide"}
                          </div>
                        </div>
                        <span className={`px-2 py-0.5 rounded-md text-[12px] font-mono font-bold shrink-0 rpihm-tabular ${theme.codePill}`}>
                          {slot.startTime}–{slot.endTime}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* PERSPECTIVE 3: ROOM / FACILITY SCHEDULE                               */}
      {/* ===================================================================== */}
      {perspective === "rooms" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {roomScheduleGroups.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-slate-200 bg-white p-10 text-center text-[14px] text-slate-500">
              No room allocations recorded in the current timetable scope.
            </div>
          ) : (
            roomScheduleGroups.map(([roomName, roomSlots]) => (
              <div key={roomName} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-[15px] font-bold text-[#0B1528]">{roomName}</h3>
                    <p className="text-[12px] text-slate-500 rpihm-tabular">
                      {roomSlots.length} occupied {roomSlots.length === 1 ? "slot" : "slots"} in current filter
                    </p>
                  </div>
                  {roomName !== "Unspecified Room" && (
                    <TactileButton
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setRoomFilter(roomName);
                        setPerspective("weekly");
                      }}
                    >
                      Filter Grid
                    </TactileButton>
                  )}
                </div>
                <div className="space-y-2">
                  {roomSlots.map((slot) => (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => setSelectedEntry(slot)}
                      className="w-full text-left rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-blue-50/50 p-3 flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-bold text-[#0B1528] truncate">
                          {slot.subject.code} — {slot.subject.title}
                        </div>
                        <div className="text-[12px] text-slate-600 truncate">
                          {DAY_FULL_LABELS[slot.dayOfWeek as AcademicDay] || slot.dayOfWeek} •{" "}
                          {slot.teachingAssignment?.staff?.fullName || "Assigned"}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[12px] font-mono font-bold text-[#0B1528] shrink-0 rpihm-tabular">
                        {slot.startTime}–{slot.endTime}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* PERSPECTIVE 4: FACULTY WORKLOAD ENGINE                                */}
      {/* ===================================================================== */}
      {perspective === "workload" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <FacultyWorkloadPanel semesterId={selectedSemesterId} />
        </div>
      )}

      {/* ===================================================================== */}
      {/* SESSION DETAIL MODAL / DRAWER                                         */}
      {/* ===================================================================== */}
      {slotChoices && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1528]/40 p-4" onClick={() => setSlotChoices(null)}>
          <section role="dialog" aria-modal="true" aria-label="Simultaneous classes" onClick={(event) => event.stopPropagation()}
            className="w-full max-w-md max-h-[80vh] overflow-auto rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-[#0B1528]">Classes at this time</h2>
              <button type="button" onClick={() => setSlotChoices(null)} className="cursor-pointer px-3 py-1 text-slate-600">Close</button>
            </div>
            {slotChoices.map((entry) => {
              const choiceTheme = getSubjectColorTheme(entry.subject.code || entry.subject.id);
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => { setSlotChoices(null); setSelectedEntry(entry); }}
                  className={`flex items-start gap-3 w-full rounded-xl border p-3 text-left cursor-pointer transition-colors hover:shadow-xs ${choiceTheme.surface} ${choiceTheme.border} ${choiceTheme.accentBar}`}
                >
                  {entry.teachingAssignment?.staff && (
                    <IdentityPhoto
                      fullName={entry.teachingAssignment.staff.fullName}
                      photoUrl={entry.teachingAssignment.staff.photoUrl}
                      status={entry.teachingAssignment.staff.photoStatus}
                      identityKind="faculty"
                      identityId={entry.teachingAssignment.staff.id}
                      size="sm"
                    />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono font-bold text-[#1657D9]">
                      <span className={`w-2 h-2 rounded-full ${choiceTheme.dot}`} />
                      <span>{entry.subject.code}</span>
                      <span className="text-slate-400">•</span>
                      <span className="text-slate-600 font-sans font-semibold">{SESSION_TYPE_LABELS[entry.sessionType] || entry.sessionType}</span>
                    </span>
                    <strong className="block text-[14px] text-[#0B1528] leading-snug mt-0.5">{entry.subject.title}</strong>
                    <span className="block text-[12.5px] text-slate-600 mt-0.5">
                      {[entry.startTime + "–" + entry.endTime, entry.division?.name, entry.room, entry.teachingAssignment?.staff?.fullName].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                </button>
              );
            })}
          </section>
        </div>
      )}
      {selectedEntry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-end bg-slate-900/40 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Timetable session details"
        >
          <div className="h-full w-full max-w-md bg-white border-l border-slate-200 shadow-2xl p-6 flex flex-col justify-between overflow-y-auto">
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[12px] font-mono font-bold bg-blue-50 text-[#1657D9]">
                    {selectedEntry.subject.code} • {SESSION_TYPE_LABELS[selectedEntry.sessionType] || selectedEntry.sessionType}
                  </span>
                  <h2 className="text-lg font-bold text-[#0B1528] mt-2">
                    {selectedEntry.subject.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedEntry(null)}
                  aria-label="Close session details"
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <Icon name="x-mark" className="h-5 w-5" />
                </button>
              </div>

              <dl className="space-y-3 text-[14px]">
                <div className="flex justify-between gap-3 py-2 border-b border-slate-100">
                  <dt className="text-slate-500 font-medium">Day &amp; Time</dt>
                  <dd className="font-bold text-[#0B1528] text-right rpihm-tabular">
                    {DAY_FULL_LABELS[selectedEntry.dayOfWeek as AcademicDay] || selectedEntry.dayOfWeek},{" "}
                    {selectedEntry.startTime}–{selectedEntry.endTime}
                    {formatDurationLabel(selectedEntry.startTime, selectedEntry.endTime) && (
                      <span className="ml-1.5 text-[12px] font-semibold text-slate-500">
                        ({formatDurationLabel(selectedEntry.startTime, selectedEntry.endTime)})
                      </span>
                    )}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 py-2 border-b border-slate-100">
                  <dt className="text-slate-500 font-medium">Faculty</dt>
                  <dd className="font-semibold text-slate-900 text-right">
                    {selectedEntry.teachingAssignment?.staff?.fullName || "Assigned"}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 py-2 border-b border-slate-100">
                  <dt className="text-slate-500 font-medium">Room / Facility</dt>
                  <dd className="font-semibold text-slate-900 text-right">
                    {selectedEntry.room || "Not specified"}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 py-2 border-b border-slate-100">
                  <dt className="text-slate-500 font-medium">Programme &amp; Cohort</dt>
                  <dd className="font-semibold text-slate-900 text-right">
                    {activeProgramme?.code || "Programme"} • {selectedEntry.division?.name || "Cohort-Wide"}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 py-2 border-b border-slate-100">
                  <dt className="text-slate-500 font-medium">Academic Year</dt>
                  <dd className="font-semibold text-slate-900 text-right">
                    {selectedYearCode || "Current"}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <TactileButton
                variant="destructive"
                size="md"
                disabled={isPending}
                onClick={() => handleCancelSlot(selectedEntry.id)}
              >
                Remove Slot
              </TactileButton>
              <div className="flex items-center gap-2">
                <TactileButton variant="secondary" size="md" onClick={() => setSelectedEntry(null)}>
                  Close
                </TactileButton>
                <TactileButton
                  variant="primary"
                  size="md"
                  onClick={() => handleOpenEdit(selectedEntry)}
                >
                  Edit Slot
                </TactileButton>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: PROVISION TIMETABLE SLOT                                       */}
      {/* ===================================================================== */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-[#0B1528]">Provision Timetable Slot</h3>
              <button type="button" onClick={() => setShowAddModal(false)} className="text-slate-500 hover:text-slate-800 p-1">
                <Icon name="x-mark" className="h-4 w-4" />
              </button>
            </div>
            {addError && (
              <div className="p-3 rounded-xl bg-rose-50 text-rose-900 border border-rose-200 text-[13px]">
                <strong>Schedule Conflict / Error: </strong>{addError}
              </div>
            )}
            <div className="space-y-3 text-[13px]">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Subject</label>
                <select
                  value={addSubjectId}
                  onChange={(e) => {
                    setAddSubjectId(e.target.value);
                    const sub = subjects.find((s) => s.id === e.target.value);
                    setAddAssignmentId(sub?.teachingAssignments?.[0]?.id || "");
                  }}
                  className="rpihm-input-recessed w-full px-3 py-2"
                >
                  {subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>{sub.code} - {sub.title}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Teaching Assignment</label>
                <select
                  value={addAssignmentId}
                  onChange={(e) => setAddAssignmentId(e.target.value)}
                  className="rpihm-input-recessed w-full px-3 py-2"
                >
                  <option value="">Select faculty assignment...</option>
                  {subjects.find((s) => s.id === addSubjectId)?.teachingAssignments?.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.staff?.fullName} ({a.division?.name || "Cohort-Wide"}) • {a.weeklyHours} hrs/wk
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Day</label>
                  <select value={addDay} onChange={(e) => setAddDay(e.target.value)} className="rpihm-input-recessed w-full px-3 py-2">
                    {ACADEMIC_DAYS.map((d) => (
                      <option key={d} value={d}>{DAY_FULL_LABELS[d]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Session Type</label>
                  <select value={addSessionType} onChange={(e) => setAddSessionType(e.target.value)} className="rpihm-input-recessed w-full px-3 py-2">
                    <option value="THEORY">Theory Lecture</option>
                    <option value="PRACTICAL_LAB">Practical / Lab</option>
                    <option value="TUTORIAL">Tutorial</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Room / Facility</label>
                <input
                  type="text"
                  list="tt-room-datalist"
                  value={addRoom}
                  onChange={(e) => setAddRoom(e.target.value)}
                  placeholder="e.g. Basic Training Kitchen 1"
                  className="rpihm-input-recessed w-full px-3 py-2"
                />
                <datalist id="tt-room-datalist">
                  {roomOptions.map((r) => (
                    <option key={r} value={r} />
                  ))}
                </datalist>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Start Time</label>
                  <input type="time" value={addStart} onChange={(e) => setAddStart(e.target.value)} className="rpihm-input-recessed w-full px-3 py-2 font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">End Time</label>
                  <input type="time" value={addEnd} onChange={(e) => setAddEnd(e.target.value)} className="rpihm-input-recessed w-full px-3 py-2 font-mono" />
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <TactileButton variant="secondary" size="md" onClick={() => setShowAddModal(false)}>
                Cancel
              </TactileButton>
              <TactileButton variant="primary" size="md" disabled={isPending} onClick={handleCreateSlot}>
                {isPending ? "Validating..." : "Save Slot"}
              </TactileButton>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: EDIT TIMETABLE SLOT                                            */}
      {/* ===================================================================== */}
      {editingEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-[#0B1528]">Edit Timetable Slot</h3>
              <button type="button" onClick={() => setEditingEntry(null)} className="text-slate-500 hover:text-slate-800 p-1">
                <Icon name="x-mark" className="h-4 w-4" />
              </button>
            </div>
            {editError && (
              <div className="p-3 rounded-xl bg-rose-50 text-rose-900 border border-rose-200 text-[13px]">
                <strong>Schedule Conflict / Error: </strong>{editError}
              </div>
            )}
            <div className="space-y-3 text-[13px]">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Day</label>
                  <select value={editDay} onChange={(e) => setEditDay(e.target.value)} className="rpihm-input-recessed w-full px-3 py-2">
                    {ACADEMIC_DAYS.map((d) => (
                      <option key={d} value={d}>{DAY_FULL_LABELS[d]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Session Type</label>
                  <select value={editSessionType} onChange={(e) => setEditSessionType(e.target.value)} className="rpihm-input-recessed w-full px-3 py-2">
                    <option value="THEORY">Theory Lecture</option>
                    <option value="PRACTICAL_LAB">Practical / Lab</option>
                    <option value="TUTORIAL">Tutorial</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Room / Facility</label>
                <input
                  type="text"
                  list="tt-room-datalist"
                  value={editRoom}
                  onChange={(e) => setEditRoom(e.target.value)}
                  className="rpihm-input-recessed w-full px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Start Time</label>
                  <input type="time" value={editStart} onChange={(e) => setEditStart(e.target.value)} className="rpihm-input-recessed w-full px-3 py-2 font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">End Time</label>
                  <input type="time" value={editEnd} onChange={(e) => setEditEnd(e.target.value)} className="rpihm-input-recessed w-full px-3 py-2 font-mono" />
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <TactileButton variant="secondary" size="md" onClick={() => setEditingEntry(null)}>
                Cancel
              </TactileButton>
              <TactileButton variant="primary" size="md" disabled={isPending} onClick={handleUpdateSlot}>
                {isPending ? "Saving..." : "Save Changes"}
              </TactileButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
