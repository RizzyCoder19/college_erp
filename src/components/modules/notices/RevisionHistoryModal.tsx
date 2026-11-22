"use client";

import React, { useState, useEffect } from "react";
import { Icon } from "@/components/common/Icon";
import { NoticeDTO } from "@/lib/dal/noticesRepository";
import { getNoticeRevisionHistoryAction } from "@/lib/actions/notices";

interface RevisionHistoryModalProps {
  isOpen: boolean;
  noticeId: string | null;
  onClose: () => void;
  onSelectNotice?: (notice: NoticeDTO) => void;
}

export const RevisionHistoryModal: React.FC<RevisionHistoryModalProps> = ({
  isOpen,
  noticeId,
  onClose,
  onSelectNotice,
}) => {
  const [history, setHistory] = useState<NoticeDTO[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    if (!noticeId) return;

    getNoticeRevisionHistoryAction(noticeId)
      .then((res) => {
        if (!isMounted) return;
        if (!res.success || !res.data) {
          setError(res.error || "Failed to load revision history.");
        } else {
          setHistory(res.data);
        }
      })
      .catch((err: unknown) => {
        if (!isMounted) return;
        setError(err instanceof Error ? err.message : "Error fetching history.");
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [noticeId]);

  if (!isOpen) return null;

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
              <Icon name="clock" className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base font-serif">Circular Revision History Chain</h3>
              <p className="text-xs text-slate-300">
                Auditing sequential corrigenda and superseded version lineage.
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

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs text-slate-700">
          {isLoading && (
            <div className="py-12 text-center space-y-3">
              <div className="w-8 h-8 border-3 border-[#1657D9]/20 border-t-[#1657D9] rounded-full animate-spin mx-auto"></div>
              <p className="text-xs text-slate-500 font-medium">Tracing linear revision chain...</p>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-center space-x-2">
              <Icon name="shield-alert" className="h-4 w-4 text-red-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {!isLoading && history.length === 0 && !error && (
            <p className="text-center py-8 text-slate-400">No revision history found for this notice.</p>
          )}

          <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-slate-200">
            {history.map((item) => {
              const isCurrent = item.isLatest && item.status === "PUBLISHED";
              const isArchived = item.status === "ARCHIVED";
              const isSuperseded = item.status === "SUPERSEDED";

              return (
                <div key={item.id} className="relative group">
                  {/* Timeline dot */}
                  <div
                    className={`absolute -left-6 top-1.5 w-5 h-5 rounded-full border-2 border-white flex items-center justify-center ${
                      isCurrent
                        ? "bg-emerald-600 ring-4 ring-emerald-100"
                        : isSuperseded
                        ? "bg-slate-400"
                        : isArchived
                        ? "bg-amber-600"
                        : "bg-blue-600"
                    }`}
                  >
                    <span className="text-[9px] font-bold text-white">{item.version}</span>
                  </div>

                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white hover:shadow-xs transition-all space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center space-x-2">
                        <span className="font-mono font-bold text-xs text-slate-900">
                          {item.noticeNumber || `Draft Version ${item.version}`}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                            isCurrent
                              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                              : isSuperseded
                              ? "bg-slate-100 text-slate-600 border border-slate-200"
                              : isArchived
                              ? "bg-amber-50 text-amber-800 border border-amber-200"
                              : "bg-blue-50 text-blue-700 border border-blue-200"
                          }`}
                        >
                          {item.status} {item.isLatest ? "(Active Latest)" : ""}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {item.publishedAt
                          ? new Date(item.publishedAt).toLocaleString()
                          : new Date(item.createdAt).toLocaleString()}
                      </span>
                    </div>

                    <h4 className="font-semibold text-slate-800 text-xs">{item.title}</h4>

                    {item.revisionReason && (
                      <div className="p-2.5 bg-amber-50/80 rounded-lg border border-amber-200/80 text-amber-900 text-[11px]">
                        <strong>Corrigendum Justification:</strong> {item.revisionReason}
                      </div>
                    )}

                    <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                      <span>
                        Author: {item.authorNameSnapshot}
                        {item.authorTitleSnapshot ? ` (${item.authorTitleSnapshot})` : ""}
                      </span>
                      {onSelectNotice && (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectNotice(item);
                            onClose();
                          }}
                          className="text-[#1657D9] hover:underline font-medium cursor-pointer"
                        >
                          View Full Notice →
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-50 px-6 py-4 border-t border-slate-200 flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-slate-800 text-white rounded-lg text-xs font-medium hover:bg-slate-900 transition shadow-xs cursor-pointer"
          >
            Close History
          </button>
        </div>
      </div>
    </div>
  );
};
