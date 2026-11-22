"use client";

import React, { useState } from "react";
import { Icon } from "@/components/common/Icon";
import {
  NoticeDTO,
  NoticeCategory,
  NoticePriority,
  NoticeAudience,
} from "@/lib/dal/noticesRepository";
import {
  createNoticeDraftAction,
  updateNoticeDraftAction,
} from "@/lib/actions/notices";

interface NoticeFormModalProps {
  isOpen: boolean;
  mode: "create" | "edit";
  initialData?: NoticeDTO | null;
  audienceOptions: {
    departments: Array<{ id: string; name: string; code: string }>;
    programmes: Array<{ id: string; name: string; code: string; departmentId: string }>;
  };
  onClose: () => void;
  onSaved: (notice: NoticeDTO) => void;
}

export const NoticeFormModal: React.FC<NoticeFormModalProps> = ({
  isOpen,
  mode,
  initialData,
  audienceOptions,
  onClose,
  onSaved,
}) => {
  const [title, setTitle] = useState(initialData?.title || "");
  const [content, setContent] = useState(initialData?.content || "");
  const [category, setCategory] = useState<NoticeCategory>(
    (initialData?.category as NoticeCategory) || "ADMINISTRATIVE"
  );
  const [priority, setPriority] = useState<NoticePriority>(
    (initialData?.priority as NoticePriority) || "NORMAL"
  );
  const [targetAudience, setTargetAudience] = useState<NoticeAudience>(
    (initialData?.targetAudience as NoticeAudience) || "CAMPUS_WIDE"
  );
  const [departmentId, setDepartmentId] = useState<string>(initialData?.departmentId || "");
  const [programmeId, setProgrammeId] = useState<string>(initialData?.programmeId || "");
  const [expiresAt, setExpiresAt] = useState<string>(
    initialData?.expiresAt
      ? new Date(initialData.expiresAt).toISOString().split("T")[0]
      : ""
  );
  const [requiresAcknowledgement, setRequiresAcknowledgement] = useState<boolean>(
    Boolean(initialData?.requiresAcknowledgement)
  );

  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  if (!isOpen) return null;

  const validate = (): boolean => {
    const errors: Record<string, string> = {};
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
      if (mode === "create") {
        const res = await createNoticeDraftAction({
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
          setServerError(res.error || "Failed to create draft notice.");
          setIsSubmitting(false);
          return;
        }

        onSaved(res.data);
      } else if (initialData) {
        const res = await updateNoticeDraftAction(initialData.id, {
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
          setServerError(res.error || "Failed to update draft notice.");
          setIsSubmitting(false);
          return;
        }

        onSaved(res.data);
      }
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
            <div className="w-10 h-10 rounded-xl bg-[#1657D9] flex items-center justify-center font-bold text-white shadow-md">
              <Icon name={mode === "create" ? "document-text" : "pencil"} className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base font-serif">
                {mode === "create" ? "Prepare Institutional Notice Draft" : `Edit Draft: ${initialData?.title}`}
              </h3>
              <p className="text-xs text-slate-300">
                {mode === "create"
                  ? "Author an official institutional circular before publication and sequential numbering."
                  : "Unpublished drafts remain fully editable by authorized administrators."}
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
          id="notice-form"
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto p-6 space-y-5 text-xs text-slate-700"
        >
          {serverError && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-center space-x-2">
              <Icon name="shield-alert" className="h-4 w-4 text-red-600 shrink-0" />
              <span>{serverError}</span>
            </div>
          )}

          {/* Title */}
          <div>
            <label htmlFor="notice-title" className="block text-xs font-semibold text-slate-800 mb-1">
              Notice Title <span className="text-red-500">*</span>
            </label>
            <input
              id="notice-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., End-Term Examination Schedule & Hall Allocations"
              className={`w-full px-3 py-2 border rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1657D9] ${
                formErrors.title ? "border-red-400 bg-red-50/30" : "border-slate-300"
              }`}
            />
            {formErrors.title && <p className="text-red-500 text-[11px] mt-1">{formErrors.title}</p>}
          </div>

          {/* Classification: Category & Priority */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="notice-category" className="block text-xs font-semibold text-slate-800 mb-1">
                Category <span className="text-red-500">*</span>
              </label>
              <select
                id="notice-category"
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
              <label htmlFor="notice-priority" className="block text-xs font-semibold text-slate-800 mb-1">
                Priority / Urgency <span className="text-red-500">*</span>
              </label>
              <select
                id="notice-priority"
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
              <label htmlFor="notice-audience" className="block text-xs font-semibold text-slate-800 mb-1">
                Target Audience <span className="text-red-500">*</span>
              </label>
              <select
                id="notice-audience"
                value={targetAudience}
                onChange={(e) => {
                  setTargetAudience(e.target.value as NoticeAudience);
                  setDepartmentId("");
                  setProgrammeId("");
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#1657D9]"
              >
                <option value="CAMPUS_WIDE">Campus Wide (All Students & Faculty)</option>
                <option value="STUDENTS_ONLY">All Students Only</option>
                <option value="FACULTY_ONLY">All Faculty Members Only</option>
                <option value="DEPARTMENT_SCOPED">Department Scoped (Specific Academic Unit)</option>
                <option value="PROGRAMME_SCOPED">Programme Scoped (Specific Degree Cohort)</option>
              </select>
            </div>

            {targetAudience === "DEPARTMENT_SCOPED" && (
              <div>
                <label htmlFor="notice-department" className="block text-xs font-semibold text-slate-800 mb-1">
                  Select Department <span className="text-red-500">*</span>
                </label>
                <select
                  id="notice-department"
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
                <label htmlFor="notice-programme" className="block text-xs font-semibold text-slate-800 mb-1">
                  Select Academic Programme <span className="text-red-500">*</span>
                </label>
                <select
                  id="notice-programme"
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

          {/* Content */}
          <div>
            <label htmlFor="notice-content" className="block text-xs font-semibold text-slate-800 mb-1">
              Notice Content <span className="text-red-500">*</span>
            </label>
            <textarea
              id="notice-content"
              rows={6}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Provide the complete institutional notice, instruction, or circular text here..."
              className={`w-full px-3 py-2 border rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1657D9] ${
                formErrors.content ? "border-red-400 bg-red-50/30" : "border-slate-300"
              }`}
            />
            {formErrors.content && <p className="text-red-500 text-[11px] mt-1">{formErrors.content}</p>}
          </div>

          {/* Expiry Date & Acknowledgement Settings */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div>
              <label htmlFor="notice-expiry" className="block text-xs font-semibold text-slate-800 mb-1">
                Valid Until (Optional Expiry Date)
              </label>
              <input
                id="notice-expiry"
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

        {/* Footer Actions */}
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
            form="notice-form"
            disabled={isSubmitting}
            className="px-5 py-2 bg-[#1657D9] text-white rounded-lg text-xs font-medium hover:bg-blue-700 transition shadow-xs flex items-center space-x-1.5 disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                <span>Saving Draft...</span>
              </>
            ) : (
              <>
                <Icon name="check" className="w-4 h-4" />
                <span>{mode === "create" ? "Save Notice Draft" : "Update Notice Draft"}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
