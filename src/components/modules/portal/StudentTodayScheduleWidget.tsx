"use client";

import React, { useState, useEffect, useMemo } from "react";
import { Icon } from "@/components/common/Icon";
import { StudentSelfTimetableData } from "@/lib/actions/portalStudent";
import { parseTimeToMinutes } from "@/lib/services/workloadService";

interface StudentTodayScheduleWidgetProps {
  timetable: StudentSelfTimetableData | null;
  isLoading: boolean;
  error: string | null;
  onViewFullSchedule?: () => void;
}

export const ACADEMIC_DAYS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"] as const;
export type AcademicDay = (typeof ACADEMIC_DAYS)[number];
export type DisplayDay = AcademicDay | "SUNDAY";

export interface CampusTimeRef {
  academicDay: AcademicDay | null; // null on Sunday / non-instructional
  dayOfWeek: string; // "MONDAY", "SUNDAY", etc.
  isSunday: boolean;
  clockMinutes: number; // 0..1439 in Asia/Kolkata
  timeString: string; // "HH:mm" in Asia/Kolkata
  campusDateString: string; // "YYYY-MM-DD" in Asia/Kolkata
}

/**
 * Pure helper: Computes campus-local date, weekday, and clock minutes in Asia/Kolkata.
 * Accepts an explicit instant/Date for deterministic testing and timezone verification.
 */
export function getCampusTime(dateInput: Date | string | number = new Date()): CampusTimeRef {
  const d = typeof dateInput === "object" ? dateInput : new Date(dateInput);

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "numeric",
    minute: "numeric",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(d);
  let weekdayStr = "";
  let year = "";
  let month = "";
  let day = "";
  let hour = 0;
  let minute = 0;

  for (const part of parts) {
    if (part.type === "weekday") weekdayStr = part.value.toUpperCase();
    if (part.type === "year") year = part.value;
    if (part.type === "month") month = part.value;
    if (part.type === "day") day = part.value;
    if (part.type === "hour") hour = parseInt(part.value, 10);
    if (part.type === "minute") minute = parseInt(part.value, 10);
  }

  const isSunday = weekdayStr === "SUNDAY";
  const academicDay = isSunday ? null : (weekdayStr as AcademicDay);
  const clockMinutes = hour * 60 + minute;
  const timeString = `${hour.toString().padStart(2, "0")}:${minute.toString().padStart(2, "0")}`;
  const campusDateString = `${year}-${month}-${day}`;

  return {
    academicDay,
    dayOfWeek: weekdayStr,
    isSunday,
    clockMinutes,
    timeString,
    campusDateString,
  };
}

// Pure helper: Derive reliable live status for a class using standard continuous interval [start, end)
export function deriveClassLiveStatus(
  startTime: string,
  endTime: string,
  day: AcademicDay,
  currentCampusDay: AcademicDay | null,
  currentCampusMinutes?: number
): { label: "Scheduled" | "Upcoming" | "In Progress" | "Completed"; badge: string } {
  // If today on campus is not an academic day (e.g. Sunday) or selected day is not today, class is Scheduled
  if (!currentCampusDay || day !== currentCampusDay) {
    return { label: "Scheduled", badge: "bg-slate-100 text-slate-700 border-slate-200" };
  }

  const nowMinutes = currentCampusMinutes !== undefined
    ? currentCampusMinutes
    : getCampusTime().clockMinutes;
  const startMin = parseTimeToMinutes(startTime);
  const endMin = parseTimeToMinutes(endTime);

  if (startMin === null || endMin === null) {
    return { label: "Scheduled", badge: "bg-slate-100 text-slate-700 border-slate-200" };
  }

  // Standard continuous interval: startMin <= nowMinutes < endMin
  if (nowMinutes < startMin) {
    return { label: "Upcoming", badge: "bg-blue-50 text-[#1657D9] border-blue-200" };
  } else if (nowMinutes >= startMin && nowMinutes < endMin) {
    return { label: "In Progress", badge: "bg-emerald-50 text-emerald-700 border-emerald-300 font-bold animate-pulse" };
  } else {
    return { label: "Completed", badge: "bg-slate-100 text-slate-500 border-slate-200 line-through decoration-slate-300" };
  }
}

// Session type theme helper
export function getSessionTypeTheme(sessionType: string) {
  switch (sessionType) {
    case "PRACTICAL_LAB":
    case "PRACTICAL_KITCHEN":
      return {
        pill: "bg-emerald-50 text-emerald-800 border-emerald-200",
        timeBorder: "border-l-4 border-l-emerald-600",
      };
    case "TUTORIAL":
      return {
        pill: "bg-purple-50 text-purple-800 border-purple-200",
        timeBorder: "border-l-4 border-l-purple-600",
      };
    case "THEORY":
    default:
      return {
        pill: "bg-blue-50 text-blue-800 border-blue-200",
        timeBorder: "border-l-4 border-l-[#1657D9]",
      };
  }
}

export const StudentTodayScheduleWidget: React.FC<StudentTodayScheduleWidgetProps> = ({
  timetable,
  isLoading,
  error,
  onViewFullSchedule,
}) => {
  // Correction A & D: State-driven campus time reference in Asia/Kolkata with live synchronization
  const [campusTime, setCampusTime] = useState<CampusTimeRef>(() => getCampusTime());

  // Correction D: Periodically refresh campus time to detect midnight date transitions
  useEffect(() => {
    const timer = setInterval(() => {
      setCampusTime(getCampusTime());
    }, 30000); // 30-second interval: accurate and lightweight
    return () => clearInterval(timer);
  }, []);

  // Correction B: Sunday never resolves to Monday; explicitly SUNDAY if Sunday
  const todayDay: DisplayDay = campusTime.isSunday ? "SUNDAY" : (campusTime.academicDay || "MONDAY");

  // Selected day state
  const [selectedDay, setSelectedDay] = useState<DisplayDay>(todayDay);

  // Sync selectedDay on midnight day transition if viewing today
  const prevTodayRef = React.useRef(todayDay);
  useEffect(() => {
    if (prevTodayRef.current !== todayDay) {
      if (selectedDay === prevTodayRef.current) {
        setSelectedDay(todayDay);
      }
      prevTodayRef.current = todayDay;
    }
  }, [todayDay, selectedDay]);

  // Filter and sort entries for selected day (exclude CANCELLED). Empty on SUNDAY
  const dayEntries = useMemo(() => {
    if (!timetable || !timetable.entries || selectedDay === "SUNDAY") return [];
    return timetable.entries
      .filter((e) => e.dayOfWeek === selectedDay && e.status !== "CANCELLED")
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [timetable, selectedDay]);

  // Derive reliable live status for a class
  function getClassStatus(startTime: string, endTime: string, day: AcademicDay) {
    return deriveClassLiveStatus(startTime, endTime, day, campusTime.academicDay, campusTime.clockMinutes);
  }

  const isToday = selectedDay === todayDay;

  return (
    <div className="bg-card-comfort rounded-xl border border-comfort p-6 shadow-2xs space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <div className="flex items-center space-x-2">
            <h2 className="text-base font-bold text-slate-900 flex items-center space-x-2">
              <Icon name="calendar" className="h-5 w-5 text-[#1657D9]" />
              <span>Today&apos;s Class Schedule &amp; Agenda</span>
            </h2>
            {isToday && !campusTime.isSunday && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-[#1657D9]">
                Live Day
              </span>
            )}
            {campusTime.isSunday && selectedDay === "SUNDAY" && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                Non-Instructional Day
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {timetable?.placement
              ? `${timetable.placement.divisionName} • Semester ${timetable.placement.semesterNumber} • ${timetable.placement.academicYearName}`
              : "Active Academic Cohort Schedule"}
          </p>
        </div>

        {/* Day selector pills */}
        <div className="flex items-center space-x-1 bg-slate-100 p-1 rounded-lg border border-slate-200/80 self-start sm:self-auto overflow-x-auto max-w-full">
          {campusTime.isSunday && (
            <button
              type="button"
              onClick={() => setSelectedDay("SUNDAY")}
              className={`relative px-2.5 py-1 rounded text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                selectedDay === "SUNDAY"
                  ? "bg-white text-amber-800 shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <span>Sun</span>
              <span className="absolute -top-1 -right-0.5 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-white" title="Today (Non-Instructional)" />
            </button>
          )}
          {ACADEMIC_DAYS.map((day) => {
            const isDayToday = !campusTime.isSunday && day === campusTime.academicDay;
            const isSelected = selectedDay === day;
            return (
              <button
                key={day}
                type="button"
                onClick={() => setSelectedDay(day)}
                className={`relative px-2.5 py-1 rounded text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                  isSelected
                    ? "bg-white text-[#1657D9] shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <span>{day.slice(0, 3)}</span>
                {isDayToday && (
                  <span className="absolute -top-1 -right-0.5 w-2 h-2 rounded-full bg-[#1657D9] ring-2 ring-white" title="Today" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* State 1: Loading */}
      {isLoading && (
        <div className="p-8 text-center text-sm text-slate-500 flex flex-col items-center justify-center space-y-2">
          <div className="h-6 w-6 border-2 border-slate-300 border-t-[#1657D9] rounded-full animate-spin" />
          <span>Loading published class schedule...</span>
        </div>
      )}

      {/* State 5: Retrieval Error */}
      {!isLoading && error && (
        <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-900 flex items-start space-x-2">
          <Icon name="exclamation-circle" className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">Schedule Notice: </span>
            <span>{error}</span>
          </div>
        </div>
      )}

      {/* Correction B - State 0: Sunday Non-Instructional Day */}
      {!isLoading && !error && selectedDay === "SUNDAY" && (
        <div className="p-8 text-center border border-dashed border-amber-200/80 bg-amber-50/40 rounded-xl space-y-3">
          <div className="h-12 w-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto border border-amber-200">
            <Icon name="calendar" className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-slate-900">
              Sunday — Campus Closed / Non-Instructional Day
            </h3>
            <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
              Academic classes and practical labs are scheduled Monday through Saturday. No instructional sessions are conducted on Sunday.
            </p>
          </div>
          <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
            <span className="text-[11px] font-medium text-slate-500 bg-white px-3 py-1 rounded-full border border-slate-200">
              Campus Time (Asia/Kolkata): {campusTime.timeString}
            </span>
            <button
              type="button"
              onClick={() => setSelectedDay("MONDAY")}
              className="text-[11px] font-bold text-[#1657D9] hover:underline cursor-pointer bg-blue-50 px-3 py-1 rounded-full border border-blue-200"
            >
              Preview Monday Schedule &rarr;
            </button>
          </div>
        </div>
      )}

      {/* State 4: No timetable published yet (empty timetable object or 0 total entries) */}
      {!isLoading && !error && selectedDay !== "SUNDAY" && timetable && timetable.entries.length === 0 && (
        <div className="p-8 text-center border border-dashed border-slate-200 bg-slate-50/50 rounded-xl space-y-2">
          <div className="h-12 w-12 rounded-xl bg-blue-50 text-[#1657D9] flex items-center justify-center mx-auto border border-blue-100">
            <Icon name="calendar" className="h-6 w-6" />
          </div>
          <h3 className="text-sm font-bold text-slate-900">
            No Timetable Published
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            No timetable has been published for your current semester and division yet. Published schedules will appear here automatically once finalized by the Academic Office.
          </p>
        </div>
      )}

      {/* State 3: Timetable exists, but no classes scheduled for selected day */}
      {!isLoading && !error && selectedDay !== "SUNDAY" && timetable && timetable.entries.length > 0 && dayEntries.length === 0 && (
        <div className="p-8 text-center border border-dashed border-slate-200 bg-slate-50/50 rounded-xl space-y-2">
          <div className="h-10 w-10 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <Icon name="calendar" className="h-5 w-5" />
          </div>
          <h3 className="text-sm font-bold text-slate-800">
            No classes scheduled for {selectedDay.toLowerCase()}.
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            {isToday
              ? "You have no scheduled lectures or lab sessions today. Enjoy your day!"
              : `No timetable sessions are scheduled for ${selectedDay.toLowerCase()}.`}
          </p>
        </div>
      )}

      {/* State 2: Classes scheduled for selected day */}
      {!isLoading && !error && selectedDay !== "SUNDAY" && dayEntries.length > 0 && (
        <div className="space-y-3">
          {dayEntries.map((slot) => {
            const status = getClassStatus(slot.startTime, slot.endTime, selectedDay as AcademicDay);
            const theme = getSessionTypeTheme(slot.sessionType);

            return (
              <div
                key={slot.id}
                className={`p-4 rounded-xl border border-slate-200 bg-white hover:border-[#1657D9]/40 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs ${theme.timeBorder}`}
              >
                <div className="flex items-start sm:items-center space-x-3.5">
                  <div className="bg-blue-50 text-[#1657D9] rounded-lg px-3 py-2 text-center min-w-[96px] border border-blue-200/60 font-mono text-xs font-bold shrink-0">
                    {slot.startTime} – {slot.endTime}
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-bold text-xs text-[#1657D9]">{slot.subject.code}</span>
                      <h4 className="font-bold text-sm text-slate-900 leading-snug">{slot.subject.title}</h4>
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${theme.pill}`}>
                        {slot.sessionType}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mt-1">
                      <span>👨‍🏫 {slot.staffName || "Faculty Assigned"}</span>
                      <span>
                        📍 {slot.room ? `Room ${slot.room}` : "Location TBA"}
                      </span>
                      {slot.subject.credits > 0 && (
                        <span className="text-[11px] text-slate-400 font-mono">
                          {slot.subject.credits} Credits
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center space-x-2 self-end sm:self-center">
                  <span className={`text-[11px] px-2.5 py-1 rounded-full font-semibold border ${status.badge}`}>
                    {status.label}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Footer Link to Full Weekly Schedule */}
      {onViewFullSchedule && (
        <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
          <span className="text-slate-400">
            {selectedDay === "SUNDAY" ? "0 sessions on sunday" : `${dayEntries.length} ${dayEntries.length === 1 ? "session" : "sessions"} on ${selectedDay.toLowerCase()}`}
          </span>
          <button
            type="button"
            onClick={onViewFullSchedule}
            className="font-semibold text-[#1657D9] hover:text-blue-800 flex items-center space-x-1 cursor-pointer"
          >
            <span>View Full Weekly Timetable</span>
            <Icon name="chevron-right" className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
