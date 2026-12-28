"use client";

import React, { useState, useEffect, useMemo } from "react";
import { Icon } from "@/components/common/Icon";
import { GlassSurface } from "@/components/ui/glass";
import { useAcademicYear } from "@/components/layout/AcademicYearContext";
import {
  AcademicResourceDTO,
  listStudentLearningResourcesAction,
} from "@/lib/actions/academicResources";

type StudentResourceTab =
  | "ASSIGNMENT"
  | "NOTES"
  | "IMPORTANT_QUESTIONS"
  | "SYLLABUS"
  | "PAPER_PATTERN"
  | "ANNOUNCEMENT";

const TABS: Array<{ id: StudentResourceTab; label: string; disclaimer?: string }> = [
  { id: "ASSIGNMENT", label: "Assignments" },
  { id: "NOTES", label: "Notes & Materials" },
  {
    id: "IMPORTANT_QUESTIONS",
    label: "Important Questions",
    disclaimer: "Faculty-provided preparation questions — not guaranteed examination questions.",
  },
  { id: "SYLLABUS", label: "Syllabus" },
  {
    id: "PAPER_PATTERN",
    label: "Paper Patterns",
    disclaimer: "Unofficial practice patterns & structures unless officially approved by the University.",
  },
  { id: "ANNOUNCEMENT", label: "Subject Announcements" },
];

function formatFileSize(bytes: number | null): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const StudentLearningResourcesView: React.FC = () => {
  const { selectedYearCode } = useAcademicYear();
  const [activeTab, setActiveTab] = useState<StudentResourceTab>("ASSIGNMENT");
  const [resources, setResources] = useState<AcademicResourceDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [subjectFilter, setSubjectFilter] = useState<string>("ALL");

  useEffect(() => {
    let active = true;
    listStudentLearningResourcesAction()
      .then((res) => {
        if (!active) return;
        if (res.success && res.data) setResources(res.data);
        else setErrorMsg(res.error || "Unable to load learning resources.");
      })
      .catch(() => {
        if (active) setErrorMsg("Unable to load learning resources.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const subjectOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of resources) {
      map.set(r.subjectCode, r.subjectTitle);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [resources]);

  const tabMeta = TABS.find((t) => t.id === activeTab) || TABS[0];

  const visibleItems = useMemo(() => {
    return resources.filter((r) => {
      if (r.category !== activeTab) return false;
      if (subjectFilter !== "ALL" && r.subjectCode !== subjectFilter) return false;
      return true;
    });
  }, [resources, activeTab, subjectFilter]);

  const todayStr = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-bold bg-[#0B1528] text-white">
                Learning Resources
              </span>
              {selectedYearCode && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-semibold bg-blue-50 text-[#1657D9] border border-blue-200 font-mono">
                  AY {selectedYearCode}
                </span>
              )}
            </div>
            <h2 className="text-xl font-bold font-serif text-[#0B1528]">
              Your Subject Notes, Assignments &amp; Study Material
            </h2>
            <p className="text-[13px] text-slate-600">
              Automatically scoped to your enrolled programme, semester, and division. Only published items are shown.
            </p>
          </div>

          <GlassSurface className="rounded-xl border border-slate-200/80 shrink-0">
            <div className="px-4 py-2 text-[12px] text-slate-600 rpihm-tabular">
              Total available: <strong className="text-[#0B1528]">{resources.length}</strong>
            </div>
          </GlassSurface>
        </div>

        {/* Category Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-3 border-t border-slate-100" role="tablist">
          {TABS.map((t) => {
            const active = activeTab === t.id;
            const count = resources.filter((r) => r.category === t.id).length;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(t.id)}
                className={`px-3.5 py-2 rounded-xl text-[13px] font-semibold whitespace-nowrap cursor-pointer transition-all shrink-0 inline-flex items-center gap-1.5 ${
                  active
                    ? "bg-[#0B1528] text-white shadow-xs"
                    : "bg-slate-100/80 text-slate-700 hover:bg-slate-200/80"
                }`}
              >
                <span>{t.label}</span>
                {count > 0 && (
                  <span className={`px-1.5 py-0.5 rounded-full text-[11px] font-mono leading-none ${active ? "bg-white/20 text-white" : "bg-white text-slate-700 border border-slate-200"}`}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Honest Disclaimer if applicable */}
      {tabMeta.disclaimer && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-[13px] text-amber-950">
          <strong>Note:</strong> {tabMeta.disclaimer}
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] text-rose-900">
          {errorMsg}
        </div>
      )}

      {/* Subject filter */}
      {subjectOptions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="student-resource-subject" className="text-[12px] font-semibold text-slate-600">
            Filter by subject:
          </label>
          <select
            id="student-resource-subject"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="rpihm-input-recessed px-3 py-1.5 text-[13px] min-h-[36px]"
          >
            <option value="ALL">All Enrolled Subjects</option>
            {subjectOptions.map(([code, title]) => (
              <option key={code} value={code}>
                {code} — {title}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Content List */}
      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-[14px] text-slate-500">
          Loading learning resources...
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-2">
          <div className="text-[15px] font-bold text-[#0B1528]">
            No {tabMeta.label.toLowerCase()} published yet
          </div>
          <p className="text-[13px] text-slate-500 max-w-md mx-auto">
            When your faculty publish {tabMeta.label.toLowerCase()} for your enrolled subjects, they will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleItems.map((item) => {
            const isOverdue = Boolean(item.dueDate && item.dueDate < todayStr);
            return (
              <article
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[12px] font-bold px-2 py-0.5 rounded bg-blue-50 text-[#1657D9] border border-blue-200">
                        {item.subjectCode}
                      </span>
                      {item.unitOrTopic && (
                        <span className="text-[12px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          {item.unitOrTopic}
                        </span>
                      )}
                      {item.dueDate && (
                        <span
                          className={`text-[12px] font-bold px-2 py-0.5 rounded-full border ${
                            isOverdue
                              ? "bg-rose-50 text-[#D92534] border-rose-200"
                              : "bg-emerald-50 text-emerald-800 border-emerald-200"
                          }`}
                        >
                          {isOverdue ? `Overdue (${item.dueDate})` : `Due: ${item.dueDate}`}
                        </span>
                      )}
                    </div>
                    <h3 className="text-[16px] font-bold text-[#0B1528]">{item.title}</h3>
                    <p className="text-[12px] text-slate-500">
                      {item.subjectTitle} • By {item.authorName}
                      {item.publishedAt ? ` • Published ${new Date(item.publishedAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}` : ""}
                    </p>
                  </div>

                  {item.fileName && (
                    <a
                      href={`/api/resources/${item.id}/download`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B1528] hover:bg-[#1657D9] text-white text-[13px] font-semibold transition-colors"
                    >
                      <Icon name="document-text" className="w-4 h-4" />
                      <span>Download {item.fileName}</span>
                      {item.fileSizeBytes ? <span className="text-blue-200 text-[12px]">({formatFileSize(item.fileSizeBytes)})</span> : null}
                    </a>
                  )}
                </div>

                <p className="text-[14px] text-slate-700 whitespace-pre-wrap leading-relaxed">
                  {item.description}
                </p>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
