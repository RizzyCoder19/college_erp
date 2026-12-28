"use client";

import React, { useState } from "react";
import { Icon } from "@/components/common/Icon";
import { AcademicEventWithRelations } from "@/lib/dal/calendarRepository";
import { cancelCalendarEventAction, deleteCalendarEventAction } from "@/lib/actions/calendar";
import { DeletionRequestModal } from "@/components/common/DeletionRequestModal";

interface EventDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  event: AcademicEventWithRelations | null;
  userRole: string;
  readOnly?: boolean;
  onEventUpdated?: () => void;
  onEdit?: (event: AcademicEventWithRelations) => void;
}

export const EventDetailModal: React.FC<EventDetailModalProps> = ({
  isOpen,
  onClose,
  event,
  userRole,
  readOnly = false,
  onEventUpdated,
  onEdit,
}) => {
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancellationReason, setCancellationReason] = useState("");
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [deletionRequestOpen, setDeletionRequestOpen] = useState(false);

  if (!isOpen || !event) return null;

  const isAdmin = !readOnly && (userRole === "SYSTEM_ADMIN" || userRole === "ACADEMIC_ADMIN");
  const isPrincipal = !readOnly && userRole === "SYSTEM_ADMIN";

  const formatIST = (dateStr: Date | string, isAllDay: boolean, isEnd = false) => {
    const d = new Date(dateStr);
    if (isAllDay && isEnd) {
      // Half-open interval exclusive boundary: subtract 1 calendar day in IST to get last active day
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(d);
      const [y, m, dNum] = parts.split("-").map(Number);
      const lastActive = new Date(Date.UTC(y, m - 1, dNum - 1));
      const ly = lastActive.getUTCFullYear();
      const lm = String(lastActive.getUTCMonth() + 1).padStart(2, "0");
      const ld = String(lastActive.getUTCDate()).padStart(2, "0");
      const finalDay = new Date(`${ly}-${lm}-${ld}T00:00:00.000+05:30`);
      return new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(finalDay);
    }

    if (isAllDay) {
      return new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(d);
    }

    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(d);
  };

  const getEventTypePill = (type: string) => {
    switch (type) {
      case "ACADEMIC_TERM":
        return "bg-purple-50 text-purple-700 border-purple-200";
      case "HOLIDAY":
        return "bg-amber-50 text-amber-700 border-amber-200";
      case "EXAMINATION":
        return "bg-rose-50 text-rose-700 border-rose-200";
      case "CULINARY_WORKSHOP":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "GUEST_LECTURE":
        return "bg-blue-50 text-blue-700 border-blue-200";
      case "INSTITUTIONAL_EVENT":
        return "bg-indigo-50 text-indigo-700 border-indigo-200";
      case "SPORTS_CULTURAL":
        return "bg-orange-50 text-orange-700 border-orange-200";
      default:
        return "bg-slate-50 text-slate-700 border-slate-200";
    }
  };

  const handleCancelSubmit = async () => {
    if (!cancellationReason || cancellationReason.trim().length < 5) {
      setCancelError("Please provide a reason of at least 5 characters.");
      return;
    }

    setIsCancelling(true);
    setCancelError(null);
    try {
      const res = await cancelCalendarEventAction(event.id, cancellationReason);
      if (!res.success) {
        setCancelError(res.error || "Failed to cancel event");
      } else {
        setCancelModalOpen(false);
        onEventUpdated?.();
        onClose();
      }
    } catch (err: unknown) {
      setCancelError(err instanceof Error ? err.message : "Failed to cancel event");
    } finally {
      setIsCancelling(false);
    }
  };

  const handleDeleteSubmit = async () => {
    setIsDeleting(true);
    setDeleteError(null);
    try {
      const res = await deleteCalendarEventAction(event.id);
      if (!res.success) {
        setDeleteError(res.error || "Failed to delete event");
      } else {
        setDeleteModalOpen(false);
        onEventUpdated?.();
        onClose();
      }
    } catch (err: unknown) {
      setDeleteError(err instanceof Error ? err.message : "Failed to delete event");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
        <div className="relative w-full max-w-lg overflow-hidden bg-white rounded-2xl shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
          {/* Header */}
          <div className="flex items-start justify-between p-6 border-b border-slate-100 bg-slate-50/50">
            <div className="space-y-1.5 pr-6">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`text-[12px] font-bold px-2.5 py-0.5 rounded-full border ${getEventTypePill(event.eventType)}`}>
                  {event.eventType.replace(/_/g, " ")}
                </span>
                <span className="text-[12px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                  {event.targetAudience === "CAMPUS_WIDE" ? "Campus-Wide" : `Dept: ${event.department?.code || "Scoped"}`}
                </span>
                {event.status === "CANCELLED" && (
                  <span className="text-[12px] font-bold px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 border border-rose-200">
                    Cancelled
                  </span>
                )}
                {event.status === "DRAFT" && (
                  <span className="text-[12px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-200">
                    Draft
                  </span>
                )}
                {event.status === "PUBLISHED" && (
                  <span className="text-[12px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200">
                    Confirmed
                  </span>
                )}
              </div>
              <h2 className="text-xl font-bold text-[#0B1528] tracking-tight font-serif mt-1">
                {event.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close event details"
              className="p-1.5 text-slate-400 rounded-lg hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <Icon name="x-mark" className="w-5 h-5" />
            </button>
          </div>

          {/* Body */}
          <div className="p-6 space-y-4 text-sm text-slate-600">
            {/* Date / Time */}
            <div className="flex items-start space-x-3 p-3.5 rounded-xl bg-slate-50 border border-slate-100">
              <Icon name="clock" className="w-5 h-5 text-[#1657D9] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-slate-800">
                  {formatIST(event.startDate, event.isAllDay)}
                  {event.startDate !== event.endDate && ` — ${formatIST(event.endDate, event.isAllDay, true)}`}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {event.isAllDay ? "All-day schedule (IST)" : "Standard instructional hours (Asia/Kolkata)"}
                </p>
              </div>
            </div>

            {/* Location */}
            {event.location && (
              <div className="flex items-center space-x-3 px-1">
                <Icon name="building-storefront" className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="text-slate-700 font-medium">{event.location}</span>
              </div>
            )}

            {/* Description */}
            {event.description && (
              <div className="p-3 rounded-xl bg-white border border-slate-200 text-slate-700 leading-relaxed text-xs">
                {event.description}
              </div>
            )}

            {/* Cancellation Notice if Cancelled */}
            {event.status === "CANCELLED" && (
              <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200 text-rose-900 text-xs space-y-1">
                <div className="flex items-center space-x-1.5 font-bold text-rose-800">
                  <Icon name="exclamation-triangle" className="w-4 h-4" />
                  <span>Institutional Cancellation Notice</span>
                </div>
                <p className="text-rose-700 pl-5">
                  &ldquo;{event.cancellationReason}&rdquo;
                </p>
                {event.cancelledBy && (
                  <p className="text-[11px] text-rose-600 pl-5 pt-1">
                    Cancelled by {event.cancelledBy.fullName} on {new Date(event.cancelledAt || "").toLocaleDateString("en-IN")}
                  </p>
                )}
              </div>
            )}

            {/* Provenance */}
            <div className="text-[11px] text-slate-400 pt-2 border-t border-slate-100 flex items-center justify-between">
              <span>Created by {event.createdBy?.fullName || "Staff"}</span>
              <span>{event.academicYear?.code || "AY 2026-27"}</span>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-between p-4 px-6 border-t border-slate-100 bg-slate-50/70">
            <div className="flex items-center space-x-2">
              {isAdmin && event.status !== "CANCELLED" && onEdit && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEdit(event);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                >
                  Edit
                </button>
              )}
              {isAdmin && event.status !== "CANCELLED" && (
                <button
                  type="button"
                  onClick={() => setCancelModalOpen(true)}
                  className="px-3 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                >
                  Cancel Event
                </button>
              )}
              {isPrincipal ? (
                <button
                  type="button"
                  onClick={() => setDeleteModalOpen(true)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 text-slate-700 hover:text-rose-700 text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                >
                  Delete
                </button>
              ) : isAdmin ? (
                <button
                  type="button"
                  onClick={() => setDeletionRequestOpen(true)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                >
                  Request Deletion
                </button>
              ) : null}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>

      {/* Cancellation Reason Modal */}
      {cancelModalOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="w-full max-w-md p-6 bg-white rounded-2xl shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center space-x-2 text-rose-700">
              <Icon name="exclamation-triangle" className="w-5 h-5" />
              <h3 className="font-bold text-slate-900 text-base">Cancel Academic Event</h3>
            </div>
            <p className="text-xs text-slate-600">
              Provide an official institutional justification reason for cancelling &ldquo;{event.title}&rdquo;.
              This note will be preserved in the administrative audit record.
            </p>
            <div>
              <textarea
                value={cancellationReason}
                onChange={(e) => setCancellationReason(e.target.value)}
                placeholder="Reason for cancellation (at least 5 characters)..."
                rows={3}
                className="w-full p-2.5 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-[#1657D9]"
              />
              {cancelError && <p className="text-xs text-rose-600 mt-1">{cancelError}</p>}
            </div>
            <div className="flex justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setCancelModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleCancelSubmit}
                disabled={isCancelling}
                className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-xs transition-all"
              >
                {isCancelling ? "Cancelling..." : "Confirm Cancellation"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Principal Direct Deletion Confirmation Modal */}
      {deleteModalOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="w-full max-w-md p-6 bg-white rounded-2xl shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center space-x-2 text-rose-700">
              <Icon name="trash" className="w-5 h-5" />
              <h3 className="font-bold text-slate-900 text-base">Permanent Event Deletion</h3>
            </div>
            <p className="text-xs text-slate-600">
              Are you sure you want to permanently delete &ldquo;{event.title}&rdquo;?
              Past published events are protected by retention policy and cannot be purged.
            </p>
            {deleteError && <p className="text-xs text-rose-600">{deleteError}</p>}
            <div className="flex justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleDeleteSubmit}
                disabled={isDeleting}
                className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-xs transition-all"
              >
                {isDeleting ? "Deleting..." : "Permanently Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HOD Deletion Request Modal */}
      {deletionRequestOpen && (
        <DeletionRequestModal
          isOpen={deletionRequestOpen}
          onClose={() => setDeletionRequestOpen(false)}
          entityType="ACADEMIC_EVENT"
          targetRecordId={event.id}
          targetRecordSummary={`${event.title} (${event.eventType})`}
          onSubmitted={() => {
            setDeletionRequestOpen(false);
            onEventUpdated?.();
            onClose();
          }}
        />
      )}
    </>
  );
};
