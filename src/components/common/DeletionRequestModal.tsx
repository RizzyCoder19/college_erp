"use client";

import React, { useState, useEffect, useTransition } from "react";
import { Icon } from "@/components/common/Icon";
import {
  submitDeletionRequestAction,
  inspectTargetEntityAction,
} from "@/lib/actions/deletionRequests";
import type { DeletionEntityType } from "@/lib/dal/deletionRequestRepository";
import type { TargetEntityDetails } from "@/lib/services/deletionRequestService";

interface DeletionRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  entityType: DeletionEntityType;
  targetRecordId: string;
  targetRecordSummary?: string;
  onSubmitted?: () => void;
}

export const DeletionRequestModal: React.FC<DeletionRequestModalProps> = ({
  isOpen,
  onClose,
  entityType,
  targetRecordId,
  targetRecordSummary,
  onSubmitted,
}) => {
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [inspection, setInspection] = useState<TargetEntityDetails | null>(null);
  const [isInspecting, startInspectTransition] = useTransition();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose, isSubmitting]);

  // Reset state and inspect target entity on open
  useEffect(() => {
    if (isOpen && targetRecordId) {
      setReason("");
      setErrorMessage(null);
      setSuccessMessage(null);
      setInspection(null);

      startInspectTransition(async () => {
        try {
          const res = await inspectTargetEntityAction(entityType, targetRecordId);
          if (res.success && res.data) {
            setInspection(res.data);
          } else {
            setErrorMessage(res.error || "Failed to inspect target entity.");
          }
        } catch {
          setErrorMessage("Failed to inspect target entity.");
        }
      });
    }
  }, [isOpen, entityType, targetRecordId]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 5) {
      setErrorMessage("Please provide a justification reason (at least 5 characters).");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const res = await submitDeletionRequestAction({
        entityType,
        targetRecordId,
        reason: reason.trim(),
      });

      if (!res.success) {
        setErrorMessage(res.error || "Failed to submit deletion request.");
        setIsSubmitting(false);
        return;
      }

      setSuccessMessage(
        "Institutional deletion request submitted successfully. It has been routed to the Principal for formal review and authorization."
      );
      setTimeout(() => {
        if (onSubmitted) onSubmitted();
        onClose();
      }, 1400);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to submit deletion request."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const entityLabel =
    entityType === "STUDENT"
      ? "Student Record"
      : entityType === "STAFF"
      ? "Faculty / Staff Record"
      : "Academic Division";

  const displaySummary =
    inspection?.summary || targetRecordSummary || targetRecordId;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`Request Deletion for ${entityLabel}`}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-6">
          {/* Header */}
          <div className="flex items-center space-x-3 text-amber-600 mb-4">
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
              <Icon name="shield-check" className="h-6 w-6 text-amber-600" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Institutional Deletion Request
              </h3>
              <p className="text-xs text-slate-500">
                Governance Workflow • Requires Principal Authorization
              </p>
            </div>
          </div>

          {/* Institutional Governance Notice */}
          <div className="p-3.5 mb-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1">
            <div className="font-semibold text-slate-800 flex items-center gap-1.5">
              <span>Notice to Department Administrator:</span>
            </div>
            <p>
              Under CampusOS administrative governance, records cannot be deleted directly by Department Heads. Submitting this request creates a formal proposal that will be reviewed and decided by the <strong>Principal (System Admin)</strong>.
            </p>
          </div>

          {/* Target Entity Summary */}
          <div className="mb-4 p-3.5 rounded-xl bg-slate-100/70 border border-slate-200 text-xs space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Target Entity ({entityLabel})
            </div>
            <div className="font-medium text-slate-900 break-words">
              {displaySummary}
            </div>
            <div className="text-[11px] text-slate-500 font-mono">
              ID: {targetRecordId}
            </div>

            {/* Retention Inspection Notice */}
            {isInspecting ? (
              <div className="text-[11px] text-blue-600 animate-pulse pt-1">
                Checking institutional retention dependencies...
              </div>
            ) : inspection?.isSafeToDelete === false ? (
              <div className="p-2 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs mt-2">
                <strong>Retention Safeguard:</strong> {inspection.blockReason || "This record has historical dependencies and cannot be deleted."}
              </div>
            ) : inspection?.isSafeToDelete === true ? (
              <div className="text-[11px] text-emerald-600 font-medium pt-1">
                ✓ No historical academic or financial dependencies found. Record is eligible for deletion request.
              </div>
            ) : null}
          </div>

          {/* Feedback messages */}
          {errorMessage && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center justify-between">
              <span>{errorMessage}</span>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                className="text-red-500 hover:text-red-700 font-bold ml-2 cursor-pointer"
                aria-label="Dismiss error"
              >
                ✕
              </button>
            </div>
          )}

          {successMessage && (
            <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
              {successMessage}
            </div>
          )}

          {/* Request Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="deletion-reason"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Justification Reason <span className="text-red-500">*</span>
              </label>
              <textarea
                id="deletion-reason"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Explain why this record must be removed (e.g., duplicated admission record, test cohort entry, erroneous registration)..."
                disabled={isSubmitting || !!successMessage || inspection?.isSafeToDelete === false}
                className="w-full px-3 py-2 text-xs text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500 disabled:opacity-50 disabled:bg-slate-50 resize-none"
              />
              <div className="flex justify-between items-center text-[10px] text-slate-400 mt-1">
                <span>Minimum 5 characters required</span>
                <span className={reason.length < 5 ? "text-amber-600" : "text-emerald-600"}>
                  {reason.length} chars
                </span>
              </div>
            </div>

            {/* Actions */}
            <div className="flex justify-end items-center gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  isSubmitting ||
                  reason.trim().length < 5 ||
                  !!successMessage ||
                  inspection?.isSafeToDelete === false
                }
                className="px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
              >
                {isSubmitting ? (
                  <>
                    <span className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Submitting...
                  </>
                ) : (
                  <>
                    <Icon name="check" className="w-3.5 h-3.5" />
                    Submit Request to Principal
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
