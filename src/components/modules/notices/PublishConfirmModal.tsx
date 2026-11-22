"use client";

import React, { useState } from "react";
import { Icon } from "@/components/common/Icon";
import { NoticeDTO } from "@/lib/dal/noticesRepository";
import { publishNoticeAction } from "@/lib/actions/notices";

interface PublishConfirmModalProps {
  isOpen: boolean;
  notice: NoticeDTO | null;
  onClose: () => void;
  onPublished: (publishedNotice: NoticeDTO) => void;
}

export const PublishConfirmModal: React.FC<PublishConfirmModalProps> = ({
  isOpen,
  notice,
  onClose,
  onPublished,
}) => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [publishedResult, setPublishedResult] = useState<NoticeDTO | null>(null);

  if (!isOpen || !notice) return null;

  const handlePublish = async () => {
    setIsSubmitting(true);
    setError(null);

    try {
      const res = await publishNoticeAction(notice.id);
      if (!res.success || !res.data) {
        setError(res.error || "Failed to publish circular.");
        setIsSubmitting(false);
        return;
      }

      setPublishedResult(res.data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "An unexpected server error occurred.";
      setError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFinish = () => {
    if (publishedResult) {
      onPublished(publishedResult);
    }
    setPublishedResult(null);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      onClick={publishedResult ? handleFinish : onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#0B1528] p-5 text-white flex items-center justify-between border-b border-[#16243E] shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 flex items-center justify-center font-bold text-white shadow-md">
              <Icon name="check-circle" className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base font-serif">
                {publishedResult ? "Circular Published Successfully" : "Authorize Circular Publication"}
              </h3>
              <p className="text-xs text-slate-300">
                {publishedResult
                  ? "Sequential circular number allocated from the active academic register."
                  : "Issue an immutable circular to campus stakeholders."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={publishedResult ? handleFinish : onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <Icon name="x-mark" className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 text-xs text-slate-700 space-y-4">
          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-center space-x-2">
              <Icon name="shield-alert" className="h-4 w-4 text-red-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {publishedResult ? (
            <div className="space-y-4 py-2">
              <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-200 text-center space-y-2">
                <p className="text-emerald-800 font-semibold text-xs uppercase tracking-wider">
                  Official Circular Number Allocated
                </p>
                <p className="text-lg font-mono font-bold text-emerald-950">
                  {publishedResult.noticeNumber}
                </p>
                <p className="text-[11px] text-emerald-700">
                  Published on {new Date(publishedResult.publishedAt || "").toLocaleString()}
                </p>
              </div>

              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-slate-600 text-[11px] space-y-1">
                <p className="font-semibold text-slate-800">Circular Snapshot:</p>
                <p><strong>Title:</strong> {publishedResult.title}</p>
                <p><strong>Target:</strong> {publishedResult.targetAudience}</p>
                <p><strong>Publisher:</strong> {publishedResult.publisherNameSnapshot || "Institutional Administrator"}</p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-4 bg-blue-50/70 rounded-xl border border-blue-200 space-y-2">
                <h4 className="font-bold text-slate-900 text-sm">{notice.title}</h4>
                <div className="flex flex-wrap gap-2 text-[11px] text-slate-600">
                  <span className="px-2 py-0.5 bg-white rounded border border-slate-200 font-medium">
                    {notice.category}
                  </span>
                  <span className="px-2 py-0.5 bg-white rounded border border-slate-200 font-medium">
                    {notice.priority} Priority
                  </span>
                  <span className="px-2 py-0.5 bg-white rounded border border-slate-200 font-medium">
                    {notice.targetAudience}
                  </span>
                </div>
              </div>

              <div className="p-3.5 bg-amber-50 rounded-xl border border-amber-200 text-amber-900 text-[11px] space-y-1.5">
                <p className="font-bold flex items-center space-x-1.5 text-amber-950">
                  <Icon name="exclamation-triangle" className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Institutional Notice Immutability Protocol:</span>
                </p>
                <ul className="list-disc pl-4 space-y-1 text-amber-800">
                  <li>Allocates the next atomic circular sequence for academic year <strong>{notice.academicYearCode}</strong>.</li>
                  <li>Makes the notice visible to eligible students and faculty immediately.</li>
                  <li>Published circulars cannot be directly edited. Corrigenda must be issued via version revisions.</li>
                </ul>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-slate-50 px-6 py-4 border-t border-slate-200 flex items-center justify-end space-x-3 shrink-0">
          {publishedResult ? (
            <button
              type="button"
              onClick={handleFinish}
              className="px-5 py-2 bg-[#1657D9] text-white rounded-lg text-xs font-medium hover:bg-blue-700 transition shadow-xs cursor-pointer"
            >
              Close & View in Register
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-xs font-medium hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handlePublish}
                disabled={isSubmitting}
                className="px-5 py-2 bg-emerald-600 text-white rounded-lg text-xs font-medium hover:bg-emerald-700 transition shadow-xs flex items-center space-x-1.5 disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                    <span>Allocating Sequence & Publishing...</span>
                  </>
                ) : (
                  <>
                    <Icon name="check" className="w-4 h-4" />
                    <span>Authorize Publication</span>
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
