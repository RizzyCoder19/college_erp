"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { Icon } from "@/components/common/Icon";
import {
  getAcademicYearsAction,
  createAcademicYearAction,
  updateAcademicYearAction,
  setAcademicYearCurrentAction,
  deleteAcademicYearAction,
  getDepartmentsAction,
  createDepartmentAction,
  updateDepartmentAction,
  deleteDepartmentAction,
  getProgrammesAction,
  createProgrammeAction,
  updateProgrammeAction,
  deleteProgrammeAction,
  getSemestersAction,
  createSemesterAction,
  updateSemesterAction,
  deleteSemesterAction,
  getSubjectsAction,
  createSubjectAction,
  updateSubjectAction,
  deleteSubjectAction,
  getDivisionsAction,
  createDivisionAction,
  updateDivisionAction,
  deleteDivisionAction,
  transitionAcademicEntityStatusAction,
} from "@/lib/actions/academics";
import type { AcademicEntityStatus, AcademicEntityType } from "@/lib/dal/academicLifecycleRepository";
import { getStaffAction } from "@/lib/actions/faculty";
import type {
  AcademicYearWithTerms,
  DepartmentWithCounts,
  AcademicProgrammeDTO,
  SemesterWithProgramme,
  SubjectWithRelations,
} from "@/lib/dal/academicRepository";

export type MasterDataTab =
  | "academic-years"
  | "departments"
  | "programmes"
  | "semesters"
  | "subjects"
  | "divisions";

interface DivisionListItem {
  id: string;
  name: string;
  maxCapacity: number;
  semesterId: string;
  status: string;
  archivedAt?: Date | string | null;
  createdAt: Date | string;
  semester: {
    id: string;
    semesterNumber: number;
    termType: string;
    programme: {
      id: string;
      code: string;
      name: string;
      department: { id: string; code: string; name: string };
    };
  };
  _count: {
    enrolments: number;
    teachingAssignments: number;
    TimetableEntry: number;
    AttendanceSession: number;
  };
}

interface AcademicMasterDataPanelsProps {
  activeTab: MasterDataTab;
  canManage: boolean;
  canDelete: boolean;
  onDataChanged?: () => void;
  onInspectProgramme?: (programmeId: string) => void;
}

export const AcademicMasterDataPanels: React.FC<AcademicMasterDataPanelsProps> = ({
  activeTab,
  canManage,
  canDelete,
  onDataChanged,
  onInspectProgramme,
}) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filterProgrammeId, setFilterProgrammeId] = useState("all");
  const [filterDepartmentId, setFilterDepartmentId] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"ALL" | AcademicEntityStatus>("ALL");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Data
  const [academicYears, setAcademicYears] = useState<AcademicYearWithTerms[]>([]);
  const [departments, setDepartments] = useState<DepartmentWithCounts[]>([]);
  const [programmes, setProgrammes] = useState<AcademicProgrammeDTO[]>([]);
  const [semesters, setSemesters] = useState<SemesterWithProgramme[]>([]);
  const [subjects, setSubjects] = useState<SubjectWithRelations[]>([]);
  const [divisions, setDivisions] = useState<DivisionListItem[]>([]);
  const [staffList, setStaffList] = useState<Array<{ id: string; fullName: string; designation: string }>>([]);

  // Modal state
  const [modalMode, setModalMode] = useState<"create" | "edit" | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [detailItem, setDetailItem] = useState<{ title: string; rows: Array<[string, string]> } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Form fields
  const [ayCode, setAyCode] = useState("");
  const [ayName, setAyName] = useState("");
  const [ayStart, setAyStart] = useState("");
  const [ayEnd, setAyEnd] = useState("");
  const [ayCurrent, setAyCurrent] = useState(false);

  const [deptCode, setDeptCode] = useState("");
  const [deptName, setDeptName] = useState("");
  const [deptHodId, setDeptHodId] = useState("");

  const [progCode, setProgCode] = useState("");
  const [progName, setProgName] = useState("");
  const [progDegree, setProgDegree] = useState("UNDERGRADUATE");
  const [progYears, setProgYears] = useState(3);
  const [progDeptId, setProgDeptId] = useState("");

  const [semProgId, setSemProgId] = useState("");
  const [semNum, setSemNum] = useState(1);
  const [semTerm, setSemTerm] = useState("ODD");

  const [subjCode, setSubjCode] = useState("");
  const [subjTitle, setSubjTitle] = useState("");
  const [subjCredits, setSubjCredits] = useState(4);
  const [subjType, setSubjType] = useState("THEORY");
  const [subjSemId, setSubjSemId] = useState("");

  const [divSemId, setDivSemId] = useState("");
  const [divName, setDivName] = useState("");
  const [divCap, setDivCap] = useState(60);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ayRes, deptRes, progRes, semRes, subjRes, divRes, staffRes] = await Promise.all([
        getAcademicYearsAction(),
        getDepartmentsAction(),
        getProgrammesAction(),
        getSemestersAction(),
        getSubjectsAction(),
        getDivisionsAction(),
        getStaffAction(),
      ]);

      if (ayRes.success && ayRes.data) setAcademicYears(ayRes.data);
      if (deptRes.success && deptRes.data) setDepartments(deptRes.data);
      if (progRes.success && progRes.data) setProgrammes(progRes.data);
      if (semRes.success && semRes.data) setSemesters(semRes.data);
      if (subjRes.success && subjRes.data) setSubjects(subjRes.data);
      if (divRes.success && divRes.data) setDivisions(divRes.data as unknown as DivisionListItem[]);
      if (staffRes.success && staffRes.data) setStaffList(staffRes.data.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load academic master data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openCreateModal = () => {
    setModalMode("create");
    setEditingId(null);
    setFormError(null);
    setAyCode("");
    setAyName("");
    setAyStart("");
    setAyEnd("");
    setAyCurrent(false);
    setDeptCode("");
    setDeptName("");
    setDeptHodId("");
    setProgCode("");
    setProgName("");
    setProgDegree("UNDERGRADUATE");
    setProgYears(3);
    setProgDeptId(departments.find((d) => d.status === "ACTIVE")?.id || "");
    setSemProgId(programmes.find((p) => p.status === "ACTIVE")?.id || "");
    setSemNum(1);
    setSemTerm("ODD");
    setSubjCode("");
    setSubjTitle("");
    setSubjCredits(4);
    setSubjType("THEORY");
    setSubjSemId(semesters.find((s) => s.status === "ACTIVE")?.id || "");
    setDivSemId(semesters.find((s) => s.status === "ACTIVE")?.id || "");
    setDivName("Div A");
    setDivCap(60);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setFormError(null);
    try {
      let res: { success: boolean; error?: string } = { success: false, error: "Unsupported operation" };

      if (activeTab === "academic-years") {
        res =
          modalMode === "create"
            ? await createAcademicYearAction({
                code: ayCode,
                name: ayName,
                startDate: ayStart,
                endDate: ayEnd,
                isCurrent: ayCurrent,
              })
            : await updateAcademicYearAction(editingId!, {
                code: ayCode,
                name: ayName,
                startDate: ayStart,
                endDate: ayEnd,
              });
      } else if (activeTab === "departments") {
        res =
          modalMode === "create"
            ? await createDepartmentAction({ code: deptCode, name: deptName, hodStaffId: deptHodId || null })
            : await updateDepartmentAction(editingId!, {
                code: deptCode,
                name: deptName,
                hodStaffId: deptHodId || null,
              });
      } else if (activeTab === "programmes") {
        res =
          modalMode === "create"
            ? await createProgrammeAction({
                code: progCode,
                name: progName,
                degreeLevel: progDegree,
                durationYears: progYears,
                departmentId: progDeptId,
              })
            : await updateProgrammeAction(editingId!, {
                code: progCode,
                name: progName,
                degreeLevel: progDegree,
                durationYears: progYears,
                departmentId: progDeptId,
              });
      } else if (activeTab === "semesters") {
        res =
          modalMode === "create"
            ? await createSemesterAction({ programmeId: semProgId, semesterNumber: semNum, termType: semTerm })
            : await updateSemesterAction(editingId!, { semesterNumber: semNum, termType: semTerm });
      } else if (activeTab === "subjects") {
        res =
          modalMode === "create"
            ? await createSubjectAction({
                code: subjCode,
                title: subjTitle,
                credits: subjCredits,
                subjectType: subjType,
                semesterId: subjSemId,
              })
            : await updateSubjectAction(editingId!, {
                code: subjCode,
                title: subjTitle,
                credits: subjCredits,
                subjectType: subjType,
                semesterId: subjSemId,
              });
      } else if (activeTab === "divisions") {
        res =
          modalMode === "create"
            ? await createDivisionAction(divSemId, divName, divCap)
            : await updateDivisionAction(editingId!, { name: divName, maxCapacity: divCap });
      }

      if (!res.success) {
        setFormError(res.error || "Operation failed.");
      } else {
        setModalMode(null);
        showToast(modalMode === "create" ? "Record created successfully." : "Record updated successfully.");
        await loadAll();
        onDataChanged?.();
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Unexpected error.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (label: string, fn: () => Promise<{ success: boolean; error?: string }>) => {
    if (!confirm(`Confirm permanent deletion of ${label}? Referenced records cannot be deleted.`)) return;
    setError(null);
    const res = await fn();
    if (!res.success) {
      setError(res.error || "Deletion blocked.");
    } else {
      showToast(`${label} deleted.`);
      await loadAll();
      onDataChanged?.();
    }
  };

  const handleLifecycle = async (
    entityType: AcademicEntityType,
    id: string,
    label: string,
    targetStatus: AcademicEntityStatus
  ) => {
    if (
      (targetStatus === "ARCHIVED" || targetStatus === "ACTIVE") &&
      !confirm(`Confirm ${targetStatus === "ARCHIVED" ? "archiving" : "activating/reactivating"} ${label}?`)
    ) {
      return;
    }
    setError(null);
    const res = await transitionAcademicEntityStatusAction(entityType, id, targetStatus);
    if (!res.success) {
      setError(res.error || "Lifecycle transition failed.");
    } else {
      showToast(`${label} marked as ${targetStatus}.`);
      await loadAll();
      onDataChanged?.();
    }
  };

  const renderStatusBadge = (status: string) => {
    const cls =
      status === "ACTIVE"
        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
        : status === "INACTIVE"
          ? "bg-amber-50 text-amber-800 border-amber-200"
          : "bg-slate-100 text-slate-600 border-slate-300";
    return <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${cls}`}>{status}</span>;
  };

  const renderLifecycleButtons = (entityType: AcademicEntityType, id: string, label: string, status: string) => (
    <>
      {status === "ACTIVE" && (
        <button
          type="button"
          onClick={() => handleLifecycle(entityType, id, label, "INACTIVE")}
          className="text-amber-700 hover:underline font-semibold cursor-pointer"
        >
          Deactivate
        </button>
      )}
      {status === "INACTIVE" && (
        <button
          type="button"
          onClick={() => handleLifecycle(entityType, id, label, "ACTIVE")}
          className="text-emerald-700 hover:underline font-semibold cursor-pointer"
        >
          Activate
        </button>
      )}
      {status !== "ARCHIVED" ? (
        <button
          type="button"
          onClick={() => handleLifecycle(entityType, id, label, "ARCHIVED")}
          className="text-slate-600 hover:underline font-semibold cursor-pointer"
        >
          Archive
        </button>
      ) : (
        <button
          type="button"
          onClick={() => handleLifecycle(entityType, id, label, "ACTIVE")}
          className="text-emerald-700 hover:underline font-semibold cursor-pointer"
        >
          Reactivate
        </button>
      )}
    </>
  );

  const q = search.trim().toLowerCase();

  const filteredAYs = useMemo(
    () =>
      academicYears.filter(
        (y) =>
          (statusFilter === "ALL" || y.status === statusFilter) &&
          (!q || y.code.toLowerCase().includes(q) || y.name.toLowerCase().includes(q))
      ),
    [academicYears, statusFilter, q]
  );

  const filteredDepts = useMemo(
    () =>
      departments.filter(
        (d) =>
          (statusFilter === "ALL" || d.status === statusFilter) &&
          (!q || d.code.toLowerCase().includes(q) || d.name.toLowerCase().includes(q))
      ),
    [departments, statusFilter, q]
  );

  const filteredProgs = useMemo(
    () =>
      programmes.filter((p) => {
        if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
        if (filterDepartmentId !== "all" && p.departmentId !== filterDepartmentId) return false;
        return !q || p.code.toLowerCase().includes(q) || p.name.toLowerCase().includes(q);
      }),
    [programmes, statusFilter, filterDepartmentId, q]
  );

  const filteredSems = useMemo(
    () =>
      semesters.filter((s) => {
        if (statusFilter !== "ALL" && s.status !== statusFilter) return false;
        if (filterProgrammeId !== "all" && s.programmeId !== filterProgrammeId) return false;
        return (
          !q ||
          s.programme.name.toLowerCase().includes(q) ||
          s.programme.code.toLowerCase().includes(q) ||
          `sem ${s.semesterNumber}`.includes(q)
        );
      }),
    [semesters, statusFilter, filterProgrammeId, q]
  );

  const filteredSubjs = useMemo(
    () =>
      subjects.filter((s) => {
        if (statusFilter !== "ALL" && s.status !== statusFilter) return false;
        if (filterProgrammeId !== "all" && s.semester.programmeId !== filterProgrammeId) return false;
        return (
          !q ||
          s.code.toLowerCase().includes(q) ||
          s.title.toLowerCase().includes(q) ||
          s.semester.programme.code.toLowerCase().includes(q)
        );
      }),
    [subjects, statusFilter, filterProgrammeId, q]
  );

  const filteredDivs = useMemo(
    () =>
      divisions.filter((d) => {
        if (statusFilter !== "ALL" && d.status !== statusFilter) return false;
        if (filterProgrammeId !== "all" && d.semester.programme.id !== filterProgrammeId) return false;
        return (
          !q ||
          d.name.toLowerCase().includes(q) ||
          d.semester.programme.code.toLowerCase().includes(q) ||
          d.semester.programme.name.toLowerCase().includes(q)
        );
      }),
    [divisions, filterProgrammeId, q]
  );

  const tabTitleMap: Record<MasterDataTab, string> = {
    "academic-years": "Academic Years",
    departments: "Departments",
    programmes: "Programmes",
    semesters: "Semesters",
    subjects: "Subjects",
    divisions: "Divisions",
  };

  return (
    <div className="space-y-4">
      {toast && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center justify-between">
          <span>{toast}</span>
          <button type="button" onClick={() => setToast(null)} className="text-emerald-700 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs flex items-center justify-between">
          <span>
            <strong>Operation Blocked:</strong> {error}
          </span>
          <button type="button" onClick={() => setError(null)} className="text-red-700 font-semibold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${tabTitleMap[activeTab].toLowerCase()}...`}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs w-64 focus:outline-none focus:border-[#1657D9]"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "ALL" | AcademicEntityStatus)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="INACTIVE">INACTIVE</option>
            <option value="ARCHIVED">ARCHIVED</option>
          </select>
          {activeTab === "programmes" && (
            <select
              value={filterDepartmentId}
              onChange={(e) => setFilterDepartmentId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="all">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          )}
          {(activeTab === "semesters" || activeTab === "subjects" || activeTab === "divisions") && (
            <select
              value={filterProgrammeId}
              onChange={(e) => setFilterProgrammeId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="all">All Programmes</option>
              {programmes.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadAll}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Refresh
          </button>
          {canManage && (
            <button
              type="button"
              onClick={openCreateModal}
              className="px-3.5 py-2 rounded-xl bg-[#1657D9] hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
            >
              <Icon name="plus" className="w-3.5 h-3.5" />
              <span>New {tabTitleMap[activeTab].replace(/s$/, "")}</span>
            </button>
          )}
        </div>
      </div>

      {/* Table Content */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-x-auto">
        {loading ? (
          <div className="p-10 text-center text-xs text-slate-500">Loading {tabTitleMap[activeTab]}...</div>
        ) : activeTab === "academic-years" ? (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase">
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-4">Name</th>
                <th className="py-3 px-4">Start Date</th>
                <th className="py-3 px-4">End Date</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAYs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No academic years match your search.
                  </td>
                </tr>
              ) : (
                filteredAYs.map((y) => (
                  <tr key={y.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono font-bold text-[#0B1528]">{y.code}</td>
                    <td className="py-3 px-4 font-medium text-slate-900">{y.name}</td>
                    <td className="py-3 px-4 text-slate-600">{new Date(y.startDate).toISOString().slice(0, 10)}</td>
                    <td className="py-3 px-4 text-slate-600">{new Date(y.endDate).toISOString().slice(0, 10)}</td>
                    <td className="py-3 px-4 space-x-1">
                      {renderStatusBadge(y.status)}
                      {y.isCurrent && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border bg-blue-50 text-[#1657D9] border-blue-200">
                          Current
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() =>
                          setDetailItem({
                            title: `Academic Year ${y.code}`,
                            rows: [
                              ["Code", y.code],
                              ["Name", y.name],
                              ["Start Date", new Date(y.startDate).toISOString().slice(0, 10)],
                              ["End Date", new Date(y.endDate).toISOString().slice(0, 10)],
                              ["Current Active", y.isCurrent ? "Yes" : "No"],
                              ["Academic Terms", String(y.terms.length)],
                            ],
                          })
                        }
                        className="text-slate-600 hover:text-slate-900 font-semibold cursor-pointer"
                      >
                        Details
                      </button>
                      {canManage && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setModalMode("edit");
                              setEditingId(y.id);
                              setFormError(null);
                              setAyCode(y.code);
                              setAyName(y.name);
                              setAyStart(new Date(y.startDate).toISOString().slice(0, 10));
                              setAyEnd(new Date(y.endDate).toISOString().slice(0, 10));
                            }}
                            className="text-[#1657D9] hover:underline font-semibold cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await setAcademicYearCurrentAction(y.id, !y.isCurrent);
                              if (!res.success) setError(res.error || "Failed to update active year.");
                              else {
                                showToast(y.isCurrent ? `${y.code} deactivated.` : `${y.code} set as current active year.`);
                                await loadAll();
                                onDataChanged?.();
                              }
                            }}
                            className="text-amber-700 hover:underline font-semibold cursor-pointer"
                          >
                            {y.isCurrent ? "Unset Current" : "Set Current"}
                          </button>
                          {renderLifecycleButtons("AcademicYear", y.id, `Academic Year ${y.code}`, y.status)}
                        </>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDelete(`Academic Year ${y.code}`, () => deleteAcademicYearAction(y.id))}
                          className="text-[#D92534] hover:underline font-semibold cursor-pointer"
                        >
                          Delete
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        ) : activeTab === "departments" ? (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase">
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-4">Department Name</th>
                <th className="py-3 px-4">Programmes</th>
                <th className="py-3 px-4">Staff</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredDepts.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono font-bold text-[#0B1528]">{d.code}</td>
                  <td className="py-3 px-4 font-medium text-slate-900">{d.name}</td>
                  <td className="py-3 px-4 text-slate-600">{d._count.programmes}</td>
                  <td className="py-3 px-4 text-slate-600">{d._count.staff}</td>
                  <td className="py-3 px-4">{renderStatusBadge(d.status)}</td>
                  <td className="py-3 px-4 text-right space-x-2">
                    <button
                      type="button"
                      onClick={() =>
                        setDetailItem({
                          title: `Department ${d.code}`,
                          rows: [
                            ["Code", d.code],
                            ["Name", d.name],
                            ["Programmes", String(d._count.programmes)],
                            ["Staff", String(d._count.staff)],
                          ],
                        })
                      }
                      className="text-slate-600 hover:text-slate-900 font-semibold cursor-pointer"
                    >
                      Details
                    </button>
                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setModalMode("edit");
                            setEditingId(d.id);
                            setFormError(null);
                            setDeptCode(d.code);
                            setDeptName(d.name);
                            setDeptHodId(d.hodStaffId || "");
                          }}
                          className="text-[#1657D9] hover:underline font-semibold cursor-pointer"
                        >
                          Edit
                        </button>
                        {renderLifecycleButtons("Department", d.id, `Department ${d.code}`, d.status)}
                      </>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDelete(`Department ${d.code}`, () => deleteDepartmentAction(d.id))}
                        className="text-[#D92534] hover:underline font-semibold cursor-pointer"
                      >
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : activeTab === "programmes" ? (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase">
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-4">Programme Name</th>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4">Degree / Duration</th>
                <th className="py-3 px-4">Semesters / Enrolments</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredProgs.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono font-bold text-[#1657D9]">{p.code}</td>
                  <td className="py-3 px-4 font-medium text-slate-900">{p.name}</td>
                  <td className="py-3 px-4 text-slate-600">{p.departmentName}</td>
                  <td className="py-3 px-4 text-slate-600">
                    {p.degreeLevel} ({p.durationYears} yrs)
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    {p.semesterCount} sem • {p.enrolmentCount} enrolled
                  </td>
                  <td className="py-3 px-4">{renderStatusBadge(p.status)}</td>
                  <td className="py-3 px-4 text-right space-x-2">
                    {onInspectProgramme && (
                      <button
                        type="button"
                        onClick={() => onInspectProgramme(p.id)}
                        className="text-slate-700 hover:underline font-semibold cursor-pointer"
                      >
                        Inspect
                      </button>
                    )}
                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setModalMode("edit");
                            setEditingId(p.id);
                            setFormError(null);
                            setProgCode(p.code);
                            setProgName(p.name);
                            setProgDegree(p.degreeLevel);
                            setProgYears(p.durationYears);
                            setProgDeptId(p.departmentId);
                          }}
                          className="text-[#1657D9] hover:underline font-semibold cursor-pointer"
                        >
                          Edit
                        </button>
                        {renderLifecycleButtons("Programme", p.id, `Programme ${p.code}`, p.status)}
                      </>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDelete(`Programme ${p.code}`, () => deleteProgrammeAction(p.id))}
                        className="text-[#D92534] hover:underline font-semibold cursor-pointer"
                      >
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : activeTab === "semesters" ? (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase">
                <th className="py-3 px-4">Programme</th>
                <th className="py-3 px-4">Semester #</th>
                <th className="py-3 px-4">Term Type</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSems.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-medium text-slate-900">
                    <span className="font-mono font-bold text-[#1657D9] mr-2">{s.programme.code}</span>
                    {s.programme.name}
                  </td>
                  <td className="py-3 px-4 font-semibold text-slate-800">Semester {s.semesterNumber}</td>
                  <td className="py-3 px-4 text-slate-600">{s.termType}</td>
                  <td className="py-3 px-4">{renderStatusBadge(s.status)}</td>
                  <td className="py-3 px-4 text-right space-x-2">
                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setModalMode("edit");
                            setEditingId(s.id);
                            setFormError(null);
                            setSemProgId(s.programmeId);
                            setSemNum(s.semesterNumber);
                            setSemTerm(s.termType);
                          }}
                          className="text-[#1657D9] hover:underline font-semibold cursor-pointer"
                        >
                          Edit
                        </button>
                        {renderLifecycleButtons("Semester", s.id, `${s.programme.code} Sem ${s.semesterNumber}`, s.status)}
                      </>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() =>
                          handleDelete(
                            `${s.programme.code} Semester ${s.semesterNumber}`,
                            () => deleteSemesterAction(s.id)
                          )
                        }
                        className="text-[#D92534] hover:underline font-semibold cursor-pointer"
                      >
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : activeTab === "subjects" ? (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase">
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-4">Title</th>
                <th className="py-3 px-4">Programme &amp; Sem</th>
                <th className="py-3 px-4">Credits / Type</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSubjs.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono font-bold text-[#0B1528]">{s.code}</td>
                  <td className="py-3 px-4 font-medium text-slate-900">{s.title}</td>
                  <td className="py-3 px-4 text-slate-600">
                    {s.semester.programme.code} • Sem {s.semester.semesterNumber}
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    {s.credits} cr • {s.subjectType}
                  </td>
                  <td className="py-3 px-4">{renderStatusBadge(s.status)}</td>
                  <td className="py-3 px-4 text-right space-x-2">
                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setModalMode("edit");
                            setEditingId(s.id);
                            setFormError(null);
                            setSubjCode(s.code);
                            setSubjTitle(s.title);
                            setSubjCredits(s.credits);
                            setSubjType(s.subjectType);
                            setSubjSemId(s.semesterId);
                          }}
                          className="text-[#1657D9] hover:underline font-semibold cursor-pointer"
                        >
                          Edit
                        </button>
                        {renderLifecycleButtons("Subject", s.id, `Subject ${s.code}`, s.status)}
                      </>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDelete(`Subject ${s.code}`, () => deleteSubjectAction(s.id))}
                        className="text-[#D92534] hover:underline font-semibold cursor-pointer"
                      >
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase">
                <th className="py-3 px-4">Division</th>
                <th className="py-3 px-4">Programme &amp; Semester</th>
                <th className="py-3 px-4">Capacity</th>
                <th className="py-3 px-4">Enrolments / Timetable</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredDivs.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-bold text-[#0B1528]">{d.name}</td>
                  <td className="py-3 px-4 text-slate-700">
                    {d.semester.programme.code} • Sem {d.semester.semesterNumber}
                  </td>
                  <td className="py-3 px-4 text-slate-600">{d.maxCapacity} seats</td>
                  <td className="py-3 px-4 text-slate-600">
                    {d._count.enrolments} students • {d._count.TimetableEntry} slots
                  </td>
                  <td className="py-3 px-4">{renderStatusBadge(d.status)}</td>
                  <td className="py-3 px-4 text-right space-x-2">
                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setModalMode("edit");
                            setEditingId(d.id);
                            setFormError(null);
                            setDivSemId(d.semesterId);
                            setDivName(d.name);
                            setDivCap(d.maxCapacity);
                          }}
                          className="text-[#1657D9] hover:underline font-semibold cursor-pointer"
                        >
                          Edit
                        </button>
                        {renderLifecycleButtons("Division", d.id, `Division ${d.name}`, d.status)}
                      </>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() =>
                          handleDelete(`Division ${d.name}`, () => deleteDivisionAction(d.id))
                        }
                        className="text-[#D92534] hover:underline font-semibold cursor-pointer"
                      >
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Create / Edit Modal */}
      {modalMode && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {modalMode === "create" ? "Create" : "Edit"} {tabTitleMap[activeTab].replace(/s$/, "")}
              </h3>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Close
              </button>
            </div>

            {formError && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs">{formError}</div>
            )}

            <form onSubmit={handleSave} className="space-y-3 text-xs">
              {activeTab === "academic-years" && (
                <>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Code *</label>
                    <input
                      required
                      value={ayCode}
                      onChange={(e) => setAyCode(e.target.value)}
                      placeholder="e.g. 2027-28"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Name *</label>
                    <input
                      required
                      value={ayName}
                      onChange={(e) => setAyName(e.target.value)}
                      placeholder="e.g. Academic Year 2027-2028"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Start Date *</label>
                      <input
                        required
                        type="date"
                        value={ayStart}
                        onChange={(e) => setAyStart(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">End Date *</label>
                      <input
                        required
                        type="date"
                        value={ayEnd}
                        onChange={(e) => setAyEnd(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200"
                      />
                    </div>
                  </div>
                  {modalMode === "create" && (
                    <label className="flex items-center gap-2 pt-1">
                      <input
                        type="checkbox"
                        checked={ayCurrent}
                        onChange={(e) => setAyCurrent(e.target.checked)}
                      />
                      <span>Set as Current Active Academic Year</span>
                    </label>
                  )}
                </>
              )}

              {activeTab === "departments" && (
                <>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Department Code *</label>
                    <input
                      required
                      value={deptCode}
                      onChange={(e) => setDeptCode(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Department Name *</label>
                    <input
                      required
                      value={deptName}
                      onChange={(e) => setDeptName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">HOD Staff (Optional)</label>
                    <select
                      value={deptHodId}
                      onChange={(e) => setDeptHodId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                    >
                      <option value="">None Assigned</option>
                      {staffList.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.fullName} ({s.designation})
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              {activeTab === "programmes" && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Code *</label>
                      <input
                        required
                        value={progCode}
                        onChange={(e) => setProgCode(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Duration (Years) *</label>
                      <input
                        required
                        type="number"
                        min={1}
                        max={10}
                        value={progYears}
                        onChange={(e) => setProgYears(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Programme Name *</label>
                    <input
                      required
                      value={progName}
                      onChange={(e) => setProgName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Degree Level *</label>
                      <select
                        value={progDegree}
                        onChange={(e) => setProgDegree(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                      >
                        <option value="UNDERGRADUATE">UNDERGRADUATE</option>
                        <option value="POSTGRADUATE">POSTGRADUATE</option>
                        <option value="DIPLOMA">DIPLOMA</option>
                        <option value="CERTIFICATE">CERTIFICATE</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Department *</label>
                      <select
                        required
                        value={progDeptId}
                        onChange={(e) => setProgDeptId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                      >
                        {departments.filter((d) => d.status === "ACTIVE").map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </>
              )}

              {activeTab === "semesters" && (
                <>
                  {modalMode === "create" && (
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Programme *</label>
                      <select
                        required
                        value={semProgId}
                        onChange={(e) => setSemProgId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                      >
                        {programmes.filter((p) => p.status === "ACTIVE").map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.code} — {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Semester Number *</label>
                      <input
                        required
                        type="number"
                        min={1}
                        max={16}
                        value={semNum}
                        onChange={(e) => setSemNum(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Term Type *</label>
                      <select
                        value={semTerm}
                        onChange={(e) => setSemTerm(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                      >
                        <option value="ODD">ODD</option>
                        <option value="EVEN">EVEN</option>
                      </select>
                    </div>
                  </div>
                </>
              )}

              {activeTab === "subjects" && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Subject Code *</label>
                      <input
                        required
                        value={subjCode}
                        onChange={(e) => setSubjCode(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Credits *</label>
                      <input
                        required
                        type="number"
                        step="0.5"
                        min={0.5}
                        max={30}
                        value={subjCredits}
                        onChange={(e) => setSubjCredits(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Subject Title *</label>
                    <input
                      required
                      value={subjTitle}
                      onChange={(e) => setSubjTitle(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Type *</label>
                      <select
                        value={subjType}
                        onChange={(e) => setSubjType(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                      >
                        <option value="THEORY">THEORY</option>
                        <option value="PRACTICAL_KITCHEN">PRACTICAL_KITCHEN</option>
                        <option value="LAB">LAB</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Semester *</label>
                      <select
                        required
                        value={subjSemId}
                        onChange={(e) => setSubjSemId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                      >
                        {semesters.filter((s) => s.status === "ACTIVE").map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.programme.code} • Sem {s.semesterNumber}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </>
              )}

              {activeTab === "divisions" && (
                <>
                  {modalMode === "create" && (
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Semester *</label>
                      <select
                        required
                        value={divSemId}
                        onChange={(e) => setDivSemId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                      >
                        {semesters.filter((s) => s.status === "ACTIVE").map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.programme.code} • Sem {s.semesterNumber}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Division Name *</label>
                      <input
                        required
                        value={divName}
                        onChange={(e) => setDivName(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Max Capacity *</label>
                      <input
                        required
                        type="number"
                        min={1}
                        max={200}
                        value={divCap}
                        onChange={(e) => setDivCap(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200"
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl bg-[#1657D9] text-white font-semibold hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? "Saving..." : modalMode === "create" ? "Create" : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {detailItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">{detailItem.title}</h3>
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Close
              </button>
            </div>
            <dl className="divide-y divide-slate-100 text-xs">
              {detailItem.rows.map(([k, v]) => (
                <div key={k} className="py-2 flex justify-between gap-4">
                  <dt className="text-slate-500 font-medium">{k}</dt>
                  <dd className="text-slate-900 font-semibold text-right">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}
    </div>
  );
};
