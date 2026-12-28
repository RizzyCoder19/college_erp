"use client";

import React, { useState, useEffect, useMemo } from "react";
import { Icon } from "@/components/common/Icon";
import { TactileButton } from "@/components/ui/tactile";
import { GlassSurface } from "@/components/ui/glass";
import { useAcademicYear } from "@/components/layout/AcademicYearContext";
import { FacultyTeachingAssignmentDTO } from "@/lib/actions/portalFaculty";
import { FacultyGradingWorkspace } from "@/components/modules/portal/FacultyGradingWorkspace";
import {
  AcademicResourceCategory,
  AcademicResourceDTO,
  AcademicResourceStatus,
  listFacultyAcademicResourcesAction,
  createFacultyAcademicResourceAction,
  updateFacultyResourceStatusAction,
  deleteFacultyAcademicResourceAction,
} from "@/lib/actions/academicResources";

type ResourceTab =
  | "ASSIGNMENT"
  | "NOTES"
  | "IMPORTANT_QUESTIONS"
  | "SYLLABUS"
  | "PAPER_PATTERN"
  | "INTERNAL_MARKS"
  | "ANNOUNCEMENT";

const TABS: Array<{ id: ResourceTab; label: string; hint: string }> = [
  { id: "ASSIGNMENT", label: "Assignments", hint: "Tasks, instructions, deadlines, and supporting files." },
  { id: "NOTES", label: "Notes & Material", hint: "Lecture notes, chapter PDFs, slides, and reference reading." },
  { id: "IMPORTANT_QUESTIONS", label: "Important Questions", hint: "Faculty-provided revision questions (not guaranteed exam questions)." },
  { id: "SYLLABUS", label: "Syllabus", hint: "Authorized syllabus documents supplementing the Academics master record." },
  { id: "PAPER_PATTERN", label: "Paper Patterns", hint: "Sample structures, mark distributions, and practice papers (unofficial unless approved)." },
  { id: "INTERNAL_MARKS", label: "Internal Marks", hint: "Manage internal assessment components using existing grading workflows." },
  { id: "ANNOUNCEMENT", label: "Announcements", hint: "Subject & class announcements scoped strictly to your assigned cohorts." },
];

function formatFileSize(bytes: number | null): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface FacultyAcademicResourcesViewProps {
  assignments: FacultyTeachingAssignmentDTO[];
}

export const FacultyAcademicResourcesView: React.FC<FacultyAcademicResourcesViewProps> = ({
  assignments,
}) => {
  const { selectedYearCode } = useAcademicYear();
  const [activeTab, setActiveTab] = useState<ResourceTab>("ASSIGNMENT");
  const [resources, setResources] = useState<AcademicResourceDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"ALL" | AcademicResourceStatus>("ALL");

  // Create form modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formAssignmentId, setFormAssignmentId] = useState<string>(assignments[0]?.id || "");
  const [formTitle, setFormTitle] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formUnit, setFormUnit] = useState("");
  const [formDueDate, setFormDueDate] = useState("");
  const [formStatus, setFormStatus] = useState<AcademicResourceStatus>("DRAFT");
  const [formFile, setFormFile] = useState<File | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    listFacultyAcademicResourcesAction()
      .then((res) => {
        if (!active) return;
        if (res.success && res.data) setResources(res.data);
        else setErrorMsg(res.error || "Unable to load resources.");
      })
      .catch(() => {
        if (active) setErrorMsg("Unable to load resources.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const refreshList = async () => {
    setLoading(true);
    const res = await listFacultyAcademicResourcesAction();
    if (res.success && res.data) setResources(res.data);
    setLoading(false);
  };

  const tabMeta = TABS.find((t) => t.id === activeTab) || TABS[0];

  const visibleResources = useMemo(() => {
    if (activeTab === "INTERNAL_MARKS") return [];
    return resources.filter((r) => {
      if (r.category !== activeTab) return false;
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      return true;
    });
  }, [resources, activeTab, statusFilter]);

  const draftCount = resources.filter((r) => r.status === "DRAFT").length;
  const publishedCount = resources.filter((r) => r.status === "PUBLISHED").length;

  const openCreate = () => {
    setFormAssignmentId(assignments[0]?.id || "");
    setFormTitle("");
    setFormDescription("");
    setFormUnit("");
    setFormDueDate("");
    setFormStatus("PUBLISHED");
    setFormFile(null);
    setFormError(null);
    setShowCreateModal(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeTab === "INTERNAL_MARKS") return;
    setFormError(null);
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.set("teachingAssignmentId", formAssignmentId);
      fd.set("category", activeTab as AcademicResourceCategory);
      fd.set("status", formStatus);
      fd.set("title", formTitle);
      fd.set("description", formDescription);
      if (formUnit.trim()) fd.set("unitOrTopic", formUnit.trim());
      if (activeTab === "ASSIGNMENT" && formDueDate) fd.set("dueDate", formDueDate);
      fd.set("academicYearCode", selectedYearCode || "2026-27");
      if (formFile) fd.set("file", formFile);

      const res = await createFacultyAcademicResourceAction(fd);
      if (!res.success) {
        setFormError(res.error || "Unable to save resource.");
        return;
      }
      setShowCreateModal(false);
      setSuccessMsg(
        formStatus === "PUBLISHED"
          ? `Published "${res.data?.title}" to enrolled students.`
          : `Saved draft "${res.data?.title}" (private to faculty).`
      );
      await refreshList();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save resource.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (item: AcademicResourceDTO) => {
    const next: AcademicResourceStatus = item.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED";
    const res = await updateFacultyResourceStatusAction(item.id, next);
    if (!res.success) {
      setErrorMsg(res.error || "Failed to update status.");
      return;
    }
    setSuccessMsg(`"${item.title}" is now ${next === "PUBLISHED" ? "PUBLISHED" : "DRAFT"}.`);
    await refreshList();
  };

  const handleDelete = async (item: AcademicResourceDTO) => {
    if (typeof window !== "undefined" && !window.confirm(`Delete "${item.title}" permanently?`)) return;
    const res = await deleteFacultyAcademicResourceAction(item.id);
    if (!res.success) {
      setErrorMsg(res.error || "Failed to delete resource.");
      return;
    }
    setSuccessMsg(`Deleted "${item.title}".`);
    await refreshList();
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-bold bg-[#0B1528] text-white">
                Academic Resources &amp; Learning Centre
              </span>
              {selectedYearCode && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-semibold bg-blue-50 text-[#1657D9] border border-blue-200 font-mono">
                  AY {selectedYearCode}
                </span>
              )}
            </div>
            <h2 className="text-xl font-bold font-serif text-[#0B1528]">
              Publish Course Material &amp; Class Resources
            </h2>
            <p className="text-[13px] text-slate-600">
              {tabMeta.hint}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <GlassSurface className="rounded-xl border border-slate-200/80">
              <div className="flex items-center gap-3 px-3.5 py-2 text-[12px] rpihm-tabular">
                <span className="text-slate-600">
                  Published: <strong className="text-emerald-700">{publishedCount}</strong>
                </span>
                <span className="text-slate-300">|</span>
                <span className="text-slate-600">
                  Drafts: <strong className="text-[#0B1528]">{draftCount}</strong>
                </span>
              </div>
            </GlassSurface>

            {activeTab !== "INTERNAL_MARKS" && (
              <TactileButton
                variant="primary"
                size="md"
                id="faculty-resource-create-btn"
                disabled={assignments.length === 0}
                onClick={openCreate}
              >
                + Publish {tabMeta.label.replace(/s$/, "")}
              </TactileButton>
            )}
          </div>
        </div>

        {/* Category Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-3 border-t border-slate-100" role="tablist">
          {TABS.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(t.id)}
                className={`px-3.5 py-2 rounded-xl text-[13px] font-semibold whitespace-nowrap cursor-pointer transition-all shrink-0 ${
                  active
                    ? "bg-[#0B1528] text-white shadow-xs"
                    : "bg-slate-100/80 text-slate-700 hover:bg-slate-200/80"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Feedback Alerts */}
      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] text-rose-900 flex justify-between items-center">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="font-bold cursor-pointer">Dismiss</button>
        </div>
      )}
      {successMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] text-emerald-900 flex justify-between items-center">
          <span>{successMsg}</span>
          <button type="button" onClick={() => setSuccessMsg(null)} className="font-bold cursor-pointer">Dismiss</button>
        </div>
      )}

      {/* Storage Honesty Banner */}
      {activeTab !== "INTERNAL_MARKS" && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-[12px] text-amber-950">
          <strong>Environment note:</strong> File uploads use local private development storage (`storage/private_documents/academic_resources/`) served through an authenticated download endpoint. Persistent cloud object storage and formal database migration are required prior to production deployment.
        </div>
      )}

      {/* Internal Assessment Reuses Existing Grading Workspace */}
      {activeTab === "INTERNAL_MARKS" ? (
        <FacultyGradingWorkspace />
      ) : (
        <div className="space-y-4">
          {/* Status filter */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
              {(["ALL", "PUBLISHED", "DRAFT"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold cursor-pointer ${
                    statusFilter === st ? "bg-white text-[#0B1528] shadow-2xs" : "text-slate-600"
                  }`}
                >
                  {st === "ALL" ? "All" : st === "PUBLISHED" ? "Published" : "Drafts"}
                </button>
              ))}
            </div>
            <span className="text-[12px] text-slate-500 rpihm-tabular">
              {visibleResources.length} item{visibleResources.length === 1 ? "" : "s"} in {tabMeta.label}
            </span>
          </div>

          {loading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-[14px] text-slate-500">
              Loading academic resources...
            </div>
          ) : visibleResources.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-2">
              <div className="text-[15px] font-bold text-[#0B1528]">
                No {tabMeta.label.toLowerCase()} yet
              </div>
              <p className="text-[13px] text-slate-500 max-w-md mx-auto">
                Publish {tabMeta.label.toLowerCase()} for your assigned classes. Published items appear immediately in enrolled students&apos; Learning Resources portal.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleResources.map((item) => (
                <article
                  key={item.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[12px] font-bold px-2 py-0.5 rounded bg-blue-50 text-[#1657D9] border border-blue-200">
                          {item.subjectCode}
                        </span>
                        <span
                          className={`text-[12px] font-bold px-2 py-0.5 rounded-full border ${
                            item.status === "PUBLISHED"
                              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                              : "bg-amber-50 text-amber-800 border-amber-200"
                          }`}
                        >
                          {item.status}
                        </span>
                        {item.unitOrTopic && (
                          <span className="text-[12px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                            {item.unitOrTopic}
                          </span>
                        )}
                      </div>
                      <h3 className="text-[16px] font-bold text-[#0B1528]">{item.title}</h3>
                      <p className="text-[13px] text-slate-600">
                        {item.programmeCode} Sem {item.semesterNumber} • {item.divisionName}
                        {item.dueDate ? ` • Due: ${item.dueDate}` : ""}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {item.fileName && (
                        <a
                          href={`/api/resources/${item.id}/download`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[12px] font-semibold text-[#0B1528]"
                        >
                          <Icon name="document-text" className="w-3.5 h-3.5" />
                          <span>{item.fileName}</span>
                          {item.fileSizeBytes ? <span className="text-slate-500">({formatFileSize(item.fileSizeBytes)})</span> : null}
                        </a>
                      )}
                      <TactileButton
                        variant="secondary"
                        size="sm"
                        onClick={() => handleToggleStatus(item)}
                      >
                        {item.status === "PUBLISHED" ? "Move to Draft" : "Publish"}
                      </TactileButton>
                      <TactileButton
                        variant="destructive"
                        size="sm"
                        onClick={() => handleDelete(item)}
                      >
                        Delete
                      </TactileButton>
                    </div>
                  </div>

                  <p className="text-[14px] text-slate-700 whitespace-pre-wrap leading-relaxed">
                    {item.description}
                  </p>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Create Resource Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleCreate} className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-[#0B1528]">New {tabMeta.label.replace(/s$/, "")}</h3>
              <button type="button" onClick={() => setShowCreateModal(false)} className="text-slate-500 hover:text-slate-800 p-1 cursor-pointer">
                <Icon name="x-mark" className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-[13px] text-rose-900">
                {formError}
              </div>
            )}

            <div className="space-y-3 text-[13px]">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Assigned Class / Subject</label>
                <select
                  value={formAssignmentId}
                  onChange={(e) => setFormAssignmentId(e.target.value)}
                  className="rpihm-input-recessed w-full px-3 py-2"
                  required
                >
                  {assignments.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.subjectCode} — {a.subjectTitle} ({a.programmeCode} Sem {a.semesterNumber} {a.divisionName})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Title</label>
                <input
                  id="faculty-resource-title-input"
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g. Unit 1 Practice Sheet"
                  className="rpihm-input-recessed w-full px-3 py-2"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Instructions / Description</label>
                <textarea
                  id="faculty-resource-desc-input"
                  rows={3}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Clear instructions, topics covered, or notes..."
                  className="rpihm-input-recessed w-full px-3 py-2"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Unit / Topic (Optional)</label>
                  <input
                    type="text"
                    value={formUnit}
                    onChange={(e) => setFormUnit(e.target.value)}
                    placeholder="e.g. Unit 2: SQL Joins"
                    className="rpihm-input-recessed w-full px-3 py-2"
                  />
                </div>
                {activeTab === "ASSIGNMENT" ? (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Deadline</label>
                    <input
                      type="date"
                      value={formDueDate}
                      onChange={(e) => setFormDueDate(e.target.value)}
                      className="rpihm-input-recessed w-full px-3 py-2"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Visibility</label>
                    <select
                      value={formStatus}
                      onChange={(e) => setFormStatus(e.target.value as AcademicResourceStatus)}
                      className="rpihm-input-recessed w-full px-3 py-2"
                    >
                      <option value="PUBLISHED">Publish immediately</option>
                      <option value="DRAFT">Save as Draft (private)</option>
                    </select>
                  </div>
                )}
              </div>

              {activeTab === "ASSIGNMENT" && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Visibility</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as AcademicResourceStatus)}
                    className="rpihm-input-recessed w-full px-3 py-2"
                  >
                    <option value="PUBLISHED">Publish immediately</option>
                    <option value="DRAFT">Save as Draft (private)</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Supporting File (Optional — PDF, DOCX, PPTX, JPG, PNG, TXT; max 10 MB)
                </label>
                <input
                  type="file"
                  accept=".pdf,.docx,.pptx,.jpg,.jpeg,.png,.txt"
                  onChange={(e) => setFormFile(e.target.files?.[0] || null)}
                  className="block w-full text-[12px] text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-slate-200 file:bg-slate-50 file:text-slate-800 file:font-semibold hover:file:bg-slate-100"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <TactileButton variant="secondary" size="md" onClick={() => setShowCreateModal(false)}>
                Cancel
              </TactileButton>
              <TactileButton type="submit" variant="primary" size="md" disabled={submitting}>
                {submitting ? "Saving..." : formStatus === "PUBLISHED" ? "Publish Resource" : "Save Draft"}
              </TactileButton>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
