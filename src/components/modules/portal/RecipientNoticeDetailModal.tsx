"use client";

import React, { useState, useEffect } from "react";
import { Icon } from "@/components/common/Icon";
import { NoticeDTO } from "@/lib/dal/noticesRepository";
import { recordReadReceiptAction, acknowledgeNoticeAction } from "@/lib/actions/notices";
import { confirmNoticeRead } from "@/lib/utils/optimisticNoticeRead";

interface RecipientNoticeDetailModalProps {
  isOpen: boolean;
  notice: NoticeDTO | null;
  onClose: () => void;
  currentUserRole?: string;
  onNoticeUpdated?: (updatedNotice: NoticeDTO) => void;
}

export const RecipientNoticeDetailModal: React.FC<RecipientNoticeDetailModalProps> = ({
  isOpen,
  notice,
  onClose,
  currentUserRole = "STUDENT_VIEWER",
  onNoticeUpdated,
}) => {
  const [localNotice, setLocalNotice] = useState<NoticeDTO | null>(notice);
  const [isAcknowledging, setIsAcknowledging] = useState(false);
  const [ackError, setAckError] = useState<string | null>(null);
  const [ackSuccessMsg, setAckSuccessMsg] = useState<string | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const pendingReads = React.useRef(new Set<string>());

  // Idempotently record read receipt on modal open
  useEffect(() => {
    if (!isOpen || !notice) return;

    if (!notice.isRead && !pendingReads.current.has(notice.id)) {
      pendingReads.current.add(notice.id);
      setReadError(null);
      void confirmNoticeRead(
        () => recordReadReceiptAction(notice.id),
        () => setLocalNotice((prev) => prev?.id === notice.id ? { ...prev, isRead: true } : prev),
        () => {
            setLocalNotice((prev) =>
              prev?.id === notice.id ? { ...prev, isRead: true, readAt: new Date() } : prev
            );
            if (onNoticeUpdated) {
              onNoticeUpdated({ ...notice, isRead: true, readAt: new Date() });
            }
            if (typeof window !== "undefined") {
              window.dispatchEvent(new CustomEvent("campusos:notice-state-changed"));
            }
        },
        (message) => {
          setLocalNotice((prev) => prev?.id === notice.id ? { ...prev, isRead: false } : prev);
          setReadError(message);
        }
      )
        .finally(() => { pendingReads.current.delete(notice.id); });
    }
  }, [isOpen, notice, onNoticeUpdated]);

  if (!isOpen || !localNotice) return null;

  const isMandatoryAck = localNotice.requiresAcknowledgement;
  const isAlreadyAcknowledged = localNotice.isAcknowledged;
  const isExemptRole =
    currentUserRole === "SYSTEM_ADMIN" || currentUserRole === "ACADEMIC_ADMIN";

  const handleAcknowledge = async () => {
    if (!localNotice || isAcknowledging) return;
    setIsAcknowledging(true);
    setAckError(null);
    setAckSuccessMsg(null);

    try {
      const res = await acknowledgeNoticeAction(localNotice.id);
      if (res.success && res.data) {
        const updated: NoticeDTO = {
          ...localNotice,
          isAcknowledged: true,
          acknowledgedAt: res.data.acknowledgedAt,
        };
        setLocalNotice(updated);
        setAckSuccessMsg("Your official acknowledgement has been recorded successfully.");
        if (onNoticeUpdated) onNoticeUpdated(updated);
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("campusos:notice-state-changed"));
        }
      } else {
        setAckError(res.error || "Failed to record circular acknowledgement.");
      }
    } catch {
      setAckError("An unexpected error occurred while acknowledging the circular.");
    } finally {
      setIsAcknowledging(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="circular-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#0B1528] p-5 text-white flex items-center justify-between border-b border-[#16243E] shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-[#1657D9] flex items-center justify-center font-bold text-white shadow-md">
              <Icon name="document-text" className="w-5 h-5" />
            </div>
            <div>
              <h3 id="circular-modal-title" className="font-bold text-base font-serif">
                {localNotice.noticeNumber || "Official Institutional Circular"}
              </h3>
              <p className="text-xs text-slate-300">
                Academic Year {localNotice.academicYearCode} • Issue Version {localNotice.version}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close circular detail modal"
          >
            <Icon name="x-mark" className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body / Institutional Circular Sheet */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6 text-xs text-slate-800">
          {readError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-red-800">{readError}</p>}
          {/* Institutional Letterhead Heading */}
          <div className="border-b-2 border-slate-900 pb-5 text-center space-y-1">
            <h2 className="text-sm font-bold tracking-widest text-[#0B1528] uppercase font-serif">
              R. P. Institute of Hospitality & Management
            </h2>
            <p className="text-[10px] text-slate-500 uppercase tracking-wider">
              Office of the Registrar & Academic Administration
            </p>
            <p className="text-[11px] font-mono font-semibold text-slate-700 pt-1">
              CIRCULAR REF: {localNotice.noticeNumber || "[OFFICIAL CIRCULAR]"}
            </p>
          </div>

          {/* Metadata Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200 text-[11px]">
            <div>
              <span className="text-slate-400 block font-medium">Date Published:</span>
              <span className="font-semibold text-slate-800">
                {localNotice.publishedAt
                  ? new Date(localNotice.publishedAt).toLocaleDateString()
                  : "Active"}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block font-medium">Category:</span>
              <span className="font-semibold text-slate-800">{localNotice.category}</span>
            </div>
            <div>
              <span className="text-slate-400 block font-medium">Priority:</span>
              <span
                className={`font-semibold ${
                  localNotice.priority === "URGENT"
                    ? "text-red-600"
                    : localNotice.priority === "HIGH"
                    ? "text-amber-600"
                    : "text-slate-800"
                }`}
              >
                {localNotice.priority}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block font-medium">Target Scope:</span>
              <span className="font-semibold text-slate-800">
                {localNotice.departmentName
                  ? `Dept: ${localNotice.departmentName}`
                  : localNotice.programmeName
                  ? `Prog: ${localNotice.programmeName}`
                  : localNotice.targetAudience.replace("_", " ")}
              </span>
            </div>
          </div>

          {/* Subject */}
          <div className="space-y-1">
            <span className="text-[10px] font-bold tracking-wider uppercase text-slate-400">
              Subject:
            </span>
            <h3 className="text-base font-bold text-slate-900 font-serif leading-snug">
              {localNotice.title}
            </h3>
          </div>

          {/* Notice Content */}
          <div className="prose prose-xs max-w-none text-slate-800 whitespace-pre-wrap leading-relaxed bg-white p-5 rounded-xl border border-slate-200 shadow-2xs font-sans">
            {localNotice.content}
          </div>

          {/* Expiry & Information */}
          {localNotice.expiresAt && (
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-[11px] text-slate-600 flex items-center justify-between">
              <span>
                <strong>Circular Validity:</strong> Active through{" "}
                {new Date(localNotice.expiresAt).toLocaleDateString()}
              </span>
              <span className="text-slate-400">Archival scheduled automatically upon expiry</span>
            </div>
          )}

          {/* MANDATORY ACKNOWLEDGEMENT SECTION */}
          {isMandatoryAck && (
            <div className="pt-2">
              {isAlreadyAcknowledged ? (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start space-x-3 text-emerald-900">
                  <div className="w-8 h-8 rounded-lg bg-emerald-100 flex items-center justify-center shrink-0 text-emerald-700">
                    <Icon name="check-circle" className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="font-bold text-xs">Official Acknowledgement Confirmed</h4>
                    <p className="text-[11px] text-emerald-800 leading-relaxed">
                      You have formally acknowledged receipt of this institutional circular
                      {localNotice.acknowledgedAt
                        ? ` on ${new Date(localNotice.acknowledgedAt).toLocaleString()}`
                        : ""}
                      . Your response has been logged into the compliance register.
                    </p>
                  </div>
                </div>
              ) : isExemptRole ? (
                <div className="p-4 bg-slate-100 border border-slate-300 rounded-xl text-slate-700">
                  <span className="font-semibold block text-xs">Administrative Issuer Notice:</span>
                  <p className="text-[11px] mt-0.5 text-slate-600">
                    Administrative accounts are governance issuers and are excluded from recipient acknowledgement obligations.
                  </p>
                </div>
              ) : (
                <div className="p-5 bg-amber-50/80 border border-amber-300 rounded-xl space-y-3">
                  <div className="flex items-start space-x-3">
                    <div className="w-8 h-8 rounded-lg bg-amber-100 flex items-center justify-center shrink-0 text-amber-800">
                      <Icon name="exclamation-triangle" className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-bold text-xs text-amber-950">
                        Mandatory Recipient Acknowledgement Required
                      </h4>
                      <p className="text-[11px] text-amber-900 mt-1 leading-relaxed">
                        In accordance with institutional governance directives, all designated students and faculty
                        are required to formally confirm receipt and understanding of this circular.
                      </p>
                    </div>
                  </div>

                  {ackError && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-800 text-[11px]">
                      {ackError}
                    </div>
                  )}

                  {ackSuccessMsg && (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-[11px]">
                      {ackSuccessMsg}
                    </div>
                  )}

                  <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-amber-200/80">
                    <span className="text-[11px] text-amber-800 font-medium">
                      By clicking acknowledge, your digital signature and timestamp will be logged.
                    </span>
                    <button
                      type="button"
                      onClick={handleAcknowledge}
                      disabled={isAcknowledging}
                      className="inline-flex items-center justify-center space-x-2 px-5 py-2.5 rounded-xl bg-[#1657D9] hover:bg-[#1348B2] text-white font-bold text-xs shadow-sm transition-all disabled:opacity-60 cursor-pointer shrink-0"
                    >
                      {isAcknowledging ? (
                        <>
                          <span className="h-3 w-3 rounded-full border-2 border-white border-t-transparent animate-spin"></span>
                          <span>Recording...</span>
                        </>
                      ) : (
                        <>
                          <Icon name="check" className="w-4 h-4" />
                          <span>Confirm & Acknowledge Circular</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Author & Sign-off Attribution */}
          <div className="pt-6 border-t border-slate-200 flex justify-end">
            <div className="text-right space-y-1">
              <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Issuing Authority
              </p>
              <p className="text-sm font-bold text-slate-900 font-serif">
                {localNotice.authorNameSnapshot}
              </p>
              {localNotice.authorTitleSnapshot && (
                <p className="text-xs text-slate-500 font-medium">
                  {localNotice.authorTitleSnapshot}
                </p>
              )}
              <p className="text-[10px] text-slate-400">
                R.P. Institute of Hospitality & Management
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-50 p-4 border-t border-slate-200 flex items-center justify-between shrink-0">
          <div className="text-[11px] text-slate-500">
            {localNotice.isRead && (
              <span className="inline-flex items-center space-x-1 text-slate-600">
                <Icon name="check" className="w-3.5 h-3.5 text-blue-600" />
                <span>Read recorded</span>
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold text-xs transition-colors cursor-pointer"
          >
            Close Circular
          </button>
        </div>
      </div>
    </div>
  );
};
