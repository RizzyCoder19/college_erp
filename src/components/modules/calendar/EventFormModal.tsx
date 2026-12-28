"use client";

import React, { useState, useEffect } from "react";
import { Icon } from "@/components/common/Icon";
import {
  AcademicEventWithRelations,
  EventType,
  TargetAudience,
} from "@/lib/dal/calendarRepository";
import {
  createCalendarEventAction,
  updateCalendarEventAction,
} from "@/lib/actions/calendar";

interface DepartmentOption {
  id: string;
  name: string;
  code: string;
}

interface EventFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
  initialData?: AcademicEventWithRelations | null;
  departments: DepartmentOption[];
  preselectedDate?: Date | null;
}

const EVENT_TYPES: Array<{ value: EventType; label: string }> = [
  { value: "ACADEMIC_TERM", label: "Academic Term Window" },
  { value: "HOLIDAY", label: "Institutional Holiday" },
  { value: "EXAMINATION", label: "Examination Period" },
  { value: "CULINARY_WORKSHOP", label: "Culinary & Kitchen Workshop" },
  { value: "GUEST_LECTURE", label: "Masterclass & Guest Lecture" },
  { value: "INSTITUTIONAL_EVENT", label: "Institutional Ceremony / Meeting" },
  { value: "SPORTS_CULTURAL", label: "Cultural & Sports Event" },
];

const AUDIENCES: Array<{ value: TargetAudience; label: string }> = [
  { value: "CAMPUS_WIDE", label: "Campus-Wide (All Departments & Batches)" },
  { value: "DEPARTMENT_SCOPED", label: "Department-Scoped" },
];

/**
 * Returns date as YYYY-MM-DD in Asia/Kolkata timezone
 */
function formatDateToISTInput(d: Date | string): string {
  const date = new Date(d);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
  return parts; // en-CA formats as YYYY-MM-DD
}

/**
 * Returns time as HH:mm in Asia/Kolkata timezone
 */
function formatTimeToISTInput(d: Date | string): string {
  const date = new Date(d);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
  return parts; // en-GB formats as HH:mm
}

/**
 * Subtracts calendar days in Asia/Kolkata space (for converting persisted exclusive end to inclusive form end)
 */
function subtractDaysFromISTDate(d: Date | string, days: number): Date {
  const date = new Date(d);
  const istDateStr = formatDateToISTInput(date); // YYYY-MM-DD
  const [y, m, dNum] = istDateStr.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1, dNum - days));
  const ty = target.getUTCFullYear();
  const tm = String(target.getUTCMonth() + 1).padStart(2, "0");
  const td = String(target.getUTCDate()).padStart(2, "0");
  return new Date(`${ty}-${tm}-${td}T00:00:00.000+05:30`);
}

export const EventFormModal: React.FC<EventFormModalProps> = ({
  isOpen,
  onClose,
  onSaved,
  initialData,
  departments,
  preselectedDate,
}) => {
  const isEditing = Boolean(initialData);

  const defaultDateStr = preselectedDate
    ? formatDateToISTInput(preselectedDate)
    : formatDateToISTInput(new Date());

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [eventType, setEventType] = useState<EventType>("ACADEMIC_TERM");
  const [targetAudience, setTargetAudience] = useState<TargetAudience>("CAMPUS_WIDE");
  const [departmentId, setDepartmentId] = useState<string>("");
  const [location, setLocation] = useState("");
  const [isAllDay, setIsAllDay] = useState(true);
  const [status, setStatus] = useState<"PUBLISHED" | "DRAFT">("PUBLISHED");

  // Date and Time inputs
  const [startDateStr, setStartDateStr] = useState(defaultDateStr);
  const [startTimeStr, setStartTimeStr] = useState("09:00");
  const [endDateStr, setEndDateStr] = useState(defaultDateStr);
  const [endTimeStr, setEndTimeStr] = useState("17:00");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Initialize or reset form state
  useEffect(() => {
    if (initialData) {
      setTitle(initialData.title);
      setDescription(initialData.description || "");
      setEventType(initialData.eventType as EventType);
      setTargetAudience(initialData.targetAudience as TargetAudience);
      setDepartmentId(initialData.departmentId || "");
      setLocation(initialData.location || "");
      setIsAllDay(initialData.isAllDay);
      setStatus(initialData.status === "DRAFT" ? "DRAFT" : "PUBLISHED");

      if (initialData.isAllDay) {
        setStartDateStr(formatDateToISTInput(initialData.startDate));
        // End date in DB is exclusive midnight IST; subtract 1 calendar day to get inclusive final occupied day
        const inclusiveEndDate = subtractDaysFromISTDate(initialData.endDate, 1);
        setEndDateStr(formatDateToISTInput(inclusiveEndDate));
      } else {
        setStartDateStr(formatDateToISTInput(initialData.startDate));
        setStartTimeStr(formatTimeToISTInput(initialData.startDate));
        setEndDateStr(formatDateToISTInput(initialData.endDate));
        setEndTimeStr(formatTimeToISTInput(initialData.endDate));
      }
    } else {
      const initDate = preselectedDate ? formatDateToISTInput(preselectedDate) : formatDateToISTInput(new Date());
      setTitle("");
      setDescription("");
      setEventType("ACADEMIC_TERM");
      setTargetAudience("CAMPUS_WIDE");
      setDepartmentId("");
      setLocation("");
      setIsAllDay(true);
      setStatus("PUBLISHED");
      setStartDateStr(initDate);
      setStartTimeStr("09:00");
      setEndDateStr(initDate);
      setEndTimeStr("17:00");
    }
    setErrorMessage(null);
  }, [initialData, preselectedDate, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!title.trim() || title.trim().length < 3) {
      setErrorMessage("Event title must be at least 3 characters long.");
      return;
    }

    if (targetAudience === "DEPARTMENT_SCOPED" && !departmentId) {
      setErrorMessage("Please select an academic department for department-scoped events.");
      return;
    }

    // Build ISO timestamps in Asia/Kolkata (+05:30)
    let startIso: string;
    let endIso: string;

    if (isAllDay) {
      if (!startDateStr || !endDateStr) {
        setErrorMessage("Please specify both start and end dates.");
        return;
      }
      if (startDateStr > endDateStr) {
        setErrorMessage("End date cannot precede start date.");
        return;
      }
      // Pass inclusive start and end dates in IST; server normalizes to exclusive half-open interval
      startIso = `${startDateStr}T00:00:00+05:30`;
      endIso = `${endDateStr}T00:00:00+05:30`;
    } else {
      if (!startDateStr || !startTimeStr || !endDateStr || !endTimeStr) {
        setErrorMessage("Please specify start and end dates and times.");
        return;
      }
      startIso = `${startDateStr}T${startTimeStr}:00+05:30`;
      endIso = `${endDateStr}T${endTimeStr}:00+05:30`;

      if (new Date(startIso).getTime() >= new Date(endIso).getTime()) {
        setErrorMessage("Event end time must strictly be after start time.");
        return;
      }
    }

    setIsSubmitting(true);

    try {
      if (isEditing && initialData) {
        const res = await updateCalendarEventAction(initialData.id, {
          title: title.trim(),
          description: description.trim() || null,
          eventType,
          targetAudience,
          departmentId: targetAudience === "DEPARTMENT_SCOPED" ? departmentId : null,
          location: location.trim() || null,
          isAllDay,
          startDate: startIso,
          endDate: endIso,
          status,
        });

        if (!res.success) {
          setErrorMessage(res.error || "Failed to update calendar event.");
          setIsSubmitting(false);
          return;
        }
      } else {
        const res = await createCalendarEventAction({
          title: title.trim(),
          description: description.trim() || null,
          eventType,
          targetAudience,
          departmentId: targetAudience === "DEPARTMENT_SCOPED" ? departmentId : null,
          location: location.trim() || null,
          isAllDay,
          startDate: startIso,
          endDate: endIso,
          status,
        });

        if (!res.success) {
          setErrorMessage(res.error || "Failed to create calendar event.");
          setIsSubmitting(false);
          return;
        }
      }

      setIsSubmitting(false);
      onSaved();
      onClose();
    } catch (err: unknown) {
      setIsSubmitting(false);
      setErrorMessage(err instanceof Error ? err.message : "An unexpected server error occurred.");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#0B1528] p-5 text-white flex items-center justify-between border-b border-[#16243E] shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-[#1657D9] flex items-center justify-center font-bold text-white shadow-md">
              <Icon name="calendar" className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white tracking-wide">
                {isEditing ? "Edit Academic Event" : "Schedule New Academic Event"}
              </h2>
              <p className="text-xs text-slate-400">
                Institutional timetable, term, exam & culinary event scheduling
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800/80 transition-colors cursor-pointer"
            aria-label="Close dialog"
          >
            <Icon name="x-mark" className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
          {errorMessage && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center space-x-2">
              <Icon name="exclamation-triangle" className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Title */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Event Title <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. End-Term Practical Examinations / Patisserie Masterclass"
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#1657D9]/20 focus:border-[#1657D9] transition-colors"
            />
          </div>

          {/* Type & Audience Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Event Category <span className="text-rose-500">*</span>
              </label>
              <select
                value={eventType}
                onChange={(e) => setEventType(e.target.value as EventType)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:ring-2 focus:ring-[#1657D9]/20 focus:border-[#1657D9] transition-colors"
              >
                {EVENT_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Target Audience <span className="text-rose-500">*</span>
              </label>
              <select
                value={targetAudience}
                onChange={(e) => {
                  const val = e.target.value as TargetAudience;
                  setTargetAudience(val);
                  if (val !== "DEPARTMENT_SCOPED") {
                    setDepartmentId("");
                  }
                }}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:ring-2 focus:ring-[#1657D9]/20 focus:border-[#1657D9] transition-colors"
              >
                {AUDIENCES.map((a) => (
                  <option key={a.value} value={a.value}>
                    {a.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Department Select if DEPARTMENT_SCOPED */}
          {targetAudience === "DEPARTMENT_SCOPED" && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Department Scope <span className="text-rose-500">*</span>
              </label>
              <select
                required
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:ring-2 focus:ring-[#1657D9]/20 focus:border-[#1657D9] transition-colors"
              >
                <option value="">Select academic department...</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.code})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Location & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Campus Venue / Lab / Kitchen
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Basic Training Kitchen (BTK) / Main Auditorium"
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#1657D9]/20 focus:border-[#1657D9] transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Publication Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value === "DRAFT" ? "DRAFT" : "PUBLISHED")}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:ring-2 focus:ring-[#1657D9]/20 focus:border-[#1657D9] transition-colors"
              >
                <option value="PUBLISHED">Published</option>
                <option value="DRAFT">Draft (Admin only)</option>
              </select>
            </div>
          </div>

          {/* All Day Toggle */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div>
              <span className="text-xs font-bold text-slate-800">All-Day / Multi-Day Event</span>
              <p className="text-[11px] text-slate-500">
                Mark full-day workshops, terms, holidays or date windows without specific clock hours
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={isAllDay}
                onChange={(e) => setIsAllDay(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#1657D9]"></div>
            </label>
          </div>

          {/* Date & Time Selectors */}
          {isAllDay ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Start Date <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={startDateStr}
                  onChange={(e) => {
                    setStartDateStr(e.target.value);
                    if (e.target.value > endDateStr) {
                      setEndDateStr(e.target.value);
                    }
                  }}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#1657D9]/20 focus:border-[#1657D9] transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  End Date (Inclusive) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  min={startDateStr}
                  value={endDateStr}
                  onChange={(e) => setEndDateStr(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#1657D9]/20 focus:border-[#1657D9] transition-colors"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Start Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={startDateStr}
                    onChange={(e) => setStartDateStr(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#1657D9]/20 focus:border-[#1657D9] transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Start Time (IST) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="time"
                    required
                    value={startTimeStr}
                    onChange={(e) => setStartTimeStr(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#1657D9]/20 focus:border-[#1657D9] transition-colors"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    End Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    min={startDateStr}
                    value={endDateStr}
                    onChange={(e) => setEndDateStr(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#1657D9]/20 focus:border-[#1657D9] transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    End Time (IST) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="time"
                    required
                    value={endTimeStr}
                    onChange={(e) => setEndTimeStr(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#1657D9]/20 focus:border-[#1657D9] transition-colors"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Event Description & Notes
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Provide schedule details, invited chefs, materials required, or participation instructions..."
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#1657D9]/20 focus:border-[#1657D9] transition-colors"
            />
          </div>

          {/* Form Actions */}
          <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 bg-[#1657D9] hover:bg-[#1346af] disabled:opacity-50 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center space-x-2 transition-all cursor-pointer"
            >
              {isSubmitting ? (
                <span>Saving...</span>
              ) : (
                <>
                  <Icon name="check" className="w-4 h-4" />
                  <span>{isEditing ? "Save Changes" : "Schedule Event"}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
