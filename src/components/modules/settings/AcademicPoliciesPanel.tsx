"use client";

import React, { useState, useEffect, useTransition, useCallback } from "react";
import {
  listAcademicPoliciesAction,
  createAcademicPolicyAction,
  updateAcademicPolicyAction,
  transitionAcademicPolicyStatusAction,
  simulatePolicyAgainstSessionAction,
  AcademicPolicyDTO,
  AcademicPolicyConfig,
  PolicyCategory,
  PolicyStatus,
} from "@/lib/actions/policies";
import { getAcademicCalendarSettingsAction } from "@/lib/actions/settings";
import { getExamSessionsAction } from "@/lib/actions/examinations";
import { getSemestersAction } from "@/lib/actions/academics";

interface AcademicPoliciesPanelProps {
  userRole: string;
}

const CATEGORY_LABELS: Record<PolicyCategory, string> = {
  EXAMINATION_COMPILATION: "Examination & Result Compilation",
  ATKT_PROGRESSION: "ATKT & Semester Progression",
  ATTENDANCE_ELIGIBILITY: "Attendance Eligibility",
  GRADING_SCALE: "Grading Scale & SGPA/CGPA",
  GENERAL: "General Academic Governance",
};

const STATUS_BADGE_STYLES: Record<PolicyStatus, string> = {
  DRAFT: "bg-slate-100 text-slate-600 border-slate-300",
  PROPOSED: "bg-slate-100 text-slate-700 border-slate-300",
  SUBMITTED: "bg-blue-50 text-[#1657D9] border-blue-200",
  UNDER_REVIEW: "bg-indigo-50 text-indigo-800 border-indigo-200",
  DECISION_RECORDED: "bg-purple-50 text-purple-800 border-purple-200",
  PROVISIONAL: "bg-amber-50 text-amber-800 border-amber-300",
  APPROVED: "bg-emerald-50 text-emerald-800 border-emerald-300",
  REJECTED: "bg-red-50 text-[#D92534] border-red-200",
  SUPERSEDED: "bg-slate-100 text-slate-500 border-slate-200 line-through",
};

const DEFAULT_CONFIG: AcademicPolicyConfig = {
  separatePassingHeads: false,
  componentWeightsEnabled: false,
  atktMaxFailedSubjects: 2,
  publicationAuthorityRole: "ALL_AUTHORIZED",
  cumulativeCgpaEnabled: true,
  graceMarksRule: "NONE",
  graceMarksParam: 0,
  minTheoryAttendancePct: 75,
  minPracticalAttendancePct: 85,
  policyVersion: "UNRATIFIED-PROTOTYPE-V1",
};

export function AcademicPoliciesPanel({ userRole }: AcademicPoliciesPanelProps) {
  const isPrincipal = userRole === "SYSTEM_ADMIN";
  const canAuthor = userRole === "SYSTEM_ADMIN" || userRole === "ACADEMIC_ADMIN";

  const [policies, setPolicies] = useState<AcademicPolicyDTO[]>([]);
  const [academicYears, setAcademicYears] = useState<Array<{ id: string; code: string; name: string; isCurrent: boolean }>>([]);
  const [examSessions, setExamSessions] = useState<Array<{ id: string; name: string; semesterId?: string }>>([]);
  const [semesters, setSemesters] = useState<Array<{ id: string; label: string }>>([]);

  const [filterCategory, setFilterCategory] = useState<string>("ALL");
  const [filterStatus, setFilterStatus] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [selectedPolicy, setSelectedPolicy] = useState<AcademicPolicyDTO | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Create / New Version form state
  const [formCode, setFormCode] = useState("EXAM-COMP-2026");
  const [formTitle, setFormTitle] = useState("");
  const [formCategory, setFormCategory] = useState<PolicyCategory>("EXAMINATION_COMPILATION");
  const [formAcademicYearId, setFormAcademicYearId] = useState<string>("");
  const [formEffectiveFrom, setFormEffectiveFrom] = useState<string>("");
  const [formEffectiveTo, setFormEffectiveTo] = useState<string>("");
  const [formDescription, setFormDescription] = useState("");
  const [formRationale, setFormRationale] = useState("");
  const [formIsPrototype, setFormIsPrototype] = useState(true);
  const [formConfig, setFormConfig] = useState<AcademicPolicyConfig>({ ...DEFAULT_CONFIG });

  // Governance transition state
  const [transitionNotes, setTransitionNotes] = useState("");
  const [ratifyConfirm, setRatifyConfirm] = useState(false);

  // Simulation state
  const [simSessionId, setSimSessionId] = useState("");
  const [simSemesterId, setSimSemesterId] = useState("");
  const [simResult, setSimResult] = useState<{
    policyCode: string;
    policyVersion: string;
    isPrototype: boolean;
    policyStatus: PolicyStatus;
    totalStudents: number;
    passedCount: number;
    atktCount: number;
    failedCount: number;
    withheldCount: number;
    averageSgpa: number;
    sampleResults: Array<{
      studentId: string;
      percentage: number;
      sgpa: number;
      letterGrade: string;
      resultStatus: string;
    }>;
  } | null>(null);

  const loadData = useCallback(() => {
    startTransition(async () => {
      const [polRes, ayRes, sessRes, semRes] = await Promise.all([
        listAcademicPoliciesAction({
          category: filterCategory,
          status: filterStatus,
          search: searchQuery,
        }),
        getAcademicCalendarSettingsAction(),
        getExamSessionsAction(),
        getSemestersAction(),
      ]);

      if (polRes.success && polRes.data) {
        setPolicies(polRes.data);
        if (selectedPolicy) {
          const refreshed = polRes.data.find((p) => p.id === selectedPolicy.id);
          if (refreshed) setSelectedPolicy(refreshed);
        }
      } else {
        setFeedback({ type: "error", text: polRes.error || "Failed to load policies." });
      }

      if (ayRes.success && ayRes.data) {
        setAcademicYears(ayRes.data);
      }

      if (sessRes.success && sessRes.data) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const mapped = sessRes.data.map((s: any) => ({
          id: String(s.id),
          name: String(s.name || s.title || s.code || s.id),
          semesterId: s.semesterId ? String(s.semesterId) : undefined,
        }));
        setExamSessions(mapped);
        if (mapped.length > 0 && !simSessionId) {
          setSimSessionId(mapped[0].id);
        }
      }

      if (semRes.success && semRes.data) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const semList: Array<{ id: string; label: string }> = semRes.data.map((sem: any) => ({
          id: String(sem.id),
          label: `${sem.programme?.code || "PROG"} — Sem ${sem.semesterNumber}`,
        }));
        setSemesters(semList);
        if (semList.length > 0 && !simSemesterId) {
          setSimSemesterId(semList[0].id);
        }
      }
    });
  }, [filterCategory, filterStatus, searchQuery, selectedPolicy, simSessionId, simSemesterId]);

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterCategory, filterStatus]);

  const activeOfficialCount = policies.filter((p) => p.status === "APPROVED" && !p.isPrototype).length;
  const provisionalCount = policies.filter((p) => p.status === "PROVISIONAL").length;
  const proposedCount = policies.filter((p) => p.status === "PROPOSED").length;

  function openNewPolicyModal(basePolicy?: AcademicPolicyDTO) {
    if (basePolicy) {
      setFormCode(basePolicy.code);
      setFormTitle(`${basePolicy.title} (v${basePolicy.version + 1})`);
      setFormCategory(basePolicy.category);
      setFormAcademicYearId(basePolicy.academicYearId || "");
      setFormDescription(basePolicy.description || "");
      setFormRationale("");
      setFormIsPrototype(true);
      setFormConfig({ ...basePolicy.config });
    } else {
      setFormCode("EXAM-COMP-2026");
      setFormTitle("");
      setFormCategory("EXAMINATION_COMPILATION");
      setFormAcademicYearId("");
      setFormDescription("");
      setFormRationale("");
      setFormIsPrototype(true);
      setFormConfig({ ...DEFAULT_CONFIG });
    }
    setIsCreateOpen(true);
  }

  function handleCreatePolicy(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await createAcademicPolicyAction({
        code: formCode,
        title: formTitle,
        category: formCategory,
        academicYearId: formAcademicYearId || null,
        effectiveFrom: formEffectiveFrom || null,
        effectiveTo: formEffectiveTo || null,
        description: formDescription,
        rationale: formRationale,
        isPrototype: formIsPrototype,
        initialStatus: formIsPrototype ? "PROVISIONAL" : "PROPOSED",
        config: formConfig,
      });

      if (res.success && res.data) {
        setFeedback({
          type: "success",
          text: `Created policy ${res.data.code} v${res.data.version} (${res.data.status}).`,
        });
        setIsCreateOpen(false);
        setSelectedPolicy(res.data);
        loadData();
      } else {
        setFeedback({ type: "error", text: res.error || "Failed to create policy." });
      }
    });
  }

  function handleSaveDraftUpdates() {
    if (!selectedPolicy) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await updateAcademicPolicyAction(selectedPolicy.id, {
        title: selectedPolicy.title,
        description: selectedPolicy.description,
        rationale: selectedPolicy.rationale,
        config: selectedPolicy.config,
      });
      if (res.success && res.data) {
        setSelectedPolicy(res.data);
        setFeedback({ type: "success", text: `Updated draft ${res.data.code} v${res.data.version}.` });
        loadData();
      } else {
        setFeedback({ type: "error", text: res.error || "Failed to update policy draft." });
      }
    });
  }

  function handleTransition(targetStatus: PolicyStatus) {
    if (!selectedPolicy) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await transitionAcademicPolicyStatusAction(
        selectedPolicy.id,
        targetStatus,
        transitionNotes,
        targetStatus === "APPROVED" ? { ratifyAsOfficial: ratifyConfirm } : undefined
      );
      if (res.success && res.data) {
        setSelectedPolicy(res.data);
        setTransitionNotes("");
        setRatifyConfirm(false);
        setFeedback({
          type: "success",
          text: `Policy ${res.data.code} v${res.data.version} transitioned to ${res.data.status}.`,
        });
        loadData();
      } else {
        setFeedback({ type: "error", text: res.error || "Governance transition failed." });
      }
    });
  }

  function handleRunSimulation() {
    if (!selectedPolicy || !simSessionId || !simSemesterId) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await simulatePolicyAgainstSessionAction({
        policyId: selectedPolicy.id,
        examSessionId: simSessionId,
        semesterId: simSemesterId,
      });
      if (res.success && res.data) {
        setSimResult(res.data);
        setFeedback({
          type: "success",
          text: `Simulation completed for ${res.data.policyCode} (${res.data.totalStudents} students evaluated).`,
        });
        loadData();
      } else {
        setFeedback({ type: "error", text: res.error || "Simulation could not be completed." });
      }
    });
  }

  return (
    <div className="space-y-6">
      {/* Governance Warning / Status Banner */}
      <div
        className={`rounded-xl border p-4 text-xs flex flex-col md:flex-row md:items-center justify-between gap-3 ${
          activeOfficialCount > 0
            ? "bg-emerald-50 border-emerald-200 text-emerald-900"
            : "bg-amber-50 border-amber-300 text-amber-950"
        }`}
      >
        <div className="space-y-1">
          <div className="font-bold uppercase tracking-wider flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                activeOfficialCount > 0 ? "bg-emerald-600" : "bg-[#D92534]"
              }`}
            />
            {activeOfficialCount > 0
              ? `Academic Council Ratified Regulations Active (${activeOfficialCount})`
              : "UNRATIFIED-PROTOTYPE MODE — Formal Academic Council Ratification Pending"}
          </div>
          <p className="text-slate-700 leading-relaxed">
            {activeOfficialCount > 0
              ? "Official result compilation and progression gates are governed by formally ratified Academic Council policies."
              : "Provisional prototype profiles support full simulation and demonstration of grading, SGPA, and ATKT workflows. Official result publication remains fail-closed until Principal ratifies a non-prototype policy."}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {canAuthor && (
            <button
              onClick={() => openNewPolicyModal()}
              className="px-4 py-2 rounded-lg bg-[#1657D9] text-white text-xs font-semibold hover:bg-[#1248B8] transition-colors shadow-xs"
            >
              + Draft New Policy
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Ratified Official Policies</p>
          <p className="text-2xl font-bold text-[#0B192C] mt-1">{activeOfficialCount}</p>
          <p className="text-xs text-slate-500 mt-0.5">Authorized for official publication</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Provisional Prototype Profiles</p>
          <p className="text-2xl font-bold text-amber-700 mt-1">{provisionalCount}</p>
          <p className="text-xs text-slate-500 mt-0.5">Simulation &amp; workflow testing only</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Pending Council Review</p>
          <p className="text-2xl font-bold text-[#1657D9] mt-1">{proposedCount}</p>
          <p className="text-xs text-slate-500 mt-0.5">Proposed drafts awaiting Principal decision</p>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-[#D92534]"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && loadData()}
          placeholder="Search policy code or title..."
          className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#1657D9]"
        />
        <select
          value={filterCategory}
          onChange={(e) => setFilterCategory(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
        >
          <option value="ALL">All Categories</option>
          {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
        >
          <option value="ALL">All Lifecycle States</option>
          <option value="PROPOSED">PROPOSED</option>
          <option value="PROVISIONAL">PROVISIONAL</option>
          <option value="APPROVED">APPROVED (Ratified)</option>
          <option value="REJECTED">REJECTED</option>
          <option value="SUPERSEDED">SUPERSEDED</option>
        </select>
        <button
          onClick={loadData}
          disabled={isPending}
          className="px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700"
        >
          Apply
        </button>
      </div>

      {/* Policy Registry Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                <th className="py-3 px-4">Code &amp; Version</th>
                <th className="py-3 px-4">Policy Title &amp; Category</th>
                <th className="py-3 px-4">Applicability</th>
                <th className="py-3 px-4">Classification</th>
                <th className="py-3 px-4">Lifecycle State</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {policies.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No academic policies match the current filters.
                  </td>
                </tr>
              ) : (
                policies.map((p) => (
                  <tr
                    key={p.id}
                    className={`hover:bg-slate-50 transition-colors ${
                      selectedPolicy?.id === p.id ? "bg-blue-50/50" : ""
                    }`}
                  >
                    <td className="py-3 px-4 font-mono font-bold text-[#0B192C]">
                      {p.code} <span className="text-slate-500 font-normal">v{p.version}</span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{p.title}</div>
                      <div className="text-slate-500">{CATEGORY_LABELS[p.category] || p.category}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      {p.academicYearCode ? p.academicYearCode : "Institution-Wide"}
                    </td>
                    <td className="py-3 px-4">
                      {p.isPrototype ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-300">
                          UNRATIFIED-PROTOTYPE
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-300">
                          INSTITUTIONAL REGULATION
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                          STATUS_BADGE_STYLES[p.status]
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-2">
                      <button
                        onClick={() => {
                          setSelectedPolicy(p);
                          setSimResult(null);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#071322] text-white font-semibold hover:bg-[#0B192C]"
                      >
                        Inspect / Govern
                      </button>
                      {canAuthor && (
                        <button
                          onClick={() => openNewPolicyModal(p)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 font-medium"
                        >
                          New Version
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected Policy Detail, Governance Workflow, Simulation & Audit History */}
      {selectedPolicy && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-6">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                  {selectedPolicy.code} v{selectedPolicy.version}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                    STATUS_BADGE_STYLES[selectedPolicy.status]
                  }`}
                >
                  {selectedPolicy.status}
                </span>
                {selectedPolicy.isPrototype && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-300">
                    UNRATIFIED-PROTOTYPE
                  </span>
                )}
              </div>
              <h3 className="text-lg font-bold text-[#0B192C]">{selectedPolicy.title}</h3>
              <p className="text-xs text-slate-500 mt-1">
                Proposed by {selectedPolicy.proposedByName}
                {selectedPolicy.ratifiedByName
                  ? ` • Ratified by ${selectedPolicy.ratifiedByName} (${new Date(
                      selectedPolicy.ratifiedAt!
                    ).toLocaleDateString("en-IN")})`
                  : ""}
              </p>
            </div>
            <button
              onClick={() => setSelectedPolicy(null)}
              className="text-xs text-slate-500 hover:text-slate-800 font-semibold"
            >
              Close Inspector
            </button>
          </div>

          {/* Structured Policy Parameters */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-slate-500 font-medium">Passing Heads</div>
              <div className="font-bold text-slate-900 mt-1">
                {selectedPolicy.config.separatePassingHeads ? "Separate Internal/External" : "Combined Aggregate"}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-slate-500 font-medium">ATKT Backlog Limit</div>
              <div className="font-bold text-slate-900 mt-1">
                Max {selectedPolicy.config.atktMaxFailedSubjects} Failed Subjects
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-slate-500 font-medium">Grace Marks Rule</div>
              <div className="font-bold text-slate-900 mt-1">
                {selectedPolicy.config.graceMarksRule} ({selectedPolicy.config.graceMarksParam ?? 0})
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-slate-500 font-medium">Min Attendance Threshold</div>
              <div className="font-bold text-slate-900 mt-1">
                Theory {selectedPolicy.config.minTheoryAttendancePct ?? 75}% / Practical{" "}
                {selectedPolicy.config.minPracticalAttendancePct ?? 85}%
              </div>
            </div>
          </div>

          {/* Editable Draft Controls (only when PROPOSED or PROVISIONAL) */}
          {canAuthor && (selectedPolicy.status === "PROPOSED" || selectedPolicy.status === "PROVISIONAL") && (
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Configure Draft Parameters
                </h4>
                <button
                  onClick={handleSaveDraftUpdates}
                  disabled={isPending}
                  className="px-3.5 py-1.5 rounded-lg bg-[#1657D9] text-white text-xs font-semibold hover:bg-[#1248B8] disabled:opacity-50"
                >
                  Save Draft Changes
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                <label className="flex items-center gap-2 bg-white p-2.5 rounded-lg border border-slate-200">
                  <input
                    type="checkbox"
                    checked={selectedPolicy.config.separatePassingHeads}
                    onChange={(e) =>
                      setSelectedPolicy({
                        ...selectedPolicy,
                        config: { ...selectedPolicy.config, separatePassingHeads: e.target.checked },
                      })
                    }
                  />
                  <span>Separate Passing Heads</span>
                </label>
                <label className="flex items-center gap-2 bg-white p-2.5 rounded-lg border border-slate-200">
                  <input
                    type="checkbox"
                    checked={selectedPolicy.config.componentWeightsEnabled}
                    onChange={(e) =>
                      setSelectedPolicy({
                        ...selectedPolicy,
                        config: { ...selectedPolicy.config, componentWeightsEnabled: e.target.checked },
                      })
                    }
                  />
                  <span>Component Weighting Enabled</span>
                </label>
                <label className="flex items-center gap-2 bg-white p-2.5 rounded-lg border border-slate-200">
                  <input
                    type="checkbox"
                    checked={selectedPolicy.config.cumulativeCgpaEnabled}
                    onChange={(e) =>
                      setSelectedPolicy({
                        ...selectedPolicy,
                        config: { ...selectedPolicy.config, cumulativeCgpaEnabled: e.target.checked },
                      })
                    }
                  />
                  <span>Cumulative CGPA Enabled</span>
                </label>
                <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                  <span className="block text-slate-500 mb-1">ATKT Max Backlogs</span>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={selectedPolicy.config.atktMaxFailedSubjects}
                    onChange={(e) =>
                      setSelectedPolicy({
                        ...selectedPolicy,
                        config: {
                          ...selectedPolicy.config,
                          atktMaxFailedSubjects: Number(e.target.value) || 0,
                        },
                      })
                    }
                    className="w-full px-2 py-1 border border-slate-200 rounded"
                  />
                </div>
                <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                  <span className="block text-slate-500 mb-1">Grace Marks Rule</span>
                  <select
                    value={selectedPolicy.config.graceMarksRule}
                    onChange={(e) =>
                      setSelectedPolicy({
                        ...selectedPolicy,
                        config: {
                          ...selectedPolicy.config,
                          graceMarksRule: e.target.value as AcademicPolicyConfig["graceMarksRule"],
                        },
                      })
                    }
                    className="w-full px-2 py-1 border border-slate-200 rounded bg-white"
                  >
                    <option value="NONE">NONE (Zero Grace Marks)</option>
                    <option value="ORDINANCE_5042">ORDINANCE_5042</option>
                    <option value="POLICY_MANUAL">POLICY_MANUAL</option>
                  </select>
                </div>
                <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                  <span className="block text-slate-500 mb-1">Publication Authority</span>
                  <select
                    value={selectedPolicy.config.publicationAuthorityRole}
                    onChange={(e) =>
                      setSelectedPolicy({
                        ...selectedPolicy,
                        config: {
                          ...selectedPolicy.config,
                          publicationAuthorityRole: e.target.value as AcademicPolicyConfig["publicationAuthorityRole"],
                        },
                      })
                    }
                    className="w-full px-2 py-1 border border-slate-200 rounded bg-white"
                  >
                    <option value="ALL_AUTHORIZED">Principal &amp; HOD</option>
                    <option value="SYSTEM_ADMIN_ONLY">Principal Only (SYSTEM_ADMIN)</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Policy Simulation Workbench */}
          {canAuthor && (
            <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/40 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#0B192C]">
                Policy Simulation Against Examination Data (Non-Publishable Preview)
              </h4>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <select
                  value={simSessionId}
                  onChange={(e) => setSimSessionId(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-200 bg-white min-w-[200px]"
                >
                  <option value="">Select Exam Session...</option>
                  {examSessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <select
                  value={simSemesterId}
                  onChange={(e) => setSimSemesterId(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-200 bg-white min-w-[200px]"
                >
                  <option value="">Select Programme Semester...</option>
                  {semesters.map((sem) => (
                    <option key={sem.id} value={sem.id}>
                      {sem.label}
                    </option>
                  ))}
                </select>
                <button
                  onClick={handleRunSimulation}
                  disabled={isPending || !simSessionId || !simSemesterId}
                  className="px-4 py-2 rounded-lg bg-[#071322] text-white font-semibold hover:bg-[#0B192C] disabled:opacity-50"
                >
                  Simulate Policy
                </button>
              </div>

              {simResult && (
                <div className="mt-3 p-3 rounded-lg bg-white border border-slate-200 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-slate-800">
                    <span>
                      Simulation: {simResult.policyCode} ({simResult.policyVersion})
                    </span>
                    <span className="text-[#1657D9]">Avg SGPA: {simResult.averageSgpa}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
                    <div className="p-2 rounded bg-slate-50">Total: {simResult.totalStudents}</div>
                    <div className="p-2 rounded bg-emerald-50 text-emerald-800">
                      Passed: {simResult.passedCount}
                    </div>
                    <div className="p-2 rounded bg-amber-50 text-amber-800">ATKT: {simResult.atktCount}</div>
                    <div className="p-2 rounded bg-red-50 text-[#D92534]">Failed: {simResult.failedCount}</div>
                    <div className="p-2 rounded bg-slate-100">Withheld: {simResult.withheldCount}</div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Review & Ratification Workflow */}
          {canAuthor &&
            (selectedPolicy.status === "DRAFT" ||
              selectedPolicy.status === "PROPOSED" ||
              selectedPolicy.status === "SUBMITTED" ||
              selectedPolicy.status === "UNDER_REVIEW" ||
              selectedPolicy.status === "DECISION_RECORDED" ||
              selectedPolicy.status === "PROVISIONAL" ||
              (selectedPolicy.status === "APPROVED" && isPrincipal)) && (
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3 text-xs">
                <h4 className="font-bold uppercase tracking-wider text-slate-700">
                  Academic Council Governance &amp; Lifecycle Transition
                </h4>
                {selectedPolicy.resolutionReference && (
                  <div className="p-2.5 rounded-lg bg-purple-50 border border-purple-200 text-purple-900 font-medium">
                    Linked Council Resolution: <span className="font-mono font-bold">{selectedPolicy.resolutionReference}</span>
                  </div>
                )}
                <textarea
                  value={transitionNotes}
                  onChange={(e) => setTransitionNotes(e.target.value)}
                  placeholder="Enter governance review / ratification minutes or rationale (min 5 characters)..."
                  rows={2}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#1657D9]"
                />
                {isPrincipal && selectedPolicy.status === "DECISION_RECORDED" && (
                  <label className="flex items-center gap-2 text-slate-700 font-medium">
                    <input
                      type="checkbox"
                      checked={ratifyConfirm}
                      onChange={(e) => setRatifyConfirm(e.target.checked)}
                    />
                    <span>
                      Confirm formal Academic Council ratification under Resolution{" "}
                      <strong>{selectedPolicy.resolutionReference || "RECORDED"}</strong> (clears UNRATIFIED-PROTOTYPE
                      flag and authorizes official result compilation).
                    </span>
                  </label>
                )}
                <div className="flex flex-wrap gap-2">
                  {(selectedPolicy.status === "DRAFT" || selectedPolicy.status === "PROPOSED") && (
                    <>
                      <button
                        onClick={() => handleTransition("SUBMITTED")}
                        disabled={isPending}
                        className="px-3.5 py-2 rounded-lg bg-[#1657D9] text-white font-semibold hover:bg-[#1248B8] disabled:opacity-50"
                      >
                        Submit to Academic Council
                      </button>
                      <button
                        onClick={() => handleTransition("PROVISIONAL")}
                        disabled={isPending}
                        className="px-3.5 py-2 rounded-lg bg-amber-600 text-white font-semibold hover:bg-amber-700 disabled:opacity-50"
                      >
                        Mark PROVISIONAL (Prototype)
                      </button>
                    </>
                  )}
                  {isPrincipal && selectedPolicy.status === "DECISION_RECORDED" && (
                    <button
                      onClick={() => handleTransition("APPROVED")}
                      disabled={isPending || !ratifyConfirm}
                      className="px-3.5 py-2 rounded-lg bg-emerald-700 text-white font-semibold hover:bg-emerald-800 disabled:opacity-50"
                    >
                      Ratify Official Policy (APPROVED)
                    </button>
                  )}
                  {isPrincipal &&
                    (selectedPolicy.status === "PROPOSED" ||
                      selectedPolicy.status === "SUBMITTED" ||
                      selectedPolicy.status === "UNDER_REVIEW" ||
                      selectedPolicy.status === "DECISION_RECORDED" ||
                      selectedPolicy.status === "PROVISIONAL") && (
                      <button
                        onClick={() => handleTransition("REJECTED")}
                        disabled={isPending}
                        className="px-3.5 py-2 rounded-lg bg-[#D92534] text-white font-semibold hover:bg-red-700 disabled:opacity-50"
                      >
                        Reject Policy
                      </button>
                    )}
                  {isPrincipal && selectedPolicy.status === "APPROVED" && (
                    <button
                      onClick={() => handleTransition("SUPERSEDED")}
                      disabled={isPending}
                      className="px-3.5 py-2 rounded-lg bg-slate-700 text-white font-semibold hover:bg-slate-800 disabled:opacity-50"
                    >
                      Supersede Policy
                    </button>
                  )}
                </div>
              </div>
            )}

          {/* Decision & Amendment Audit Trail */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-3">
              Decision &amp; Amendment Audit History ({selectedPolicy.audits.length})
            </h4>
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {selectedPolicy.audits.map((a) => (
                <div key={a.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 text-xs">
                  <div className="flex items-center justify-between font-semibold text-slate-800">
                    <span>
                      {a.action} ({a.fromStatus ? `${a.fromStatus} → ` : ""}
                      {a.toStatus})
                    </span>
                    <span className="font-mono text-slate-500">
                      {new Date(a.createdAt).toLocaleString("en-IN")}
                    </span>
                  </div>
                  <p className="text-slate-600 mt-1">{a.notes}</p>
                  <p className="text-slate-400 mt-0.5">
                    Actor: {a.actorName} ({a.actorRole})
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Create / New Version Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-[#0B192C]">Draft Academic Council Policy</h3>
              <button
                onClick={() => setIsCreateOpen(false)}
                className="text-xs text-slate-500 hover:text-slate-800 font-semibold"
              >
                Cancel
              </button>
            </div>
            <form onSubmit={handleCreatePolicy} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Policy Code</label>
                  <input
                    required
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as PolicyCategory)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  >
                    {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Policy Title</label>
                <input
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g. B.Sc. Hospitality CBCS Examination & ATKT Regulation"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Academic Year</label>
                  <select
                    value={formAcademicYearId}
                    onChange={(e) => setFormAcademicYearId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="">Institution-Wide</option>
                    {academicYears.map((ay) => (
                      <option key={ay.id} value={ay.id}>
                        {ay.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Effective From</label>
                  <input
                    type="date"
                    value={formEffectiveFrom}
                    onChange={(e) => setFormEffectiveFrom(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Effective To</label>
                  <input
                    type="date"
                    value={formEffectiveTo}
                    onChange={(e) => setFormEffectiveTo(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Description &amp; Scope</label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <label className="flex items-center gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 font-medium">
                <input
                  type="checkbox"
                  checked={formIsPrototype}
                  onChange={(e) => setFormIsPrototype(e.target.checked)}
                />
                <span>
                  Mark as UNRATIFIED-PROTOTYPE profile (for demonstration/simulation; requires Principal ratification
                  before official result publication).
                </span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="px-4 py-2 rounded-lg bg-[#1657D9] text-white font-semibold hover:bg-[#1248B8] disabled:opacity-50"
                >
                  Create Policy Draft
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
