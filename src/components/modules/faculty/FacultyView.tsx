"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
import { getStaffAction, createStaffAction, updateStaffAction, deleteStaffAction } from "@/lib/actions/faculty";
import { hasPermission } from "@/lib/auth/roles";
import { useWorkspaceIdentity } from "@/components/layout/WorkspaceIdentityContext";
import { getDepartmentsAction } from "@/lib/actions/academics";
import { DepartmentWithCounts } from "@/lib/dal/academicRepository";
import { mapStaffDbToRecord } from "@/lib/utils/facultyMapper";
import { PrototypeReconciliationModal } from "@/components/common/PrototypeReconciliationModal";
import {
  evaluateFacultyReconciliation,
  executeSafePruning,
  PrototypeComparisonItem,
  AuthoritativeFetchResult,
  fetchAllAuthoritativePages,
} from "@/lib/utils/reconciliationEngine";
import Link from "next/link";
import { Icon } from "@/components/common/Icon";
import { ModuleSearchInput } from "@/components/common/ui";
import { IdentityPhoto } from "@/components/common/IdentityPhoto";
import { buildCsvDocument } from "@/lib/utils/csv";
import { AnimatedReveal } from "@/components/common/AnimatedReveal";
import { FacultyRecord, StaffStatus } from "@/types/faculty";
import { FacultyDetailModal } from "./FacultyDetailModal";
import { FacultyFormModal } from "./FacultyFormModal";
import { DeleteFacultyModal } from "./DeleteFacultyModal";
import { DeletionRequestModal } from "@/components/common/DeletionRequestModal";
import { StaffProvisionModal } from "./StaffProvisionModal";

const STORAGE_KEY = "rpihm_faculty_records_v1";


// Fail-Closed helper to fetch 100% of authoritative faculty records across all pages
async function fetchAllAuthoritativeFaculty(): Promise<AuthoritativeFetchResult<FacultyRecord>> {
  return fetchAllAuthoritativePages({
    fetchPage: (pagination) => getStaffAction(pagination),
    mapper: mapStaffDbToRecord,
    pageSize: 100,
  });
}

export const FacultyView: React.FC = () => {
  const [facultyList, setFacultyList] = useState<FacultyRecord[]>([]);
  const [departments, setDepartments] = useState<DepartmentWithCounts[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [serverError, setServerError] = useState<string | null>(null);
  const [isDesktopView, setIsDesktopView] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsDesktopView(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDepartment, setSelectedDepartment] = useState("all");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [selectedEmployment, setSelectedEmployment] = useState("all");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [sortBy, setSortBy] = useState<"name" | "workload" | "department" | "staffId">("name");

  // Prototype Data Inspection & Reconciliation State
  const [prototypeRecords, setPrototypeRecords] = useState<FacultyRecord[]>([]);
  const [showReconcileBanner, setShowReconcileBanner] = useState(true);
  const [reconcileModalOpen, setReconcileModalOpen] = useState(false);

  // Modals state
  const [detailFaculty, setDetailFaculty] = useState<FacultyRecord | null>(null);
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [formMode, setFormMode] = useState<"add" | "edit">("add");
  const [formFaculty, setFormFaculty] = useState<FacultyRecord | null>(null);
  const [deleteFaculty, setDeleteFaculty] = useState<FacultyRecord | null>(null);
  const [requestDeleteFaculty, setRequestDeleteFaculty] = useState<FacultyRecord | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // User Permissions and Account Provisioning State (reuses shared WorkspaceIdentityContext)
  const currentUser = useWorkspaceIdentity();
  const currentUserRole = currentUser?.role ?? null;
  const canWrite = currentUser ? hasPermission(currentUser.role, "WRITE_FACULTY") : false;
  const canDelete = currentUser ? hasPermission(currentUser.role, "DELETE_FACULTY") : false;
  const canManageAccounts = currentUser ? hasPermission(currentUser.role, "ADMIN_ALL") : false;
  const [provisionModalOpen, setProvisionModalOpen] = useState<boolean>(false);
  const [preselectedProvisionStaff, setPreselectedProvisionStaff] = useState<FacultyRecord | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setServerError(null);
    try {
      const [fetchRes, deptRes] = await Promise.all([
        fetchAllAuthoritativeFaculty(),
        getDepartmentsAction(),
      ]);
      if (!fetchRes.success) {
        setServerError(fetchRes.error);
        // Do NOT replace existing state with an empty/incomplete list on failure
      } else {
        setFacultyList(fetchRes.data);
      }

      if (deptRes.success && deptRes.data) {
        setDepartments(deptRes.data);
      }

      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setPrototypeRecords(parsed);
          }
        }
      } catch {
        // LocalStorage fallback
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to connect to database";
      setServerError(msg);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const [fetchRes, deptRes] = await Promise.all([
          fetchAllAuthoritativeFaculty(),
          getDepartmentsAction(),
        ]);
        if (!active) return;
        if (!fetchRes.success) {
          setServerError(fetchRes.error);
        } else {
          setFacultyList(fetchRes.data);
        }

        if (deptRes.success && deptRes.data) {
          setDepartments(deptRes.data);
        }

        try {
          const saved = localStorage.getItem(STORAGE_KEY);
          if (saved && active) {
            const parsed = JSON.parse(saved);
            if (Array.isArray(parsed) && parsed.length > 0) {
              setPrototypeRecords(parsed);
            }
          }
        } catch {
          // LocalStorage fallback
        }
      } catch (err) {
        if (!active) return;
        const msg = err instanceof Error ? err.message : "Failed to connect to database";
        setServerError(msg);
      } finally {
        if (active) setIsLoading(false);
      }
    };

    init();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      (window as unknown as Record<string, unknown>).__facultyReconciliation = {
        fetchAllAuthoritativePages,
        executeSafePruning,
        fetchAllAuthoritativeFaculty,
        loadFacultyData: loadData,
        triggerSimulatedServerError: (msg: string) => setServerError(msg),
      };
    }
  }, [loadData]);

  useEffect(() => {
    if (typeof window !== "undefined" && facultyList.length > 0) {
      const params = new URLSearchParams(window.location.search);
      const targetStaffId = params.get("staffId") || params.get("id");
      const targetEmpId = params.get("employeeId");
      if (targetStaffId || targetEmpId) {
        const found = facultyList.find(
          (f) =>
            (targetStaffId && f.id === targetStaffId) ||
            (targetEmpId && f.staffId.toLowerCase() === targetEmpId.toLowerCase())
        );
        if (found) {
          setDetailFaculty(found);
          setSearchQuery(found.staffId);
        }
      }
    }
  }, [facultyList]);


  // Reconciliation Comparison Items with Field-Level Difference Analysis
  const reconciliationItems: PrototypeComparisonItem[] = useMemo(() => {
    return prototypeRecords.map((proto) => evaluateFacultyReconciliation(proto, facultyList));
  }, [prototypeRecords, facultyList]);

  // Safe and Recoverable Pruning of Confirmed Duplicates (Fail-Closed)
  const handlePruneDuplicates = async (duplicateIds: string[]) => {
    // Fail-closed freshness check: Fetch 100% of authoritative database staff immediately before pruning
    const fetchRes = await fetchAllAuthoritativeFaculty();
    if (!fetchRes.success) {
      showToast(`Pruning aborted: Could not verify database records (${fetchRes.error}). Prototype records preserved.`);
      return;
    }

    const latestFaculty = fetchRes.data;
    setFacultyList(latestFaculty); // Keep UI state synchronized with fresh DB snapshot

    const result = executeSafePruning<FacultyRecord, FacultyRecord>({
      storageKey: STORAGE_KEY,
      requestedIds: duplicateIds,
      rawStorageContent: null,
      currentDbRecords: latestFaculty,
      evaluator: evaluateFacultyReconciliation,
    });

    if (result.success) {
      setPrototypeRecords(result.remainingRecords);
      if (result.prunedCount > 0) {
        showToast(
          `Pruned ${result.prunedCount} confirmed duplicate(s) from browser storage. Backup created.`
        );
      } else {
        showToast("No eligible confirmed duplicates were found to prune.");
      }
      return { pruned: result.prunedCount, backupKey: result.backupKey };
    } else {
      showToast(`Pruning error: ${result.error || "Storage write failed"}`);
      return { pruned: 0, backupKey: "" };
    }
  };

  // Safe Prototype Reconciliation Import Handler
  const handleReconcileImport = async (importableItems: PrototypeComparisonItem[]) => {
    let imported = 0;
    let failed = 0;

    for (const item of importableItems) {
      const fac = item.rawRecord as FacultyRecord;
      try {
        let departmentId = departments.length > 0 ? departments[0].id : "";
        const matchedDept = departments.find(
          (d) =>
            d.name.toLowerCase() === fac.department.toLowerCase() ||
            d.code.toLowerCase() === fac.department.toLowerCase()
        );
        if (matchedDept) departmentId = matchedDept.id;

        let category = "TEACHING";
        if (fac.category === "Technical Lab Staff") category = "TECHNICAL";
        else if (fac.category === "Administrative Staff") category = "ADMINISTRATIVE";

        const res = await createStaffAction({
          employeeId: fac.staffId.trim().toUpperCase(),
          fullName: fac.fullName.trim(),
          email: fac.email.trim().toLowerCase(),
          phone: fac.phone.trim(),
          designation: fac.designation.trim(),
          category,
          departmentId,
          dateOfJoining: fac.joinedDate ? new Date(fac.joinedDate) : new Date("2020-01-01"),
          status: "ACTIVE",
        });

        if (res.success) {
          imported++;
        } else {
          failed++;
        }
      } catch {
        failed++;
      }
    }

    if (imported > 0) {
      try {
        const remaining = prototypeRecords.filter((p) => !importableItems.some((i) => i.id === p.id));
        localStorage.setItem(STORAGE_KEY, JSON.stringify(remaining));
        setPrototypeRecords(remaining);
      } catch {
        // LocalStorage fallback
      }
      await loadData();
    }
    return { imported, failed };
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Filter & sort logic
  const filteredFaculty = useMemo(() => {
    const matches = facultyList.filter((f) => {
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        q === "" ||
        f.fullName.toLowerCase().includes(q) ||
        f.staffId.toLowerCase().includes(q) ||
        f.designation.toLowerCase().includes(q) ||
        f.department.toLowerCase().includes(q) ||
        f.qualification.toLowerCase().includes(q) ||
        f.teachingSubjects.some((s) => s.toLowerCase().includes(q));

      const matchesDepartment = selectedDepartment === "all" || f.departmentId === selectedDepartment || f.department === selectedDepartment;
      const matchesCategory = selectedCategory === "all" || f.category === selectedCategory;
      const matchesStatus = selectedStatus === "all" || f.status === selectedStatus;
      const matchesEmployment = selectedEmployment === "all" || f.employmentType === selectedEmployment;

      return matchesSearch && matchesDepartment && matchesCategory && matchesStatus && matchesEmployment;
    });

    return [...matches].sort((a, b) => {
      if (sortBy === "workload") return b.workloadHours - a.workloadHours || a.fullName.localeCompare(b.fullName);
      if (sortBy === "department") return a.department.localeCompare(b.department) || a.fullName.localeCompare(b.fullName);
      if (sortBy === "staffId") return a.staffId.localeCompare(b.staffId);
      return a.fullName.localeCompare(b.fullName);
    });
  }, [facultyList, searchQuery, selectedDepartment, selectedCategory, selectedStatus, selectedEmployment, sortBy]);

  // Real department breakdown for interactive navigation tabs & composition bar
  const departmentBreakdown = useMemo(() => {
    const colors = ["#1657D9", "#D92534", "#0F766E", "#6366F1", "#B45309", "#475569"];
    const map = new Map<string, { id: string; name: string; count: number; totalHours: number }>();
    for (const f of facultyList) {
      const key = f.departmentId || f.department;
      const existing = map.get(key) ?? { id: key, name: f.department, count: 0, totalHours: 0 };
      existing.count += 1;
      existing.totalHours += f.workloadHours;
      map.set(key, existing);
    }
    return Array.from(map.values())
      .sort((a, b) => b.count - a.count)
      .map((item, idx) => ({ ...item, color: colors[idx % colors.length] }));
  }, [facultyList]);

  // Aggregate Metrics
  const metrics = useMemo(() => {
    const total = facultyList.length;
    const teachingCount = facultyList.filter(
      (f) => f.category === "Teaching Faculty" || f.category === "Culinary Instructor"
    ).length;
    const activeCount = facultyList.filter(
      (f) => f.status === "Active" || f.status === "In Lab / Kitchen"
    ).length;
    const avgWorkload = total > 0
      ? Math.round(facultyList.reduce((acc, f) => acc + f.workloadHours, 0) / total)
      : 0;

    return { total, teachingCount, activeCount, avgWorkload };
  }, [facultyList]);

  // Handlers for Database Mutations
  const handleAddFaculty = async (record: FacultyRecord) => {
    try {
      let departmentId = departments.length > 0 ? departments[0].id : "";
      const matchedDept = departments.find(
        (d) =>
          d.name.toLowerCase() === record.department.toLowerCase() ||
          d.code.toLowerCase() === record.department.toLowerCase()
      );
      if (matchedDept) departmentId = matchedDept.id;

      let category = "TEACHING";
      if (record.category === "Technical Lab Staff") category = "TECHNICAL";
      else if (record.category === "Administrative Staff") category = "ADMINISTRATIVE";

      const res = await createStaffAction({
        employeeId: record.staffId.trim().toUpperCase(),
        fullName: record.fullName.trim(),
        email: record.email.trim().toLowerCase(),
        phone: record.phone.trim(),
        designation: record.designation.trim(),
        category,
        departmentId,
        dateOfJoining: record.joinedDate ? new Date(record.joinedDate) : new Date("2020-01-01"),
        status: "ACTIVE",
        qualification: record.qualification,
        specialization: record.specialization,
        officeLocation: record.officeLocation,
        workloadHours: record.workloadHours,
        employmentType: record.employmentType,
      });

      if (!res.success) {
        return { success: false, error: res.error || "Permission denied or invalid staff data." };
      }

      showToast(`Staff member "${record.fullName}" registered in database.`);
      setFormModalOpen(false);
      await loadData();
      return { success: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to create staff record";
      return { success: false, error: msg };
    }
  };

  const handleEditFaculty = async (record: FacultyRecord) => {
    try {
      let departmentId = record.departmentId;
      if (!departmentId) {
        const matchedDept = departments.find(
          (d) =>
            d.name.toLowerCase() === record.department.toLowerCase() ||
            d.code.toLowerCase() === record.department.toLowerCase()
        );
        departmentId = matchedDept ? matchedDept.id : (departments.length > 0 ? departments[0].id : "");
      }

      let category = "TEACHING";
      if (record.category === "Technical Lab Staff") category = "TECHNICAL";
      else if (record.category === "Administrative Staff") category = "ADMINISTRATIVE";

      const res = await updateStaffAction(record.id, {
        fullName: record.fullName.trim(),
        employeeId: record.staffId.trim().toUpperCase(),
        phone: record.phone.trim(),
        email: record.email.trim().toLowerCase(),
        designation: record.designation.trim(),
        category,
        departmentId,
        status: record.status.toUpperCase() === "ON LEAVE" ? "ON_LEAVE" : "ACTIVE",
        qualification: record.qualification,
        specialization: record.specialization,
        officeLocation: record.officeLocation,
        workloadHours: record.workloadHours,
        employmentType: record.employmentType,
      });

      if (!res.success || !res.data) {
        return { success: false, error: res.error || "Permission denied or staff update failed." };
      }

      const updatedRecord = mapStaffDbToRecord(res.data);

      // Immediate state update
      setFacultyList((prev: FacultyRecord[]) =>
        prev.map((s) => (s.id === updatedRecord.id || s.staffId === updatedRecord.staffId ? updatedRecord : s))
      );

      // Immediate dossier update if currently viewed
      setDetailFaculty((curr) =>
        curr && (curr.id === updatedRecord.id || curr.staffId === updatedRecord.staffId) ? updatedRecord : curr
      );

      // Filter check
      const matchesSearch =
        searchQuery.trim() === "" ||
        updatedRecord.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        updatedRecord.staffId.toLowerCase().includes(searchQuery.toLowerCase()) ||
        updatedRecord.designation.toLowerCase().includes(searchQuery.toLowerCase()) ||
        updatedRecord.email.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesDept = selectedDepartment === "all" || updatedRecord.department === selectedDepartment;
      const matchesCat = selectedCategory === "all" || updatedRecord.category === selectedCategory;

      if (!matchesSearch || !matchesDept || !matchesCat) {
        showToast(`Staff record for "${record.fullName}" updated in database. (Note: Record hidden by active filters).`);
      } else {
        showToast(`Staff record for "${record.fullName}" updated successfully in database.`);
      }

      setFormModalOpen(false);
      setFormFaculty(null);
      loadData(); // Background sync
      return { success: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to update staff record";
      return { success: false, error: msg };
    }
  };

  const handleDeleteFaculty = async (id: string) => {
    
    try {
      const target = facultyList.find((f) => f.id === id);
      const res = await deleteStaffAction(id);
      if (!res.success) {
        showToast("Error deleting staff: " + (res.error || "Permission denied"));
        return;
      }

      showToast(`Record for "${target?.fullName || id}" removed from database.`);
      setDeleteFaculty(null);
      await loadData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to delete staff record";
      showToast("Error: " + msg);
    } finally {
      
    }
  };

  const clearAllFilters = () => {
    setSearchQuery("");
    setSelectedDepartment("all");
    setSelectedCategory("all");
    setSelectedStatus("all");
    setSelectedEmployment("all");
  };

  const exportCSV = () => {
    const csvContent = buildCsvDocument(
      ["Staff ID", "Full Name", "Designation", "Department", "Category", "Workload (Hrs)", "Status", "Email", "Phone", "Cabin"],
      filteredFaculty.map((f) => [
        f.staffId,
        f.fullName,
        f.designation,
        f.department,
        f.category,
        f.workloadHours,
        f.status,
        f.email,
        f.phone,
        f.officeLocation ?? "",
      ])
    );
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `RPIHM_Faculty_Roster_${new Date().toISOString().split("T")[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast("Faculty roster exported to CSV.");
  };

  const getStatusBadge = (status: StaffStatus) => {
    switch (status) {
      case "Active":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "In Lab / Kitchen":
        return "bg-blue-50 text-blue-700 border-blue-200";
      case "On Leave":
        return "bg-amber-50 text-amber-700 border-amber-200";
      case "Sabbatical":
        return "bg-purple-50 text-purple-700 border-purple-200";
      default:
        return "bg-slate-50 text-slate-700 border-slate-200";
    }
  };

  const getDepartmentPill = (dept: string) => {
    if (dept.includes("Culinary") || dept.includes("Hospitality")) {
      return "bg-amber-50 text-amber-800 border-amber-200";
    }
    if (dept.includes("Computing") || dept.includes("Data")) {
      return "bg-blue-50 text-blue-800 border-blue-200";
    }
    if (dept.includes("F&B")) {
      return "bg-emerald-50 text-emerald-800 border-emerald-200";
    }
    if (dept.includes("Bakery")) {
      return "bg-rose-50 text-rose-800 border-rose-200";
    }
    return "bg-slate-50 text-slate-800 border-slate-200";
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center space-x-2 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl border border-slate-700 text-xs animate-in slide-in-from-bottom duration-200">
          <Icon name="check" className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Breadcrumb Navigation */}
      <nav aria-label="Breadcrumb" className="flex items-center space-x-2 text-[13px] text-slate-500">
        <Link href="/" className="hover:text-[#0B1528] flex items-center space-x-1.5 font-medium transition-colors">
          <Icon name="arrow-left" className="h-3.5 w-3.5" />
          <span>Dashboard</span>
        </Link>
        <span className="text-slate-300">/</span>
        <span className="text-slate-500">Personnel</span>
        <span className="text-slate-300">/</span>
        <span className="text-[#0B1528] font-semibold">Faculty &amp; Staff Leadership</span>
      </nav>

      {/* Redesigned Institutional Navy Leadership Header */}
      <AnimatedReveal>
        <section className="rounded-2xl bg-[#0B1528] text-white border border-slate-800/80 shadow-lg overflow-hidden relative">
          <div className="h-[3px] w-full bg-gradient-to-r from-[#D92534] via-[#B91C1C] to-[#1657D9]" />
          <div className="absolute -right-24 -top-24 w-96 h-96 rounded-full bg-[#1657D9]/15 blur-3xl pointer-events-none" />
          <div className="absolute left-1/3 -bottom-24 w-80 h-80 rounded-full bg-[#D92534]/10 blur-3xl pointer-events-none" />

          <div className="relative z-10 p-6 sm:p-7 space-y-6">
            <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-5">
              <div className="space-y-2 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[12px] font-semibold bg-[#D92534]/20 text-rose-200 border border-[#D92534]/35">
                    <Icon name="briefcase" className="w-3.5 h-3.5" />
                    Faculty &amp; Staff Directory
                  </span>
                  <span className="text-[12px] text-slate-400 font-medium">
                    R. P. Institute of Hospitality &amp; Management
                  </span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold font-serif tracking-tight text-white">
                  Academic &amp; Administrative Personnel
                </h1>
                <p className="text-[14px] text-slate-300 leading-relaxed">
                  Manage teaching faculty, culinary instructors, laboratory specialists, and administrative staff with live department workload and verified account linkage.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={loadData}
                  disabled={isLoading}
                  className="inline-flex items-center gap-2 px-3.5 py-2.5 text-[13px] font-semibold text-slate-200 hover:text-white bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 rounded-xl transition-colors cursor-pointer"
                  title="Refresh live faculty records"
                >
                  <Icon name="arrow-path" className={`w-4 h-4 ${isLoading ? "animate-spin text-rose-300" : ""}`} />
                  <span>Refresh</span>
                </button>

                {prototypeRecords.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setReconcileModalOpen(true)}
                    className="inline-flex items-center gap-2 px-3.5 py-2.5 text-[13px] font-semibold text-amber-200 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 rounded-xl transition-colors cursor-pointer"
                    title="Inspect and reconcile uncommitted prototype faculty records"
                  >
                    <Icon name="archive-box" className="w-4 h-4 text-amber-300" />
                    <span>Data Tools ({prototypeRecords.length})</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={exportCSV}
                  className="inline-flex items-center gap-2 px-3.5 py-2.5 text-[13px] font-semibold text-slate-200 hover:text-white bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 rounded-xl transition-colors cursor-pointer"
                >
                  <Icon name="arrow-down-tray" className="w-4 h-4" />
                  <span>Export CSV</span>
                </button>

                {canManageAccounts && (
                  <button
                    type="button"
                    onClick={() => {
                      setPreselectedProvisionStaff(null);
                      setProvisionModalOpen(true);
                    }}
                    className="inline-flex items-center gap-2 px-3.5 py-2.5 text-[13px] font-semibold text-white bg-white/[0.12] hover:bg-white/[0.2] border border-white/20 rounded-xl transition-colors cursor-pointer"
                    title="Provision a login account for an institutional staff member"
                  >
                    <Icon name="key" className="w-4 h-4 text-blue-300" />
                    <span>Provision Login</span>
                  </button>
                )}

                {canWrite && (
                  <button
                    type="button"
                    onClick={() => {
                      setFormMode("add");
                      setFormFaculty(null);
                      setFormModalOpen(true);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold text-white bg-[#D92534] hover:bg-[#B91C1C] rounded-xl transition-colors shadow-sm cursor-pointer"
                  >
                    <Icon name="plus" className="w-4 h-4" />
                    <span>Add Staff Member</span>
                  </button>
                )}
              </div>
            </div>

            {/* Unified Institutional Overview Band + Proportional Department Distribution */}
            <div className="pt-5 border-t border-white/10 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-4 rpihm-tabular">
                <div className="border-l-2 border-white/25 pl-3.5">
                  <div className="text-[12px] font-medium text-slate-400">Total Roster</div>
                  <div className="text-2xl font-bold text-white mt-0.5">{metrics.total}</div>
                  <div className="text-[12px] text-slate-400">Personnel</div>
                </div>
                <div className="border-l-2 border-[#D92534] pl-3.5">
                  <div className="text-[12px] font-medium text-slate-400">Teaching &amp; Chefs</div>
                  <div className="text-2xl font-bold text-white mt-0.5">{metrics.teachingCount}</div>
                  <div className="text-[12px] text-rose-200/90">Instructors</div>
                </div>
                <div className="border-l-2 border-emerald-400 pl-3.5">
                  <div className="text-[12px] font-medium text-slate-400">Active On-Duty</div>
                  <div className="text-2xl font-bold text-white mt-0.5">{metrics.activeCount}</div>
                  <div className="text-[12px] text-emerald-300/90">In Labs &amp; Desks</div>
                </div>
                <div className="border-l-2 border-blue-400 pl-3.5">
                  <div className="text-[12px] font-medium text-slate-400">Avg. Workload</div>
                  <div className="text-2xl font-bold text-white mt-0.5">{metrics.avgWorkload}</div>
                  <div className="text-[12px] text-blue-200/90">hrs / week</div>
                </div>
              </div>

              {/* Department Composition Distribution Bar */}
              <div className="lg:col-span-5 space-y-2.5 bg-white/[0.05] border border-white/10 rounded-xl p-4">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-semibold text-slate-200">Department Composition</span>
                  <span className="text-slate-400 rpihm-tabular">{departmentBreakdown.length} departments</span>
                </div>
                {metrics.total > 0 ? (
                  <>
                    <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-white/10 gap-0.5">
                      {departmentBreakdown.map((d) => (
                        <div
                          key={d.id}
                          style={{ width: `${(d.count / metrics.total) * 100}%`, backgroundColor: d.color }}
                          title={`${d.name}: ${d.count} staff (${d.totalHours} hrs/wk)`}
                          className="h-full transition-all duration-300"
                        />
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-slate-300">
                      {departmentBreakdown.slice(0, 4).map((d) => (
                        <span key={d.id} className="inline-flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: d.color }} />
                          <span className="truncate max-w-[150px]">{d.name}</span>
                          <strong className="text-white rpihm-tabular">{d.count}</strong>
                        </span>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="text-[12px] text-slate-400">No department distribution data yet.</p>
                )}
              </div>
            </div>
          </div>
        </section>
      </AnimatedReveal>

      {/* Server Connection Error Alert */}
      {serverError && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 shadow-2xs flex items-center justify-between gap-3 text-red-900">
          <div className="flex items-center space-x-3 text-[13px]">
            <Icon name="exclamation-circle" className="h-5 w-5 text-red-600 shrink-0" />
            <div>
              <span className="font-bold">Database Connection Warning: </span>
              <span>{serverError}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[13px] font-semibold shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Interactive Department Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Filter by department">
        <button
          type="button"
          role="tab"
          aria-selected={selectedDepartment === "all"}
          onClick={() => setSelectedDepartment("all")}
          className={`px-4 py-2 rounded-lg text-[13px] font-semibold whitespace-nowrap transition-all cursor-pointer border ${
            selectedDepartment === "all"
              ? "bg-[#0B1528] text-white border-[#0B1528] shadow-xs"
              : "bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50"
          }`}
        >
          All Departments <span className="ml-1.5 opacity-75 rpihm-tabular">{facultyList.length}</span>
        </button>
        {departmentBreakdown.map((dept) => {
          const isActive = selectedDepartment === dept.id || selectedDepartment === dept.name;
          return (
            <button
              key={dept.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setSelectedDepartment(dept.id)}
              className={`px-3.5 py-2 rounded-lg text-[13px] font-semibold whitespace-nowrap transition-all cursor-pointer border inline-flex items-center gap-2 ${
                isActive
                  ? "bg-[#0B1528] text-white border-[#0B1528] shadow-xs"
                  : "bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50"
              }`}
            >
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: isActive ? "#FB7185" : dept.color }} />
              <span>{dept.name}</span>
              <span className="opacity-70 rpihm-tabular">{dept.count}</span>
            </button>
          );
        })}
      </div>

      {/* Search, Filters, Sorting & View Switcher — Balanced Two-Row Institutional Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <ModuleSearchInput
            id="faculty-search-input"
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search faculty by name, staff ID, designation, department, qualification, or subject..."
            ariaLabel="Search faculty and staff"
            className="flex-1 lg:max-w-2xl"
          />

          {/* View Mode Toggle (Desktop) */}
          <div className="hidden lg:inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 shrink-0 w-48 h-11 items-center">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`flex-1 h-9 inline-flex items-center justify-center gap-1.5 px-2.5 rounded-md text-[13px] font-semibold transition-all cursor-pointer ${
                viewMode === "grid" ? "bg-white text-[#0B1528] shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <rect x="3" y="3" width="7" height="7" rx="1.5" />
                <rect x="14" y="3" width="7" height="7" rx="1.5" />
                <rect x="3" y="14" width="7" height="7" rx="1.5" />
                <rect x="14" y="14" width="7" height="7" rx="1.5" />
              </svg>
              <span>Cards</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`flex-1 h-9 inline-flex items-center justify-center gap-1.5 px-2.5 rounded-md text-[13px] font-semibold transition-all cursor-pointer ${
                viewMode === "table" ? "bg-white text-[#0B1528] shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
              <span>Register</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
          {/* Category Filter */}
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            aria-label="Filter by category"
            className="w-full h-10 px-3 text-[13px] rounded-lg border border-slate-300 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0B1528]/15 focus:border-[#0B1528]"
          >
            <option value="all">All Categories</option>
            <option value="Teaching Faculty">Teaching Faculty</option>
            <option value="Culinary Instructor">Culinary Instructor</option>
            <option value="Technical Lab Staff">Technical Lab Staff</option>
            <option value="Administrative Staff">Administrative Staff</option>
          </select>

          {/* Status Filter */}
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            aria-label="Filter by status"
            className="w-full h-10 px-3 text-[13px] rounded-lg border border-slate-300 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0B1528]/15 focus:border-[#0B1528]"
          >
            <option value="all">All Statuses</option>
            <option value="Active">Active</option>
            <option value="In Lab / Kitchen">In Lab / Kitchen</option>
            <option value="On Leave">On Leave</option>
            <option value="Sabbatical">Sabbatical</option>
          </select>

          {/* Appointment Filter */}
          <select
            value={selectedEmployment}
            onChange={(e) => setSelectedEmployment(e.target.value)}
            aria-label="Filter by appointment type"
            className="w-full h-10 px-3 text-[13px] rounded-lg border border-slate-300 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0B1528]/15 focus:border-[#0B1528]"
          >
            <option value="all">All Appointments</option>
            <option value="Full-Time Permanent">Permanent</option>
            <option value="Visiting / Adjunct">Visiting</option>
            <option value="Industry Expert">Industry Expert</option>
          </select>

          {/* Sort Control */}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "name" | "workload" | "department" | "staffId")}
            aria-label="Sort faculty records"
            className="w-full h-10 px-3 text-[13px] rounded-lg border border-slate-300 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0B1528]/15 focus:border-[#0B1528]"
          >
            <option value="name">Sort: Name (A–Z)</option>
            <option value="workload">Sort: Workload (High–Low)</option>
            <option value="department">Sort: Department</option>
            <option value="staffId">Sort: Staff ID</option>
          </select>
        </div>

        {/* Result Count & Reset Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100 text-[13px] text-slate-600">
          <span>
            Showing <strong className="text-[#0B1528] rpihm-tabular">{filteredFaculty.length}</strong> of{" "}
            <strong className="text-[#0B1528] rpihm-tabular">{facultyList.length}</strong> personnel
          </span>
          {(searchQuery || selectedDepartment !== "all" || selectedCategory !== "all" || selectedStatus !== "all" || selectedEmployment !== "all") && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="text-[#D92534] hover:underline font-semibold text-[13px] flex items-center gap-1 cursor-pointer"
            >
              <Icon name="arrow-path" className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>
          )}
        </div>
      </div>

      {/* Loading Skeleton */}
      {isLoading && facultyList.length === 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4" aria-label="Loading faculty directory">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 animate-pulse">
              <div className="flex items-center gap-3.5">
                <div className="w-14 h-14 rounded-full bg-slate-200 shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-3/4 bg-slate-200 rounded" />
                  <div className="h-3 w-1/2 bg-slate-100 rounded" />
                </div>
              </div>
              <div className="h-2.5 w-full bg-slate-100 rounded-full" />
              <div className="h-8 w-full bg-slate-100 rounded-lg" />
            </div>
          ))}
        </div>
      )}

      {/* Portrait-First Faculty Directory Cards (Default Desktop + All Mobile/Tablet) */}
      {(!isDesktopView || viewMode === "grid") && filteredFaculty.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredFaculty.map((fac) => {
            const isTeaching = fac.category === "Teaching Faculty" || fac.category === "Culinary Instructor";
            return (
              <article
                key={fac.id}
                className={`bg-white rounded-xl border border-slate-200 hover:border-slate-300 shadow-2xs hover:shadow-md transition-all flex flex-col overflow-hidden ${
                  isTeaching ? "border-t-[3px] border-t-[#D92534]" : "border-t-[3px] border-t-[#0B1528]"
                }`}
              >
                <div className="p-5 flex-1 space-y-4">
                  {/* Top Identity Row */}
                  <div className="flex items-start gap-3.5">
                    <Link href={`/modules/faculty/${fac.id}`} className="shrink-0" title="Open Faculty Dossier">
                      <IdentityPhoto
                        fullName={fac.fullName}
                        photoUrl={fac.photoUrl}
                        status={fac.photoStatus}
                        identityKind="faculty"
                        identityId={fac.id}
                        size="xl"
                        className="ring-2 ring-slate-100 shadow-xs"
                      />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/modules/faculty/${fac.id}`}
                          className="text-[15.5px] font-bold text-[#0B1528] hover:text-[#1657D9] hover:underline leading-snug line-clamp-1"
                        >
                          {fac.fullName}
                        </Link>
                      </div>
                      <p className="text-[13px] font-medium text-slate-600 mt-0.5 line-clamp-1">{fac.designation}</p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-2">
                        <span className="font-mono text-[12px] font-bold text-[#1657D9] bg-blue-50 border border-blue-200/70 px-2 py-0.5 rounded">
                          {fac.staffId}
                        </span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[12px] font-semibold border ${getStatusBadge(
                            fac.status
                          )}`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-current mr-1.5" />
                          {fac.status}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Department, Category & Account Linkage */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-md text-[12px] font-semibold border ${getDepartmentPill(
                        fac.department
                      )}`}
                    >
                      {fac.department}
                    </span>
                    <span className="text-[12px] font-medium text-slate-500">{fac.category}</span>
                  </div>

                  {/* Workload Meter */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[13px]">
                      <span className="text-slate-600 font-medium">Weekly Workload</span>
                      <span className="font-bold text-[#0B1528] rpihm-tabular">{fac.workloadHours} hrs / week</span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${isTeaching ? "bg-[#D92534]" : "bg-[#0B1528]"}`}
                        style={{ width: `${Math.min(100, (fac.workloadHours / 28) * 100)}%` }}
                      />
                    </div>
                  </div>

                  {/* Subjects / Location */}
                  <div className="space-y-2">
                    {fac.teachingSubjects.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {fac.teachingSubjects.slice(0, 3).map((sub, i) => (
                          <span
                            key={i}
                            className="inline-block px-2 py-0.5 bg-slate-100 text-slate-700 rounded text-[12px] font-medium truncate max-w-[180px]"
                            title={sub}
                          >
                            {sub}
                          </span>
                        ))}
                        {fac.teachingSubjects.length > 3 && (
                          <span className="text-[12px] text-slate-500 font-semibold self-center">
                            +{fac.teachingSubjects.length - 3} more
                          </span>
                        )}
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2 text-[12px] text-slate-500">
                      <span className="truncate">{fac.officeLocation || "Campus assigned"}</span>
                      {fac.hasUserAccount ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 shrink-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          {fac.userAccountRole === "ACADEMIC_ADMIN" ? "HOD" : "Portal Linked"}
                        </span>
                      ) : (
                        <span className="text-slate-400 shrink-0">No login</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Tactile Card Action Footer */}
                <div className="px-5 py-3 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-2">
                  <Link
                    href={`/modules/faculty/${fac.id}`}
                    className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#0B1528] hover:text-[#1657D9] transition-colors"
                  >
                    <span>Open Dossier</span>
                    <Icon name="arrow-right" className="w-3.5 h-3.5" />
                  </Link>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setDetailFaculty(fac)}
                      className="p-2 rounded-lg text-slate-500 hover:text-[#0B1528] hover:bg-slate-200/70 transition-colors cursor-pointer"
                      title="Quick View Dossier"
                    >
                      <Icon name="eye" className="w-4 h-4" />
                    </button>
                    {canManageAccounts && !fac.hasUserAccount && (
                      <button
                        type="button"
                        onClick={() => {
                          setPreselectedProvisionStaff(fac);
                          setProvisionModalOpen(true);
                        }}
                        className="p-2 rounded-lg text-[#1657D9] hover:bg-blue-50 transition-colors cursor-pointer"
                        title="Provision User Account"
                      >
                        <Icon name="key" className="w-4 h-4" />
                      </button>
                    )}
                    {canWrite && (
                      <button
                        type="button"
                        onClick={() => {
                          setFormMode("edit");
                          setFormFaculty(fac);
                          setFormModalOpen(true);
                        }}
                        className="p-2 rounded-lg text-slate-500 hover:text-amber-700 hover:bg-amber-50 transition-colors cursor-pointer"
                        title="Edit Record"
                      >
                        <Icon name="pencil" className="w-4 h-4" />
                      </button>
                    )}
                    {canDelete ? (
                      <button
                        type="button"
                        onClick={() => setDeleteFaculty(fac)}
                        className="p-2 rounded-lg text-slate-500 hover:text-[#D92534] hover:bg-rose-50 transition-colors cursor-pointer"
                        title="Delete Record"
                      >
                        <Icon name="trash" className="w-4 h-4" />
                      </button>
                    ) : currentUserRole === "ACADEMIC_ADMIN" ? (
                      <button
                        type="button"
                        onClick={() => setRequestDeleteFaculty(fac)}
                        className="p-2 rounded-lg text-amber-600 hover:bg-amber-50 transition-colors cursor-pointer"
                        title="Request Deletion (Principal Approval Required)"
                      >
                        <Icon name="shield-check" className="w-4 h-4" />
                      </button>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Upgraded Readable Register Table (Desktop Register Toggle) */}
      {isDesktopView && viewMode === "table" && filteredFaculty.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#0B1528] text-slate-200 text-[12px] font-semibold uppercase tracking-wider">
                  <th className="py-3.5 px-4">Faculty / Staff Member</th>
                  <th className="py-3.5 px-4">Staff ID</th>
                  <th className="py-3.5 px-4">Department &amp; Category</th>
                  <th className="py-3.5 px-4">Workload</th>
                  <th className="py-3.5 px-4">Assigned Subjects</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Location</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13.5px]">
                {filteredFaculty.map((fac) => (
                  <tr key={fac.id} className="hover:bg-slate-50/80 transition-colors group">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center space-x-3">
                        <Link href={`/modules/faculty/${fac.id}`} className="shrink-0" title="Open Faculty Dossier">
                          <IdentityPhoto fullName={fac.fullName} photoUrl={fac.photoUrl} status={fac.photoStatus} identityKind="faculty" identityId={fac.id} size="lg" />
                        </Link>
                        <div>
                          <Link
                            href={`/modules/faculty/${fac.id}`}
                            className="font-semibold text-[#0B1528] group-hover:text-[#1657D9] hover:underline transition-colors block"
                          >
                            {fac.fullName}
                          </Link>
                          <div className="text-[12px] text-slate-500">{fac.designation}</div>
                          {fac.hasUserAccount ? (
                            <span className="inline-flex items-center gap-1 mt-0.5 text-[12px] font-semibold text-emerald-700">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              {fac.userAccountRole === "ACADEMIC_ADMIN" ? "HOD / Academic Admin" : fac.userAccountRole}
                            </span>
                          ) : (
                            <span className="inline-block mt-0.5 text-[12px] text-slate-400">No login account</span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-[13px] text-[#1657D9]">
                      <Link href={`/modules/faculty/${fac.id}`} className="hover:underline">
                        {fac.staffId}
                      </Link>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className={`inline-block px-2 py-0.5 rounded-md text-[12px] font-semibold border ${getDepartmentPill(fac.department)}`}>
                        {fac.department}
                      </span>
                      <div className="text-[12px] text-slate-500 mt-0.5">{fac.category}</div>
                    </td>
                    <td className="py-3.5 px-4 rpihm-tabular">
                      <div className="font-semibold text-[#0B1528]">{fac.workloadHours} hrs/wk</div>
                      <div className="w-24 h-1.5 bg-slate-100 rounded-full mt-1 overflow-hidden">
                        <div
                          className="h-full bg-[#D92534] rounded-full"
                          style={{ width: `${Math.min(100, (fac.workloadHours / 28) * 100)}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-3.5 px-4 max-w-xs">
                      <div className="flex flex-wrap gap-1">
                        {fac.teachingSubjects.slice(0, 2).map((sub, i) => (
                          <span key={i} className="inline-block px-2 py-0.5 bg-slate-100 text-slate-700 rounded text-[12px] font-medium truncate max-w-[150px]" title={sub}>
                            {sub}
                          </span>
                        ))}
                        {fac.teachingSubjects.length > 2 && (
                          <span className="text-[12px] text-slate-500 font-semibold self-center">+{fac.teachingSubjects.length - 2}</span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-semibold border ${getStatusBadge(fac.status)}`}>
                        <span className="w-1.5 h-1.5 rounded-full bg-current mr-1.5" />
                        {fac.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 max-w-[160px] truncate" title={fac.officeLocation}>
                      {fac.officeLocation}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" onClick={() => setDetailFaculty(fac)} className="p-2 rounded-lg text-slate-500 hover:text-[#1657D9] hover:bg-blue-50 transition-colors cursor-pointer" title="View Academic Dossier">
                          <Icon name="eye" className="w-4 h-4" />
                        </button>
                        {canManageAccounts && !fac.hasUserAccount && (
                          <button type="button" onClick={() => { setPreselectedProvisionStaff(fac); setProvisionModalOpen(true); }} className="p-2 rounded-lg text-[#1657D9] hover:bg-blue-50 transition-colors cursor-pointer" title="Provision User Account">
                            <Icon name="key" className="w-4 h-4" />
                          </button>
                        )}
                        {canWrite && (
                          <button type="button" onClick={() => { setFormMode("edit"); setFormFaculty(fac); setFormModalOpen(true); }} className="p-2 rounded-lg text-slate-500 hover:text-amber-700 hover:bg-amber-50 transition-colors cursor-pointer" title="Edit Record">
                            <Icon name="pencil" className="w-4 h-4" />
                          </button>
                        )}
                        {canDelete ? (
                          <button type="button" onClick={() => setDeleteFaculty(fac)} className="p-2 rounded-lg text-slate-500 hover:text-[#D92534] hover:bg-rose-50 transition-colors cursor-pointer" title="Delete Record">
                            <Icon name="trash" className="w-4 h-4" />
                          </button>
                        ) : currentUserRole === "ACADEMIC_ADMIN" ? (
                          <button type="button" onClick={() => setRequestDeleteFaculty(fac)} className="p-2 rounded-lg text-amber-600 hover:bg-amber-50 transition-colors cursor-pointer" title="Request Deletion (Principal Approval Required)">
                            <Icon name="shield-check" className="w-4 h-4" />
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* No Results State */}
      {!isLoading && filteredFaculty.length === 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center shadow-2xs">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
            <Icon name="magnifying-glass" className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900 mb-1">No faculty or staff records found</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto mb-4">
            No active staff member matches your current search keywords and department filters.
          </p>
          <button
            type="button"
            onClick={clearAllFilters}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#1657D9] hover:bg-blue-700 rounded-xl transition-colors shadow-sm"
          >
            Clear All Filters
          </button>
        </div>
      )}

      {/* Modals */}
      <FacultyDetailModal
        faculty={detailFaculty}
        isOpen={!!detailFaculty}
        onClose={() => setDetailFaculty(null)}
        onEdit={(fac) => {
          setDetailFaculty(null);
          setFormMode("edit");
          setFormFaculty(fac);
          setFormModalOpen(true);
        }}
      />

      <FacultyFormModal
        key={formFaculty?.id || formFaculty?.staffId || (formModalOpen ? "add" : "none")}
        isOpen={formModalOpen}
        mode={formMode}
        initialData={formFaculty}
        departments={departments}
        onClose={() => {
          setFormModalOpen(false);
          setFormFaculty(null);
        }}
        onSave={async (record) => {
          if (formMode === "add") {
            return await handleAddFaculty(record);
          } else {
            return await handleEditFaculty(record);
          }
        }}
      />

      <DeleteFacultyModal
        faculty={deleteFaculty}
        isOpen={!!deleteFaculty}
        onClose={() => setDeleteFaculty(null)}
        onConfirm={handleDeleteFaculty}
      />

      <DeletionRequestModal
        isOpen={!!requestDeleteFaculty}
        onClose={() => setRequestDeleteFaculty(null)}
        entityType="STAFF"
        targetRecordId={requestDeleteFaculty?.id || ""}
        targetRecordSummary={
          requestDeleteFaculty
            ? `${requestDeleteFaculty.fullName} (ID: ${requestDeleteFaculty.staffId}, ${requestDeleteFaculty.designation})`
            : undefined
        }
        onSubmitted={() => {
          showToast("Deletion request submitted for Principal review.");
        }}
      />

      <StaffProvisionModal
        isOpen={provisionModalOpen}
        onClose={() => setProvisionModalOpen(false)}
        onSuccess={() => {
          showToast("Staff user account provisioned successfully.");
          loadData();
        }}
        preselectedStaff={preselectedProvisionStaff}
        allStaff={facultyList}
      />

      {/* Prototype Data Reconciliation Modal */}
      <PrototypeReconciliationModal
        isOpen={reconcileModalOpen}
        entityName="Faculty"
        storageKey={STORAGE_KEY}
        items={reconciliationItems}
        onClose={() => setReconcileModalOpen(false)}
        onImport={handleReconcileImport}
        onPruneDuplicates={handlePruneDuplicates}
      />
    </div>
  );
};
