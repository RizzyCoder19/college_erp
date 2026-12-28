"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/common/Icon";
import { MODULES_LIST } from "@/data/mockData";
import { ModuleData } from "@/types/campus";
import {
  unifiedGlobalSearchAction,
  SearchStudentResult,
  SearchFacultyResult,
  SearchProgrammeResult,
  SearchNoticeResult,
} from "@/lib/actions/search";
import { useWorkspaceIdentity } from "@/components/layout/WorkspaceIdentityContext";

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface QuickDestination {
  id: string;
  title: string;
  subtitle: string;
  href: string;
  icon: string;
}

const ADMIN_DESTINATIONS: QuickDestination[] = [
  { id: "nav-dashboard", title: "Dashboard", subtitle: "Institutional overview", href: "/", icon: "home" },
  { id: "nav-students", title: "Students", subtitle: "Dossiers & enrolments", href: "/modules/students", icon: "users" },
  { id: "nav-academics", title: "Academics", subtitle: "Programmes & terms", href: "/modules/academics", icon: "academic-cap" },
  { id: "nav-faculty", title: "Faculty", subtitle: "Staff & assignments", href: "/modules/faculty", icon: "briefcase" },
  { id: "nav-attendance", title: "Attendance", subtitle: "Registers & leave", href: "/modules/attendance", icon: "clipboard-document-check" },
  { id: "nav-timetable", title: "Timetable", subtitle: "Schedules & rooms", href: "/modules/timetable", icon: "clock" },
  { id: "nav-exams", title: "Examinations", subtitle: "Marks & results", href: "/modules/examinations", icon: "document-text" },
  { id: "nav-finance", title: "Finance", subtitle: "Fees & receipts", href: "/modules/finance", icon: "currency-rupee" },
  { id: "nav-notices", title: "Notices", subtitle: "Circulars & alerts", href: "/modules/notices", icon: "bell" },
  { id: "nav-reports", title: "Reports", subtitle: "Analytics & exports", href: "/modules/reports", icon: "chart-bar" },
  { id: "nav-settings", title: "Settings", subtitle: "Governance & config", href: "/modules/settings", icon: "cog-6-tooth" },
];

const STUDENT_DESTINATIONS: QuickDestination[] = [
  { id: "nav-student-portal", title: "My Student Portal", subtitle: "Profile, fees & results", href: "/portal/student", icon: "academic-cap" },
  { id: "nav-academics", title: "Academics", subtitle: "Programmes & syllabus", href: "/modules/academics", icon: "book-open" },
  { id: "nav-timetable", title: "Timetable", subtitle: "Class schedule", href: "/modules/timetable", icon: "clock" },
  { id: "nav-notices", title: "Notices", subtitle: "Campus circulars", href: "/modules/notices", icon: "bell" },
  { id: "nav-calendar", title: "Calendar", subtitle: "Academic events", href: "/modules/calendar", icon: "calendar" },
  { id: "nav-help", title: "Help & Support", subtitle: "Guides & assistance", href: "/modules/help", icon: "question-mark-circle" },
];

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const currentUser = useWorkspaceIdentity();
  const [isClosing, setIsClosing] = useState(false);
  const [activatedId, setActivatedId] = useState<string | null>(null);

  const [dbStudents, setDbStudents] = useState<SearchStudentResult[]>([]);
  const [dbFaculty, setDbFaculty] = useState<SearchFacultyResult[]>([]);
  const [dbProgrammes, setDbProgrammes] = useState<SearchProgrammeResult[]>([]);
  const [dbNotices, setDbNotices] = useState<SearchNoticeResult[]>([]);

  const inputRef = useRef<HTMLInputElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const router = useRouter();

  const isStudent = currentUser?.role === "STUDENT_VIEWER";

  const resetSearchState = useCallback(() => {
    setQuery("");
    setSelectedIndex(0);
    setDbStudents([]);
    setDbFaculty([]);
    setDbProgrammes([]);
    setDbNotices([]);
    setServerError(null);
    setActivatedId(null);
  }, []);

  const effectivePhase: "closed" | "open" | "closing" = isOpen
    ? isClosing
      ? "closing"
      : "open"
    : "closed";

  const handleClose = useCallback(() => {
    if (effectivePhase === "closing" || effectivePhase === "closed") return;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      resetSearchState();
      setIsClosing(false);
      onClose();
      return;
    }

    setIsClosing(true);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      resetSearchState();
      setIsClosing(false);
      onClose();
    }, 170);
  }, [effectivePhase, onClose, resetSearchState]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
    document.body.style.overflow = "hidden";
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = "unset";
    };
  }, [isOpen]);

  // Live Database Search with Debounce
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setDbStudents([]);
      setDbFaculty([]);
      setDbProgrammes([]);
      setDbNotices([]);
      setServerError(null);
      setIsLoading(false);
      return;
    }

    const timer = window.setTimeout(async () => {
      setIsLoading(true);
      setServerError(null);
      try {
        const res = await unifiedGlobalSearchAction(trimmed);
        if (res.success && res.data) {
          setDbStudents(res.data.students);
          setDbFaculty(res.data.faculty);
          setDbProgrammes(res.data.programmes);
          setDbNotices(res.data.notices || []);
        } else {
          setServerError(res.error || "Search error");
        }
      } catch (err) {
        setServerError(err instanceof Error ? err.message : "Search failed");
      } finally {
        setIsLoading(false);
      }
    }, 200);

    return () => window.clearTimeout(timer);
  }, [query]);

  // Filter modules client-side
  const matchingModules = useMemo(() => {
    if (!query.trim()) return [];
    return MODULES_LIST.filter(
      (m: ModuleData) =>
        m.title.toLowerCase().includes(query.toLowerCase()) ||
        m.department.toLowerCase().includes(query.toLowerCase()) ||
        m.description.toLowerCase().includes(query.toLowerCase())
    );
  }, [query]);

  const quickDestinations = useMemo(
    () => (isStudent ? STUDENT_DESTINATIONS : ADMIN_DESTINATIONS),
    [isStudent]
  );

  // Actionable items for keyboard navigation
  const actionableItems = useMemo(() => {
    if (!query.trim()) {
      return quickDestinations.map((d) => ({
        type: "quick" as const,
        href: d.href,
        id: d.id,
      }));
    }
    return [
      ...dbStudents.map((s) => ({
        type: "student" as const,
        href: isStudent
          ? "/portal/student"
          : `/modules/students?studentId=${s.id}&prn=${encodeURIComponent(s.prn)}`,
        id: s.id,
      })),
      ...dbFaculty.map((f) => ({
        type: "faculty" as const,
        href: isStudent
          ? "#"
          : currentUser?.role === "FACULTY_MEMBER" && f.id === currentUser?.staffId
            ? "/portal/faculty"
            : `/modules/faculty?staffId=${f.id}${f.employeeId ? `&employeeId=${encodeURIComponent(f.employeeId)}` : ""}`,
        id: f.id,
      })),
      ...dbProgrammes.map((p) => ({
        type: "programme" as const,
        href: "/modules/academics",
        id: p.id,
      })),
      ...dbNotices.map((n) => ({
        type: "notice" as const,
        href: `/modules/notices?noticeId=${encodeURIComponent(n.id)}`,
        id: n.id,
      })),
      ...matchingModules.map((m) => ({
        type: "module" as const,
        href: `/modules/${m.slug}`,
        id: m.slug,
      })),
    ];
  }, [query, quickDestinations, dbStudents, dbFaculty, dbProgrammes, dbNotices, matchingModules, isStudent, currentUser]);

  const navigateWithHighlight = useCallback(
    (id: string, href: string) => {
      setActivatedId(id);
      handleClose();
      if (href && href !== "#") {
        router.push(href);
      }
    },
    [handleClose, router]
  );

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (effectivePhase !== "open") return;

      if (e.key === "Escape") {
        e.preventDefault();
        handleClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          actionableItems.length > 0 ? (prev + 1) % actionableItems.length : 0
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          actionableItems.length > 0
            ? (prev - 1 + actionableItems.length) % actionableItems.length
            : 0
        );
      } else if (e.key === "Enter") {
        if (actionableItems.length > 0 && actionableItems[selectedIndex]) {
          e.preventDefault();
          const target = actionableItems[selectedIndex];
          navigateWithHighlight(target.id, target.href);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [effectivePhase, handleClose, actionableItems, selectedIndex, navigateWithHighlight]);

  if (effectivePhase === "closed") return null;

  const trimmedQuery = query.trim();
  const totalResults =
    dbStudents.length + dbFaculty.length + dbProgrammes.length + dbNotices.length + matchingModules.length;

  return (
    <div
      className="rpihm-cmd-backdrop fixed inset-0 z-50 flex items-start justify-center p-2.5 sm:p-6 md:pt-16 bg-[#070E1C]/62 backdrop-blur-sm"
      data-state={effectivePhase}
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label="CampusOS Command Search"
    >
      <div
        className="rpihm-cmd-panel relative w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-[0_24px_64px_-12px_rgba(7,14,28,0.45)] ring-1 ring-white/25 border border-slate-200/90 flex flex-col max-h-[calc(100dvh-1.25rem)] sm:max-h-[82vh]"
        data-state={effectivePhase}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top institutional gradient hairline (Navy -> Indigo -> Magenta -> RPIHM Red) */}
        <div
          className="h-[3px] w-full shrink-0 bg-gradient-to-r from-[#0B1528] via-[#402fb5] via-60% to-[#D92534]"
          aria-hidden="true"
        />

        {/* A. Institutional Command Header */}
        <div className="relative bg-gradient-to-r from-[#0B1528] via-[#0F2447] to-[#16284C] px-4 py-3 sm:px-5 sm:py-3.5 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-block h-2 w-2 rounded-full bg-[#D92534] shadow-[0_0_8px_rgba(217,37,52,0.85)]" />
              <h2 className="text-[14px] sm:text-[15px] font-bold tracking-tight text-white truncate">
                CampusOS Command Search
              </h2>
            </div>
            <p className="text-[12px] text-slate-300 truncate mt-0.5">
              Lookup students, faculty, programmes, published notices &amp; modules
            </p>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-white"
            aria-label="Close search"
          >
            <Icon name="x-mark" className="h-5 w-5" />
          </button>
        </div>

        {/* B. Dominant Search Input */}
        <div className="relative border-b border-slate-200 bg-slate-50/95 px-3.5 py-3 sm:px-5 sm:py-3.5 shrink-0">
          <div className="flex items-center gap-2.5 rounded-xl bg-white px-3.5 py-2.5 border border-slate-200 focus-within:border-[#402fb5] focus-within:ring-2 focus-within:ring-[#402fb5]/20 transition-all shadow-2xs">
            <span
              className={`inline-flex items-center justify-center h-6 w-6 rounded-md transition-transform duration-150 ${isLoading ? "scale-105" : ""
                }`}
              aria-hidden="true"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-[18px] w-[18px]"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <circle cx="10.5" cy="10.5" r="6.25" stroke="#402fb5" strokeWidth="1.9" />
                <path d="M15.2 15.2L20 20" stroke="#0B1528" strokeWidth="2.1" strokeLinecap="round" />
                <path d="M7.6 8.6C8.1 7.5 9.1 6.8 10.3 6.7" stroke="#38BDF8" strokeWidth="1.45" strokeLinecap="round" />
                <circle cx="13.2" cy="7.8" r="1.05" fill="#D92534" />
              </svg>
            </span>

            <input
              ref={inputRef}
              id="global-search-input"
              type="text"
              className="w-full bg-transparent text-[15px] font-medium text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none min-w-0"
              placeholder={
                isStudent
                  ? "Search your profile, faculty, programmes…"
                  : "Search students, PRN, faculty, programmes, modules…"
              }
              value={query}
              onChange={(e) => {
                const next = e.target.value;
                setQuery(next);
                setSelectedIndex(0);
                if (!next.trim()) {
                  setDbStudents([]);
                  setDbFaculty([]);
                  setDbProgrammes([]);
                  setIsLoading(false);
                  setServerError(null);
                }
              }}
              aria-label="Search students, faculty, programmes, modules"
              autoComplete="off"
            />

            {isLoading && (
              <span className="inline-flex items-center text-xs text-[#402fb5] shrink-0" aria-label="Searching">
                <Icon name="arrow-path" className="h-4 w-4 animate-spin" />
              </span>
            )}

            {query.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  resetSearchState();
                  setIsLoading(false);
                  inputRef.current?.focus();
                }}
                className="min-h-[32px] px-2 rounded-lg text-[12px] font-semibold text-slate-500 hover:text-slate-900 hover:bg-slate-100 active:scale-95 transition-all cursor-pointer shrink-0"
                aria-label="Clear search"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* C & D. Results / Contextual Navigation Area */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-4 min-h-[220px] pb-[max(1rem,env(safe-area-inset-bottom))]">
          {serverError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-[13px]">
              Search error: {serverError}
            </div>
          )}

          {/* Contextual Navigation when query is empty */}
          {trimmedQuery === "" && (
            <div className="rpihm-cmd-stagger space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-[12px] font-bold uppercase tracking-wider text-slate-500">
                  Quick Navigation
                </span>
                <span className="text-[12px] text-slate-400">
                  Select a workspace or type to search live records
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {quickDestinations.map((item, idx) => {
                  const isSelected = selectedIndex === idx;
                  const isActivated = activatedId === item.id;
                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      onClick={(e) => {
                        e.preventDefault();
                        navigateWithHighlight(item.id, item.href);
                      }}
                      className={`group flex items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 min-h-[44px] border transition-all duration-150 ${isActivated
                        ? "bg-[#402fb5]/12 border-[#402fb5]/50"
                        : isSelected
                          ? "bg-indigo-50/85 border-[#402fb5]/35 shadow-2xs"
                          : "bg-white border-slate-200/75 hover:bg-slate-50 hover:border-slate-300"
                        }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`p-1.5 rounded-lg shrink-0 transition-colors ${isSelected
                            ? "bg-[#0B1528] text-white"
                            : "bg-slate-100 text-[#1657D9] group-hover:bg-[#0B1528] group-hover:text-white"
                            }`}
                        >
                          <Icon name={item.icon} className="h-4 w-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[14px] font-semibold text-slate-900 truncate">
                            {item.title}
                          </span>
                          <span className="block text-[12px] text-slate-500 truncate">
                            {item.subtitle}
                          </span>
                        </span>
                      </span>
                      <Icon
                        name="chevron-right"
                        className="h-4 w-4 text-slate-400 group-hover:text-[#402fb5] group-hover:translate-x-0.5 transition-all shrink-0"
                      />
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          {/* 1. Students Directory */}
          {dbStudents.length > 0 && (
            <div className="rpihm-cmd-stagger">
              <div className="text-[12px] font-bold uppercase tracking-wider text-slate-500 mb-2 px-1 flex items-center justify-between">
                <span>{isStudent ? "My Academic Profile" : `Students (${dbStudents.length})`}</span>
                <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200/70">
                  Live Directory
                </span>
              </div>
              <div className="space-y-1.5">
                {dbStudents.map((s, idx) => {
                  const globalIdx = idx;
                  const isSelected = selectedIndex === globalIdx;
                  const targetHref = isStudent
                    ? "/portal/student"
                    : `/modules/students?studentId=${s.id}&prn=${encodeURIComponent(s.prn)}`;
                  return (
                    <Link
                      key={s.id}
                      href={targetHref}
                      onClick={(e) => {
                        e.preventDefault();
                        navigateWithHighlight(s.id, targetHref);
                      }}
                      className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 min-h-[48px] border transition-all duration-150 ${isSelected
                        ? "bg-indigo-50/85 border-[#402fb5]/40 shadow-2xs"
                        : "bg-white border-slate-200/70 hover:bg-slate-50 hover:border-slate-300"
                        }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-[#0B1528] text-white flex items-center justify-center font-bold text-xs shrink-0">
                          {s.fullName.charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <div className="text-[14px] font-bold text-slate-900 group-hover:text-[#402fb5] truncate">
                            {s.fullName}
                          </div>
                          <div className="text-[12px] text-slate-500 truncate">
                            PRN: <span className="font-mono font-medium text-slate-700">{s.prn}</span> • {s.programmeName} ({s.semesterName})
                          </div>
                        </div>
                      </div>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 shrink-0">
                        {s.rollNumber}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          {/* 2. Faculty & Staff Directory */}
          {dbFaculty.length > 0 && (
            <div className="rpihm-cmd-stagger">
              <div className="text-[12px] font-bold uppercase tracking-wider text-slate-500 mb-2 px-1 flex items-center justify-between">
                <span>Faculty & Staff ({dbFaculty.length})</span>
                <span className="text-[11px] font-semibold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-full border border-purple-200/70">
                  Staff Roster
                </span>
              </div>
              <div className="space-y-1.5">
                {dbFaculty.map((f, idx) => {
                  const globalIdx = dbStudents.length + idx;
                  const isSelected = selectedIndex === globalIdx;
                  const targetHref = isStudent
                    ? "#"
                    : currentUser?.role === "FACULTY_MEMBER" && f.id === currentUser?.staffId
                      ? "/portal/faculty"
                      : `/modules/faculty?staffId=${f.id}${f.employeeId ? `&employeeId=${encodeURIComponent(f.employeeId)}` : ""}`;
                  return (
                    <Link
                      key={f.id}
                      href={targetHref}
                      onClick={(e) => {
                        e.preventDefault();
                        navigateWithHighlight(f.id, targetHref);
                      }}
                      className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 min-h-[48px] border transition-all duration-150 ${isSelected
                        ? "bg-indigo-50/85 border-[#402fb5]/40 shadow-2xs"
                        : "bg-white border-slate-200/70 hover:bg-slate-50 hover:border-slate-300"
                        }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-purple-100 text-purple-900 border border-purple-200 flex items-center justify-center font-bold text-xs shrink-0">
                          {f.fullName.charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <div className="text-[14px] font-bold text-slate-900 group-hover:text-[#402fb5] truncate">
                            {f.fullName}
                          </div>
                          <div className="text-[12px] text-slate-500 truncate">
                            {f.designation} • {f.departmentName}
                          </div>
                        </div>
                      </div>
                      {f.employeeId && (
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-purple-50 text-purple-900 border border-purple-200 shrink-0">
                          {f.employeeId}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. Academic Programmes */}
          {dbProgrammes.length > 0 && (
            <div className="rpihm-cmd-stagger">
              <div className="text-[12px] font-bold uppercase tracking-wider text-slate-500 mb-2 px-1">
                Programmes ({dbProgrammes.length})
              </div>
              <div className="space-y-1.5">
                {dbProgrammes.map((p, idx) => {
                  const globalIdx = dbStudents.length + dbFaculty.length + idx;
                  const isSelected = selectedIndex === globalIdx;
                  return (
                    <Link
                      key={p.id}
                      href="/modules/academics"
                      onClick={(e) => {
                        e.preventDefault();
                        navigateWithHighlight(p.id, "/modules/academics");
                      }}
                      className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 min-h-[48px] border transition-all duration-150 ${isSelected
                        ? "bg-indigo-50/85 border-[#402fb5]/40 shadow-2xs"
                        : "bg-white border-slate-200/70 hover:bg-slate-50 hover:border-slate-300"
                        }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="p-2 rounded-lg bg-indigo-50 text-[#402fb5] border border-indigo-100 shrink-0">
                          <Icon name="academic-cap" className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[14px] font-bold text-slate-900 group-hover:text-[#402fb5] truncate">
                            {p.name}
                          </div>
                          <div className="text-[12px] text-slate-500 truncate">{p.departmentName}</div>
                        </div>
                      </div>
                      <span className="text-[11px] font-mono text-slate-500 shrink-0">{p.code}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4. Published Institutional Notices */}
          {dbNotices.length > 0 && (
            <div className="rpihm-cmd-stagger">
              <div className="text-[12px] font-bold uppercase tracking-wider text-slate-500 mb-2 px-1 flex items-center justify-between">
                <span>Published Notices ({dbNotices.length})</span>
                <span className="text-[11px] font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200/70">
                  Official Circulars
                </span>
              </div>
              <div className="space-y-1.5">
                {dbNotices.map((n, idx) => {
                  const globalIdx = dbStudents.length + dbFaculty.length + dbProgrammes.length + idx;
                  const isSelected = selectedIndex === globalIdx;
                  return (
                    <Link
                      key={n.id}
                      href={`/modules/notices?noticeId=${encodeURIComponent(n.id)}`}
                      onClick={(e) => {
                        e.preventDefault();
                        navigateWithHighlight(n.id, `/modules/notices?noticeId=${encodeURIComponent(n.id)}`);
                      }}
                      className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 min-h-[48px] border transition-all duration-150 ${isSelected
                        ? "bg-indigo-50/85 border-[#402fb5]/40 shadow-2xs"
                        : "bg-white border-slate-200/70 hover:bg-slate-50 hover:border-slate-300"
                        }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="p-2 rounded-lg bg-rose-50 text-[#D92534] border border-rose-100 shrink-0">
                          <Icon name="bell" className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[14px] font-bold text-slate-900 group-hover:text-[#D92534] truncate">
                            {n.title}
                          </div>
                          <div className="text-[12px] text-slate-500 truncate">
                            {n.category} • {n.priority}
                          </div>
                        </div>
                      </div>
                      <span className="text-[12px] font-medium text-[#D92534] shrink-0">View →</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          {/* 5. Core Modules */}
          {matchingModules.length > 0 && (
            <div className="rpihm-cmd-stagger">
              <div className="text-[12px] font-bold uppercase tracking-wider text-slate-500 mb-2 px-1">
                Institutional Modules ({matchingModules.length})
              </div>
              <div className="space-y-1.5">
                {matchingModules.map((m, idx) => {
                  const globalIdx = dbStudents.length + dbFaculty.length + dbProgrammes.length + dbNotices.length + idx;
                  const isSelected = selectedIndex === globalIdx;
                  const targetHref = `/modules/${m.slug}`;
                  return (
                    <Link
                      key={m.slug}
                      href={targetHref}
                      onClick={(e) => {
                        e.preventDefault();
                        navigateWithHighlight(m.slug, targetHref);
                      }}
                      className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 min-h-[48px] border transition-all duration-150 ${isSelected
                        ? "bg-indigo-50/85 border-[#402fb5]/40 shadow-2xs"
                        : "bg-white border-slate-200/70 hover:bg-slate-50 hover:border-slate-300"
                        }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="p-2 rounded-lg bg-slate-100 text-[#0B1528] group-hover:bg-[#0B1528] group-hover:text-white transition-colors shrink-0">
                          <Icon name={m.icon} className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[14px] font-bold text-slate-900 group-hover:text-[#402fb5] truncate">
                            {m.title}
                          </div>
                          <div className="text-[12px] text-slate-500 truncate">{m.department}</div>
                        </div>
                      </div>
                      <span className="text-[12px] font-medium text-[#402fb5] shrink-0">Open →</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          {/* No Results State */}
          {trimmedQuery !== "" && !isLoading && totalResults === 0 && (
            <div className="rpihm-cmd-stagger py-8 text-center">
              <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                <Icon name="search" className="h-5 w-5" />
              </div>
              <p className="text-[14px] font-semibold text-slate-800">
                No matching records found for &quot;{query}&quot;
              </p>
              <p className="text-[12px] text-slate-500 mt-1 max-w-md mx-auto">
                Try another student name, PRN, faculty name, programme, published notice, or module name.
              </p>
            </div>
          )}
        </div>

        {/* E. Unobtrusive Keyboard Guidance Footer (Desktop) */}
        <div className="hidden sm:flex items-center justify-between border-t border-slate-200 bg-slate-50/90 px-5 py-2.5 text-[12px] text-slate-500 shrink-0">
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Live Institutional Index
          </span>
          <div className="flex items-center gap-3">
            <span>
              <kbd className="font-mono bg-white px-1.5 py-0.5 rounded border border-slate-200 text-slate-700">↑↓</kbd>{" "}
              navigate
            </span>
            <span>
              <kbd className="font-mono bg-white px-1.5 py-0.5 rounded border border-slate-200 text-slate-700">↵</kbd>{" "}
              select
            </span>
            <span>
              <kbd className="font-mono bg-white px-1.5 py-0.5 rounded border border-slate-200 text-slate-700">ESC</kbd>{" "}
              close
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
