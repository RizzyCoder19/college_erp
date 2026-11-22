"use client";

import React, { useState } from "react";
import { Icon } from "@/components/common/Icon";
import { NoticeDTO } from "@/lib/dal/noticesRepository";
import { archiveNoticeAction } from "@/lib/actions/notices";

interface ArchiveConfirmModalProps {
  isOpen: boolean;
  notice: NoticeDTO | null;
  onClose: () => void;
  onArchived: (archivedNotice: NoticeDTO) => void;
}

export const ArchiveConfirmModal: React.FC<ArchiveConfirmModalProps> = ({
  isOpen,
  notice,
  onClose,
  onArchived,
}) => {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen || !notice) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim() || reason.trim().length < 5) {
      setError("Archival justification must be at least 5 characters.");
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const res = await archiveNoticeAction(notice.id, { reason: reason.trim() });
      if (!res.success || !res.data) {
        setError(res.error || "Failed to archive circular.");
        setIsSubmitting(false);
        return;
      }

      onArchived(res.data);
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "An unexpected server error occurred.";
      setError(msg);
    } finally {
      setIsSubmitting(false);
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
        className="w-full max-w-lg bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#0B1528] p-5 text-white flex items-center justify-between border-b border-[#16243E] shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-slate-700 flex items-center justify-center font-bold text-white shadow-md">
              <Icon name="folder" className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base font-serif">Archive Institutional Circular</h3>
              <p className="text-xs text-slate-300">
                Permanent withdrawal from active circulation with audit trail preservation.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <Icon name="x-mark" className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} id="archive-form" className="p-6 text-xs text-slate-700 space-y-4">
          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-center space-x-2">
              <Icon name="shield-alert" className="h-4 w-4 text-red-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
            <p className="font-mono font-bold text-slate-900 text-xs">
              {notice.noticeNumber || "Unnumbered Circular"}
            </p>
            <h4 className="font-semibold text-slate-800 text-xs">{notice.title}</h4>
            <p className="text-[11px] text-slate-500">
              Published: {notice.publishedAt ? new Date(notice.publishedAt).toLocaleDateString() : "N/A"} • Target: {notice.targetAudience}
            </p>
          </div>

          <div>
            <label htmlFor="archive-reason" className="block text-xs font-semibold text-slate-800 mb-1">
              Archival Justification / Statutory Reason <span className="text-red-500">*</span>
            </label>
            <textarea
              id="archive-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Superseded by new academic calendar policy; event concluded successfully."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1657D9]"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              This reason will be recorded in the permanent audit ledger along with your administrative actor ID.
            </p>
          </div>
        </form>

        {/* Footer */}
        <div className="bg-slate-50 px-6 py-4 border-t border-slate-200 flex items-center justify-end space-x-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-xs font-medium hover:bg-slate-100 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="archive-form"
            disabled={isSubmitting}
            className="px-5 py-2 bg-slate-800 text-white rounded-lg text-xs font-medium hover:bg-slate-900 transition shadow-xs flex items-center space-x-1.5 disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                <span>Archiving Notice...</span>
              </>
            ) : (
              <>
                <Icon name="folder" className="w-4 h-4" />
                <span>Archive Notice</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
