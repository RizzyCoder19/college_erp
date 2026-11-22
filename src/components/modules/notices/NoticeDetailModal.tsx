"use client";

import React from "react";
import { Icon } from "@/components/common/Icon";
import { NoticeDTO } from "@/lib/dal/noticesRepository";

interface NoticeDetailModalProps {
  isOpen: boolean;
  notice: NoticeDTO | null;
  onClose: () => void;
  onEditDraft?: (notice: NoticeDTO) => void;
  onPublishDraft?: (notice: NoticeDTO) => void;
  onRevise?: (notice: NoticeDTO) => void;
  onArchive?: (notice: NoticeDTO) => void;
  onViewAckReport?: (noticeId: string) => void;
}

export const NoticeDetailModal: React.FC<NoticeDetailModalProps> = ({
  isOpen,
  notice,
  onClose,
  onEditDraft,
  onPublishDraft,
  onRevise,
  onArchive,
  onViewAckReport,
}) => {
  if (!isOpen || !notice) return null;

  const isDraft = notice.status === "DRAFT";
  const isPublished = notice.status === "PUBLISHED";
  const isArchived = notice.status === "ARCHIVED";
  const isSuperseded = notice.status === "SUPERSEDED";

  return (
    <div
      role="dialog"
      aria-modal="true"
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
              <h3 className="font-bold text-base font-serif">
                {notice.noticeNumber || "Institutional Notice Draft"}
              </h3>
              <p className="text-xs text-slate-300">
                Academic Year {notice.academicYearCode} • Version {notice.version}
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

        {/* Modal Body / Institutional Circular Sheet */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6 text-xs text-slate-800">
          {/* Status Banners */}
          {isArchived && (
            <div className="p-3.5 bg-slate-100 rounded-xl border border-slate-300 text-slate-800 space-y-1">
              <div className="flex items-center space-x-2 font-bold text-xs">
                <Icon name="folder" className="w-4 h-4 text-slate-600" />
                <span>ARCHIVED CIRCULAR — WITHDRAWN FROM ACTIVE CIRCULATION</span>
              </div>
              <p className="text-[11px] text-slate-600">
                Archived on {notice.archivedAt ? new Date(notice.archivedAt).toLocaleString() : "N/A"}.
                {notice.archivalReason ? ` Justification: ${notice.archivalReason}` : ""}
              </p>
            </div>
          )}

          {isSuperseded && (
            <div className="p-3.5 bg-amber-50 rounded-xl border border-amber-200 text-amber-900 space-y-1">
              <div className="flex items-center space-x-2 font-bold text-xs">
                <Icon name="exclamation-triangle" className="w-4 h-4 text-amber-600" />
                <span>SUPERSEDED VERSION — CORRIGENDUM ISSUED</span>
              </div>
              <p className="text-[11px] text-amber-800">
                This notice version has been superseded by a later revision in this circular lineage.
                {notice.revisionReason ? ` Corrigendum Reason: ${notice.revisionReason}` : ""}
              </p>
            </div>
          )}

          {/* Institutional Letterhead Heading */}
          <div className="border-b-2 border-slate-900 pb-5 text-center space-y-1">
            <h2 className="text-sm font-bold tracking-widest text-[#0B1528] uppercase font-serif">
              R. P. Institute of Hospitality & Management
            </h2>
            <p className="text-[10px] text-slate-500 uppercase tracking-wider">
              Office of Academic Affairs & Institutional Governance
            </p>
            <p className="text-[11px] font-mono font-semibold text-slate-700 pt-1">
              CIRCULAR REF: {notice.noticeNumber || "[DRAFT NOTICE — UNNUMBERED]"}
            </p>
          </div>

          {/* Metadata Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200 text-[11px]">
            <div>
              <span className="text-slate-400 block font-medium">Issue Date:</span>
              <span className="font-semibold text-slate-800">
                {notice.publishedAt
                  ? new Date(notice.publishedAt).toLocaleDateString()
                  : "Unpublished (Draft)"}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block font-medium">Category:</span>
              <span className="font-semibold text-slate-800">{notice.category}</span>
            </div>
            <div>
              <span className="text-slate-400 block font-medium">Urgency:</span>
              <span
                className={`font-semibold ${
                  notice.priority === "URGENT" ? "text-red-600" : "text-slate-800"
                }`}
              >
                {notice.priority}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block font-medium">Target Audience:</span>
              <span className="font-semibold text-slate-800">
                {notice.departmentName
                  ? `Dept: ${notice.departmentName}`
                  : notice.programmeName
                  ? `Prog: ${notice.programmeName}`
                  : notice.targetAudience.replace("_", " ")}
              </span>
            </div>
          </div>

          {/* Subject */}
          <div className="space-y-1">
            <span className="text-[10px] font-bold tracking-wider uppercase text-slate-400">
              Subject:
            </span>
            <h3 className="text-base font-bold text-slate-900 font-serif leading-snug">
              {notice.title}
            </h3>
          </div>

          {/* Notice Content */}
          <div className="prose prose-xs max-w-none text-slate-800 whitespace-pre-wrap leading-relaxed bg-white p-4 rounded-xl border border-slate-100 shadow-2xs font-sans">
            {notice.content}
          </div>

          {/* Expiry & Acknowledgement Notices */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-[11px] border-t border-slate-100">
            {notice.expiresAt && (
              <span className="text-slate-500">
                <strong>Valid Through:</strong> {new Date(notice.expiresAt).toLocaleDateString()}
              </span>
            )}
            {notice.requiresAcknowledgement && (
              <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-800 border border-blue-200 font-semibold text-[10px] flex items-center space-x-1">
                <Icon name="clipboard-check" className="w-3.5 h-3.5 text-blue-600" />
                <span>Mandatory Cohort Acknowledgement Required</span>
              </span>
            )}
          </div>

          {/* Author & Sign-off Attribution */}
          <div className="pt-6 border-t border-slate-200 flex justify-end">
            <div className="text-right space-y-0.5">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">Issued By Authority</p>
              <p className="font-bold text-slate-900 text-xs">
                {notice.authorNameSnapshot}
              </p>
              {notice.authorTitleSnapshot && (
                <p className="text-[11px] text-slate-600 font-medium">
                  {notice.authorTitleSnapshot}
                </p>
              )}
              {notice.publisherNameSnapshot && notice.publisherNameSnapshot !== notice.authorNameSnapshot && (
                <p className="text-[10px] text-slate-400 pt-1">
                  Published by: {notice.publisherNameSnapshot}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="bg-slate-50 px-6 py-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center space-x-2">
            {isPublished && notice.requiresAcknowledgement && onViewAckReport && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onViewAckReport(notice.id);
                }}
                className="px-3 py-1.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg text-xs font-semibold hover:bg-blue-100 transition flex items-center space-x-1.5 cursor-pointer"
              >
                <Icon name="clipboard-check" className="w-3.5 h-3.5 text-blue-600" />
                <span>View Acknowledgement Report</span>
              </button>
            )}
          </div>

          <div className="flex items-center space-x-2">
            {isDraft && onEditDraft && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEditDraft(notice);
                }}
                className="px-3 py-1.5 border border-slate-300 text-slate-700 rounded-lg text-xs font-medium hover:bg-slate-100 transition cursor-pointer"
              >
                Edit Draft
              </button>
            )}
            {isDraft && onPublishDraft && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPublishDraft(notice);
                }}
                className="px-4 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-medium hover:bg-emerald-700 transition shadow-xs cursor-pointer"
              >
                Publish Notice
              </button>
            )}
            {isPublished && notice.isLatest && onRevise && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRevise(notice);
                }}
                className="px-3 py-1.5 bg-amber-600 text-white rounded-lg text-xs font-medium hover:bg-amber-700 transition shadow-xs cursor-pointer"
              >
                Issue Corrigendum
              </button>
            )}
            {isPublished && notice.isLatest && onArchive && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onArchive(notice);
                }}
                className="px-3 py-1.5 border border-slate-300 text-slate-700 rounded-lg text-xs font-medium hover:bg-slate-100 transition cursor-pointer"
              >
                Archive
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 bg-[#0B1528] text-white rounded-lg text-xs font-medium hover:bg-slate-800 transition shadow-xs cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
