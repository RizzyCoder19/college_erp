"use client";

import React, { useState } from "react";
import { Icon } from "@/components/common/Icon";
import {
  NoticeDTO,
  NoticeCategory,
  NoticePriority,
  NoticeAudience,
} from "@/lib/dal/noticesRepository";
import { createNoticeRevisionAction } from "@/lib/actions/notices";

interface RevisionModalProps {
  isOpen: boolean;
  predecessor: NoticeDTO | null;
  audienceOptions: {
    departments: Array<{ id: string; name: string; code: string }>;
    programmes: Array<{ id: string; name: string; code: string; departmentId: string }>;
  };
  onClose: () => void;
  onRevisionCreated: (revisionNotice: NoticeDTO) => void;
}

export const RevisionModal: React.FC<RevisionModalProps> = ({
  isOpen,
  predecessor,
  audienceOptions,
  onClose,
  onRevisionCreated,
}) => {
  const [revisionReason, setRevisionReason] = useState("");
  const [title, setTitle] = useState(predecessor?.title || "");
  const [content, setContent] = useState(predecessor?.content || "");
  const [category, setCategory] = useState<NoticeCategory>(
    (predecessor?.category as NoticeCategory) || "ADMINISTRATIVE"
  );
  const [priority, setPriority] = useState<NoticePriority>(
    (predecessor?.priority as NoticePriority) || "NORMAL"
  );
  const [targetAudience, setTargetAudience] = useState<NoticeAudience>(
    (predecessor?.targetAudience as NoticeAudience) || "CAMPUS_WIDE"
  );
  const [departmentId, setDepartmentId] = useState<string>(predecessor?.departmentId || "");
  const [programmeId, setProgrammeId] = useState<string>(predecessor?.programmeId || "");
  const [expiresAt, setExpiresAt] = useState<string>(
    predecessor?.expiresAt
      ? new Date(predecessor.expiresAt).toISOString().split("T")[0]
      : ""
  );
  const [requiresAcknowledgement, setRequiresAcknowledgement] = useState<boolean>(
    Boolean(predecessor?.requiresAcknowledgement)
  );

  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen || !predecessor) return null;

  const nextVersion = predecessor.version + 1;
  const projectedNoticeNumber = predecessor.noticeNumber
    ? `${predecessor.noticeNumber}-R${nextVersion}`
    : `Version ${nextVersion}`;

  const validate = (): boolean => {
    const errors: Record<string, string> = {};
    if (!revisionReason.trim() || revisionReason.trim().length < 5) {
      errors.revisionReason = "Corrigendum reason must be at least 5 characters.";
    }
    if (!title.trim() || title.trim().length < 3) {
      errors.title = "Notice title must be at least 3 characters.";
    }
    if (!content.trim() || content.trim().length < 10) {
      errors.content = "Notice content must be at least 10 characters.";
    }
    if (targetAudience === "DEPARTMENT_SCOPED" && !departmentId) {
      errors.departmentId = "Please select a target department.";
    }
    if (targetAudience === "PROGRAMME_SCOPED" && !programmeId) {
      errors.programmeId = "Please select a target academic programme.";
    }
    if (expiresAt) {
      const expDate = new Date(expiresAt);
      if (isNaN(expDate.getTime()) || expDate.getTime() <= Date.now()) {
        errors.expiresAt = "Expiry date must be in the future.";
      }
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setIsSubmitting(true);
    setServerError(null);

    const parsedExpiry = expiresAt ? new Date(expiresAt) : null;

    try {
      const res = await createNoticeRevisionAction(predecessor.id, {
        revisionReason: revisionReason.trim(),
        title: title.trim(),
        content: content.trim(),
        category,
        priority,
        targetAudience,
        departmentId: targetAudience === "DEPARTMENT_SCOPED" ? departmentId : null,
        programmeId: targetAudience === "PROGRAMME_SCOPED" ? programmeId : null,
        expiresAt: parsedExpiry,
        requiresAcknowledgement,
      });

      if (!res.success || !res.data) {
        setServerError(res.error || "Failed to create corrigendum revision.");
        setIsSubmitting(false);
        return;
      }

      onRevisionCreated(res.data);
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "An unexpected server error occurred.";
      setServerError(msg);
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
        className="w-full max-w-2xl max-h-[90vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#0B1528] p-5 text-white flex items-center justify-between border-b border-[#16243E] shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-amber-600 flex items-center justify-center font-bold text-white shadow-md">
              <Icon name="document-duplicate" className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base font-serif">
                Issue Corrigendum / Official Revision
              </h3>
              <p className="text-xs text-slate-300">
                Superseding {predecessor.noticeNumber || `v${predecessor.version}`} → {projectedNoticeNumber}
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
        <form
          id="revision-form"
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto p-6 space-y-5 text-xs text-slate-700"
        >
          {serverError && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-center space-x-2">
              <Icon name="shield-alert" className="h-4 w-4 text-red-600 shrink-0" />
              <span>{serverError}</span>
            </div>
          )}

          {/* Institutional Audit Notification */}
          <div className="p-3.5 bg-amber-50 rounded-xl border border-amber-200 text-amber-900 text-[11px] space-y-1">
            <p className="font-bold text-amber-950">Corrigendum Protocol:</p>
            <p>
              Predecessor version <strong>v{predecessor.version}</strong> ({predecessor.noticeNumber}) will be marked as{" "}
              <span className="font-bold text-amber-900">SUPERSEDED</span>. The new revision will take active circulation as{" "}
              <span className="font-bold text-emerald-900">{projectedNoticeNumber}</span>.
            </p>
          </div>

          {/* Revision Reason / Justification */}
          <div>
            <label htmlFor="rev-reason" className="block text-xs font-semibold text-slate-800 mb-1">
              Corrigendum Justification / Revision Reason <span className="text-red-500">*</span>
            </label>
            <input
              id="rev-reason"
              type="text"
              value={revisionReason}
              onChange={(e) => setRevisionReason(e.target.value)}
              placeholder="e.g., Examination venue relocated to Block B Auditorium per Dean directive"
              className={`w-full px-3 py-2 border rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1657D9] ${
                formErrors.revisionReason ? "border-red-400 bg-red-50/30" : "border-slate-300"
              }`}
            />
            {formErrors.revisionReason && (
              <p className="text-red-500 text-[11px] mt-1">{formErrors.revisionReason}</p>
            )}
          </div>

          {/* Revised Title */}
          <div>
            <label htmlFor="rev-title" className="block text-xs font-semibold text-slate-800 mb-1">
              Revised Notice Title <span className="text-red-500">*</span>
            </label>
            <input
              id="rev-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={`w-full px-3 py-2 border rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1657D9] ${
                formErrors.title ? "border-red-400 bg-red-50/30" : "border-slate-300"
              }`}
            />
            {formErrors.title && <p className="text-red-500 text-[11px] mt-1">{formErrors.title}</p>}
          </div>

          {/* Classification */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="rev-cat" className="block text-xs font-semibold text-slate-800 mb-1">
                Category
              </label>
              <select
                id="rev-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as NoticeCategory)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1657D9]"
              >
                <option value="ADMINISTRATIVE">Administrative</option>
                <option value="ACADEMIC">Academic</option>
                <option value="EXAMINATION">Examination</option>
                <option value="FACILITY">Facility</option>
                <option value="EVENT">Event</option>
              </select>
            </div>

            <div>
              <label htmlFor="rev-priority" className="block text-xs font-semibold text-slate-800 mb-1">
                Priority
              </label>
              <select
                id="rev-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as NoticePriority)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1657D9]"
              >
                <option value="NORMAL">Normal</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent (Red Alert)</option>
              </select>
            </div>
          </div>

          {/* Audience Scoping */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
            <div>
              <label htmlFor="rev-audience" className="block text-xs font-semibold text-slate-800 mb-1">
                Target Audience <span className="text-red-500">*</span>
              </label>
              <select
                id="rev-audience"
                value={targetAudience}
                onChange={(e) => {
                  setTargetAudience(e.target.value as NoticeAudience);
                  setDepartmentId("");
                  setProgrammeId("");
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#1657D9]"
              >
                <option value="CAMPUS_WIDE">Campus Wide</option>
                <option value="STUDENTS_ONLY">All Students Only</option>
                <option value="FACULTY_ONLY">All Faculty Members Only</option>
                <option value="DEPARTMENT_SCOPED">Department Scoped</option>
                <option value="PROGRAMME_SCOPED">Programme Scoped</option>
              </select>
            </div>

            {targetAudience === "DEPARTMENT_SCOPED" && (
              <div>
                <label htmlFor="rev-dept" className="block text-xs font-semibold text-slate-800 mb-1">
                  Select Department <span className="text-red-500">*</span>
                </label>
                <select
                  id="rev-dept"
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  className={`w-full px-3 py-2 border rounded-lg text-xs text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#1657D9] ${
                    formErrors.departmentId ? "border-red-400 bg-red-50/30" : "border-slate-300"
                  }`}
                >
                  <option value="">-- Choose Department --</option>
                  {audienceOptions.departments.map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {dept.name} ({dept.code})
                    </option>
                  ))}
                </select>
                {formErrors.departmentId && (
                  <p className="text-red-500 text-[11px] mt-1">{formErrors.departmentId}</p>
                )}
              </div>
            )}

            {targetAudience === "PROGRAMME_SCOPED" && (
              <div>
                <label htmlFor="rev-prog" className="block text-xs font-semibold text-slate-800 mb-1">
                  Select Academic Programme <span className="text-red-500">*</span>
                </label>
                <select
                  id="rev-prog"
                  value={programmeId}
                  onChange={(e) => setProgrammeId(e.target.value)}
                  className={`w-full px-3 py-2 border rounded-lg text-xs text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#1657D9] ${
                    formErrors.programmeId ? "border-red-400 bg-red-50/30" : "border-slate-300"
                  }`}
                >
                  <option value="">-- Choose Academic Programme --</option>
                  {audienceOptions.programmes.map((prog) => (
                    <option key={prog.id} value={prog.id}>
                      {prog.name} ({prog.code})
                    </option>
                  ))}
                </select>
                {formErrors.programmeId && (
                  <p className="text-red-500 text-[11px] mt-1">{formErrors.programmeId}</p>
                )}
              </div>
            )}
          </div>

          {/* Revised Content */}
          <div>
            <label htmlFor="rev-content" className="block text-xs font-semibold text-slate-800 mb-1">
              Revised Content <span className="text-red-500">*</span>
            </label>
            <textarea
              id="rev-content"
              rows={6}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className={`w-full px-3 py-2 border rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1657D9] ${
                formErrors.content ? "border-red-400 bg-red-50/30" : "border-slate-300"
              }`}
            />
            {formErrors.content && <p className="text-red-500 text-[11px] mt-1">{formErrors.content}</p>}
          </div>

          {/* Expiry & Acknowledgement */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div>
              <label htmlFor="rev-expiry" className="block text-xs font-semibold text-slate-800 mb-1">
                Valid Until
              </label>
              <input
                id="rev-expiry"
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className={`w-full px-3 py-2 border rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1657D9] ${
                  formErrors.expiresAt ? "border-red-400 bg-red-50/30" : "border-slate-300"
                }`}
              />
              {formErrors.expiresAt && (
                <p className="text-red-500 text-[11px] mt-1">{formErrors.expiresAt}</p>
              )}
            </div>

            <div className="flex items-center pt-5">
              <label className="flex items-center space-x-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={requiresAcknowledgement}
                  onChange={(e) => setRequiresAcknowledgement(e.target.checked)}
                  className="w-4 h-4 text-[#1657D9] border-slate-300 rounded focus:ring-[#1657D9]"
                />
                <span className="text-xs font-semibold text-slate-800">
                  Require Mandatory Acknowledgement
                </span>
              </label>
            </div>
          </div>
        </form>

        {/* Footer */}
        <div className="bg-slate-50 px-6 py-4 border-t border-slate-200 flex items-center justify-end space-x-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-xs font-medium hover:bg-slate-100 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="revision-form"
            disabled={isSubmitting}
            className="px-5 py-2 bg-amber-600 text-white rounded-lg text-xs font-medium hover:bg-amber-700 transition shadow-xs flex items-center space-x-1.5 disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                <span>Publishing Corrigendum Revision...</span>
              </>
            ) : (
              <>
                <Icon name="check" className="w-4 h-4" />
                <span>Publish Corrigendum</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
