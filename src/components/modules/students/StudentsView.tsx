"use client";

import React, { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { getStudentsAction, createStudentAction, updateStudentAction, deleteStudentAction } from "@/lib/actions/students";
import { hasPermission } from "@/lib/auth/roles";
import { useWorkspaceIdentity } from "@/components/layout/WorkspaceIdentityContext";
import { getProgrammesAction, getCurrentAcademicYearAction, getProgrammeDetailsAction } from "@/lib/actions/academics";
import { AcademicProgrammeDTO } from "@/lib/dal/academicRepository";
import { mapStudentDbToRecord } from "@/lib/utils/studentMapper";
import { PrototypeReconciliationModal } from "@/components/common/PrototypeReconciliationModal";
import {
  evaluateStudentReconciliation,
  executeSafePruning,
  PrototypeComparisonItem,
  AuthoritativeFetchResult,
  fetchAllAuthoritativePages,
} from "@/lib/utils/reconciliationEngine";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/common/Icon";
import { ModuleSearchInput } from "@/components/common/ui";
import { IdentityPhoto } from "@/components/common/IdentityPhoto";
import { TactileButton } from "@/components/ui/tactile";
import { GlassSurface } from "@/components/ui/glass";
import { buildCsvDocument } from "@/lib/utils/csv";
import { AnimatedReveal } from "@/components/common/AnimatedReveal";
import { StudentRecord, StudentStatus, FeeStatus } from "@/types/student";
import { ACADEMIC_PROGRAMMES } from "@/data/mockData";
import { StudentDetailModal } from "./StudentDetailModal";
import { StudentFormModal } from "./StudentFormModal";
import { DeleteConfirmModal } from "./DeleteConfirmModal";
import { DeletionRequestModal } from "@/components/common/DeletionRequestModal";
import { CohortProgressionModal } from "./CohortProgressionModal";
import { AdmissionsFunnelPanel } from "./AdmissionsFunnelPanel";

const STORAGE_KEY = "rpihm_student_records_v1";


// Fail-Closed helper to fetch 100% of authoritative student records across all pages
async function fetchAllAuthoritativeStudents(): Promise<AuthoritativeFetchResult<StudentRecord>> {
  return fetchAllAuthoritativePages({
    fetchPage: (pagination) => getStudentsAction(pagination),
    mapper: mapStudentDbToRecord,
    pageSize: 100,
  });
}

export const StudentsView: React.FC = () => {
  const router = useRouter();
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [programmes, setProgrammes] = useState<AcademicProgrammeDTO[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [totalExpectedStudents, setTotalExpectedStudents] = useState<number | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [cohortModalOpen, setCohortModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"directory" | "admissions">("directory");
  const [isDesktopView, setIsDesktopView] = useState(true);
  const loadRequestIdRef = useRef(0);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(min-width: 768px)");
    const update = () => setIsDesktopView(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedProgramme, setSelectedProgramme] = useState("all");
  const [selectedSemester, setSelectedSemester] = useState("all");
  const [selectedDivision, setSelectedDivision] = useState("all");
  const [programmeSemesters, setProgrammeSemesters] = useState<
    Array<{ id: string; semesterNumber: number; divisions: Array<{ id: string; name: string }> }>
  >([]);
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [selectedFee, setSelectedFee] = useState("all");
  const [detailStudent, setDetailStudent] = useState<StudentRecord | null>(null);

  // Prototype Data Inspection & Reconciliation State
  const [prototypeRecords, setPrototypeRecords] = useState<StudentRecord[]>([]);
  const [showReconcileBanner, setShowReconcileBanner] = useState(true);
  const [reconcileModalOpen, setReconcileModalOpen] = useState(false);

  // User Permissions State (reuses shared WorkspaceIdentityContext to avoid duplicate auth lookup)
  const currentUser = useWorkspaceIdentity();
  const userRole = currentUser?.role ?? "";
  const canWrite = currentUser ? hasPermission(currentUser.role, "WRITE_STUDENTS") : false;
  const canDelete = currentUser ? hasPermission(currentUser.role, "DELETE_STUDENTS") : false;
  const [requestDeleteStudent, setRequestDeleteStudent] = useState<StudentRecord | null>(null);

  const loadDataProgressive = useCallback(async () => {
    const requestId = ++loadRequestIdRef.current;
    setIsLoading(true);
    setIsLoadingMore(false);
    setServerError(null);

    try {
      const progPromise = getProgrammesAction().then((progRes) => {
        if (requestId === loadRequestIdRef.current && progRes.success && progRes.data) {
          setProgrammes(progRes.data);
        }
      });

      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved && requestId === loadRequestIdRef.current) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setPrototypeRecords(parsed);
          }
        }
      } catch {
        // LocalStorage fallback
      }

      const pageSize = 100;
      const firstPageRes = await getStudentsAction({ page: 1, pageSize });
      if (requestId !== loadRequestIdRef.current) return;

      if (!firstPageRes.success || !firstPageRes.data) {
        setServerError(firstPageRes.error || "Failed to load student records from database");
        setIsLoading(false);
        await progPromise;
        return;
      }

      const firstPageData = firstPageRes.data;
      const firstMapped = firstPageData.items.map(mapStudentDbToRecord);
      const total = firstPageData.total ?? firstMapped.length;
      const totalPages = Math.max(1, firstPageData.totalPages ?? Math.ceil(total / pageSize));

      setStudents(firstMapped);
      setTotalExpectedStudents(total);
      setIsLoading(false);

      if (totalPages > 1) {
        setIsLoadingMore(true);
        let accumulated = [...firstMapped];
        for (let page = 2; page <= totalPages; page++) {
          const pageRes = await getStudentsAction({ page, pageSize });
          if (requestId !== loadRequestIdRef.current) return;
          if (!pageRes.success || !pageRes.data) {
            setServerError(
              pageRes.error || `Loaded ${accumulated.length} of ${total} students; failed on page ${page}.`
            );
            break;
          }
          accumulated = [...accumulated, ...pageRes.data.items.map(mapStudentDbToRecord)];
          setStudents(accumulated);
        }
        if (requestId === loadRequestIdRef.current) {
          setIsLoadingMore(false);
        }
      }

      await progPromise;
    } catch (err) {
      if (requestId !== loadRequestIdRef.current) return;
      const msg = err instanceof Error ? err.message : "Failed to connect to database";
      setServerError(msg);
      setIsLoading(false);
      setIsLoadingMore(false);
    }
  }, []);

  const loadData = loadDataProgressive;

  useEffect(() => {
    void loadDataProgressive();
    return () => {
      loadRequestIdRef.current += 1;
    };
  }, [loadDataProgressive]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      (window as unknown as Record<string, unknown>).__reconciliationEngine = {
        fetchAllAuthoritativePages,
        executeSafePruning,
        fetchAllAuthoritativeStudents,
        loadStudentsData: loadData,
        triggerSimulatedServerError: (msg: string) => setServerError(msg),
      };
    }
  }, [loadData]);

  useEffect(() => {
    if (typeof window !== "undefined" && students.length > 0) {
      const params = new URLSearchParams(window.location.search);
      const targetStudentId = params.get("studentId") || params.get("id");
      const targetPrn = params.get("prn");
      if (targetStudentId || targetPrn) {
        const found = students.find(
          (s) =>
            (targetStudentId && s.id === targetStudentId) ||
            (targetPrn && s.prn.toLowerCase() === targetPrn.toLowerCase())
        );
        if (found) {
          setDetailStudent(found);
          setSearchQuery(found.prn);
        }
      }
    }
  }, [students]);


  // Modals state
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [formMode, setFormMode] = useState<"add" | "edit">("add");
  const [formStudent, setFormStudent] = useState<StudentRecord | null>(null);
  const [deleteStudent, setDeleteStudent] = useState<StudentRecord | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Reconciliation Comparison Items with Field-Level Difference Analysis
  const reconciliationItems: PrototypeComparisonItem[] = useMemo(() => {
    return prototypeRecords.map((proto) => evaluateStudentReconciliation(proto, students));
  }, [prototypeRecords, students]);

  // Safe and Recoverable Pruning of Confirmed Duplicates (Fail-Closed)
  const handlePruneDuplicates = async (duplicateIds: string[]) => {
    // Fail-closed freshness check: Fetch 100% of authoritative database records immediately before pruning
    const fetchRes = await fetchAllAuthoritativeStudents();
    if (!fetchRes.success) {
      showToast(`Pruning aborted: Could not verify database records (${fetchRes.error}). Prototype records preserved.`);
      return;
    }

    const latestStudents = fetchRes.data;
    setStudents(latestStudents); // Keep UI state synchronized with fresh DB snapshot

    const result = executeSafePruning<StudentRecord, StudentRecord>({
      storageKey: STORAGE_KEY,
      requestedIds: duplicateIds,
      rawStorageContent: null,
      currentDbRecords: latestStudents,
      evaluator: evaluateStudentReconciliation,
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
      const std = item.rawRecord as StudentRecord;
      try {
        const ayRes = await getCurrentAcademicYearAction();
        const academicYearId = ayRes.success && ayRes.data ? ayRes.data.id : "";

        let programmeId = programmes.length > 0 ? programmes[0].id : "";
        const matchedProg = programmes.find(
          (p) =>
            p.name.toLowerCase() === std.programmeName.toLowerCase() ||
            p.id === std.programmeId
        );
        if (matchedProg) programmeId = matchedProg.id;

        const progDetails = await getProgrammeDetailsAction(programmeId);
        let semesterId = "";
        let divisionId = "";
        if (progDetails.success && progDetails.data && progDetails.data.semesters?.length > 0) {
          const sem =
            progDetails.data.semesters.find((s) => s.semesterNumber === Number(std.semester)) ||
            progDetails.data.semesters[0];
          semesterId = sem.id;
          if (sem.divisions?.length > 0) {
            const div =
              sem.divisions.find((d) => d.name === std.division) || sem.divisions[0];
            divisionId = div.id;
          }
        }

        const cleanPrn = std.prn.trim().toUpperCase();
        const rollNumber = cleanPrn.startsWith("RPIHM-") ? cleanPrn : `RPIHM-${cleanPrn}`;

        const res = await createStudentAction({
          rollNumber,
          prn: cleanPrn,
          fullName: std.fullName.trim(),
          email: std.email.trim().toLowerCase(),
          phone: std.phone.trim(),
          dob: std.dateOfBirth ? new Date(std.dateOfBirth) : new Date("2006-05-15"),
          bloodGroup: std.bloodGroup || "B+",
          gender: "MALE",
          programmeId,
          semesterId,
          divisionId,
          academicYearId,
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

  // Filter logic
  const filteredStudents = useMemo(() => {
    return students.filter((std) => {
      const matchesSearch =
        searchQuery.trim() === "" ||
        std.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        std.prn.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (Boolean(std.rollNumber) && std.rollNumber!.toLowerCase().includes(searchQuery.toLowerCase())) ||
        std.programmeName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        std.email.toLowerCase().includes(searchQuery.toLowerCase());

      const selectedProgObj = programmes.find((p) => p.id === selectedProgramme);
      const matchesProgramme =
        selectedProgramme === "all" ||
        std.programmeId === selectedProgramme ||
        (Boolean(selectedProgObj) && (
          selectedProgObj!.name.toLowerCase() === std.programmeName.toLowerCase() ||
          false
        )) ||
        (selectedProgramme === "prog-ds" && (
          std.programmeName.toLowerCase().includes("data science") ||
          std.programmeId === "c010a20b-1eb1-4688-8cb4-ff807132142d"
        ));

      const matchesSemester =
        selectedSemester === "all" || String(std.semester) === selectedSemester;

      const matchesDivision =
        selectedDivision === "all" || std.divisionId === selectedDivision;

      const matchesStatus =
        selectedStatus === "all" || std.enrollmentStatus === selectedStatus;

      const matchesFee =
        selectedFee === "all" ||
        (selectedFee === "Paid" && std.feeStatus === "Paid") ||
        (selectedFee === "Partial" && std.feeStatus === "Partial") ||
        (selectedFee === "Pending" && std.feeStatus === "Pending") ||
        (selectedFee === "Not configured" && (!std.feeStatus || std.feeStatus === "Not configured"));

      return (
        matchesSearch &&
        matchesProgramme &&
        matchesSemester &&
        matchesDivision &&
        matchesStatus &&
        matchesFee
      );
    });
  }, [
    students,
    programmes,
    searchQuery,
    selectedProgramme,
    selectedSemester,
    selectedDivision,
    selectedStatus,
    selectedFee,
  ]);

  // Reset division filter when programme or semester changes, and load real divisions for selected programme
  useEffect(() => {
    setSelectedDivision("all");
  }, [selectedProgramme, selectedSemester]);

  useEffect(() => {
    if (selectedProgramme === "all") {
      setProgrammeSemesters([]);
      return;
    }
    let active = true;
    getProgrammeDetailsAction(selectedProgramme)
      .then((res) => {
        if (!active) return;
        if (res.success && res.data) {
          setProgrammeSemesters(res.data.semesters || []);
        } else {
          setProgrammeSemesters([]);
        }
      })
      .catch(() => {
        if (active) setProgrammeSemesters([]);
      });
    return () => {
      active = false;
    };
  }, [selectedProgramme]);

  const divisionFilterOptions = useMemo(() => {
    if (selectedProgramme !== "all") {
      const matchingSems =
        selectedSemester === "all"
          ? programmeSemesters
          : programmeSemesters.filter((s) => String(s.semesterNumber) === selectedSemester);
      const seen = new Map<string, string>();
      for (const sem of matchingSems) {
        for (const div of sem.divisions || []) {
          if (!seen.has(div.id)) {
            const label =
              selectedSemester === "all" ? `Sem ${sem.semesterNumber} • ${div.name}` : div.name;
            seen.set(div.id, label);
          }
        }
      }
      return Array.from(seen.entries()).map(([id, label]) => ({ id, label }));
    }

    const seen = new Map<string, string>();
    for (const std of students) {
      if (!std.divisionId || !std.division) continue;
      if (selectedSemester !== "all" && String(std.semester) !== selectedSemester) continue;
      if (!seen.has(std.divisionId)) {
        seen.set(std.divisionId, std.division);
      }
    }
    return Array.from(seen.entries()).map(([id, label]) => ({ id, label }));
  }, [selectedProgramme, selectedSemester, programmeSemesters, students]);

  // Statistics
  const stats = useMemo(() => {
    const total = students.length;
    const active = students.filter((s) => s.enrollmentStatus === "Active").length;
    const onLeave = students.filter((s) => s.enrollmentStatus === "On Leave").length;
    const anomalous = students.filter((s) => s.hasAnomaly).length;
    const clearedFees = students.filter((s) => s.feeStatus === "Paid").length;
    const pendingFees = students.filter((s) => s.feeStatus === "Pending" || s.feeStatus === "Partial").length;
    return { total, active, onLeave, anomalous, clearedFees, pendingFees };
  }, [students]);

  // Handlers for Database Mutations
  const handleAddStudent = async (record: StudentRecord) => {
    try {
      const ayRes = await getCurrentAcademicYearAction();
      const academicYearId = ayRes.success && ayRes.data ? ayRes.data.id : "";

      let targetProgId = record.programmeId;
      if (!targetProgId && programmes.length > 0) {
        targetProgId = programmes[0].id;
      }

      let semesterId = "";
      let divisionId = "";
      if (targetProgId) {
        const progRes = await getProgrammeDetailsAction(targetProgId);
        if (progRes.success && progRes.data && progRes.data.semesters?.length > 0) {
          const sem = progRes.data.semesters.find((s) => s.semesterNumber === Number(record.semester));
          if (!sem) {
            return {
              success: false,
              error: `Semester ${record.semester} is not offered in programme "${progRes.data.name}".`,
            };
          }
          semesterId = sem.id;
          const div = sem.divisions?.find((d) => d.name === record.division) || sem.divisions?.[0];
          if (!div) {
            return {
              success: false,
              error: `Division "${record.division}" is not configured for Semester ${sem.semesterNumber}.`,
            };
          }
          divisionId = div.id;
        }
      }

      if (!semesterId || !divisionId || !academicYearId) {
        const progList = await getProgrammesAction();
        if (progList.success && progList.data && progList.data.length > 0) {
          const fallbackProg = await getProgrammeDetailsAction(progList.data[0].id);
          if (fallbackProg.success && fallbackProg.data && fallbackProg.data.semesters?.length > 0) {
            const sem = fallbackProg.data.semesters[0];
            semesterId = sem.id;
            if (sem.divisions?.length > 0) {
              divisionId = sem.divisions[0].id;
            }
          }
        }
      }

      const cleanPrn = record.prn.trim().toUpperCase();
      const rollNumber = cleanPrn.startsWith("RPIHM-") ? cleanPrn : `RPIHM-${cleanPrn}`;

      const res = await createStudentAction({
        rollNumber,
        prn: cleanPrn,
        fullName: record.fullName.trim(),
        email: record.email.trim().toLowerCase(),
        phone: record.phone.trim(),
        dob: record.dateOfBirth ? new Date(record.dateOfBirth) : new Date("2006-05-15"),
        bloodGroup: record.bloodGroup || "B+",
        gender: "MALE",
        guardianName: record.guardianName,
        guardianRelationship: record.guardianRelationship,
        guardianPhone: record.guardianPhone,
        attendanceRate: record.attendanceRate,
        mentorFaculty: record.mentorFaculty,
        status: record.enrollmentStatus ? record.enrollmentStatus.toUpperCase() : "ACTIVE",
        programmeId: targetProgId,
        semesterId,
        divisionId,
        academicYearId,
      });

      if (!res.success) {
        return { success: false, error: res.error || "Permission denied or invalid student data." };
      }

      showToast(`Student dossier for "${record.fullName}" enrolled in database. Navigating to dossier...`);
      setFormModalOpen(false);

      const createdStudentId = res.data?.student?.id;
      if (createdStudentId) {
        router.push(`/modules/students/${createdStudentId}`);
        return { success: true };
      }

      await loadData();
      return { success: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to create student";
      return { success: false, error: msg };
    }
  };

  const handleEditStudent = async (record: StudentRecord) => {
    try {
      // Differentiate Identity-Only edits from Academic Placement transitions
      const original = formStudent;
      const placementChanged =
        !original ||
        original.programmeId !== record.programmeId ||
        Number(original.semester) !== Number(record.semester) ||
        original.division !== record.division;

      let targetProgId: string | undefined = undefined;
      let semesterId: string | undefined = undefined;
      let divisionId: string | undefined = undefined;

      if (placementChanged) {
        targetProgId = record.programmeId;
        if (!targetProgId && programmes.length > 0) {
          targetProgId = programmes[0].id;
        }

        if (targetProgId) {
          const progRes = await getProgrammeDetailsAction(targetProgId);
          if (progRes.success && progRes.data && progRes.data.semesters?.length > 0) {
            const sem = progRes.data.semesters.find((s) => s.semesterNumber === Number(record.semester));
            if (!sem) {
              return {
                success: false,
                error: `Semester ${record.semester} is not offered in programme "${progRes.data.name}".`,
              };
            }
            semesterId = sem.id;
            const div = sem.divisions?.find((d) => d.name === record.division) || sem.divisions?.[0];
            if (!div) {
              return {
                success: false,
                error: `Division "${record.division}" is not configured for Semester ${sem.semesterNumber}.`,
              };
            }
            divisionId = div.id;
          }
        }
      }

      const cleanPrn = record.prn.trim().toUpperCase();
      const rollNumber = cleanPrn.startsWith("RPIHM-") ? cleanPrn : `RPIHM-${cleanPrn}`;

      let dbStatus = "ACTIVE";
      if (record.enrollmentStatus === "On Leave") dbStatus = "ON_LEAVE";
      else if (record.enrollmentStatus === "Graduated") dbStatus = "GRADUATED";
      else if (record.enrollmentStatus === "Pending Verification") dbStatus = "PENDING_VERIFICATION";

      const res = await updateStudentAction(record.id, {
        fullName: record.fullName.trim(),
        prn: cleanPrn,
        rollNumber,
        phone: record.phone.trim(),
        email: record.email.trim().toLowerCase(),
        bloodGroup: record.bloodGroup,
        dob: record.dateOfBirth ? new Date(record.dateOfBirth) : undefined,
        status: dbStatus,
        guardianName: record.guardianName,
        guardianRelationship: record.guardianRelationship,
        guardianPhone: record.guardianPhone,
        attendanceRate: record.attendanceRate,
        mentorFaculty: record.mentorFaculty,
        programmeId: placementChanged ? targetProgId : undefined,
        semesterId: placementChanged ? semesterId : undefined,
        divisionId: placementChanged ? divisionId : undefined,
      });

      if (!res.success || !res.data) {
        return { success: false, error: res.error || "Permission denied or record update failed." };
      }

      const updatedRecord = mapStudentDbToRecord(res.data);

      // Immediate UI update
      setStudents((prev) =>
        prev.map((s) => (s.id === updatedRecord.id || s.prn === updatedRecord.prn ? updatedRecord : s))
      );

      // Immediate dossier update if currently viewed
      setDetailStudent((curr) =>
        curr && (curr.id === updatedRecord.id || curr.prn === updatedRecord.prn) ? updatedRecord : curr
      );

      // Check whether record is visible under active search/filters
      const matchesSearch =
        searchQuery.trim() === "" ||
        updatedRecord.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        updatedRecord.prn.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (Boolean(updatedRecord.rollNumber) && updatedRecord.rollNumber!.toLowerCase().includes(searchQuery.toLowerCase())) ||
        updatedRecord.programmeName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        updatedRecord.email.toLowerCase().includes(searchQuery.toLowerCase());
      const selectedProgObj = programmes.find((p) => p.id === selectedProgramme);
      const matchesProg =
        selectedProgramme === "all" ||
        updatedRecord.programmeId === selectedProgramme ||
        (Boolean(selectedProgObj) && (
          selectedProgObj!.name.toLowerCase() === updatedRecord.programmeName.toLowerCase() ||
          false
        )) ||
        (selectedProgramme === "prog-ds" && (
          updatedRecord.programmeName.toLowerCase().includes("data science") ||
          updatedRecord.programmeId === "c010a20b-1eb1-4688-8cb4-ff807132142d"
        ));
      const matchesSem = selectedSemester === "all" || String(updatedRecord.semester) === selectedSemester;
      const matchesSt = selectedStatus === "all" || updatedRecord.enrollmentStatus === selectedStatus;
      const matchesF = selectedFee === "all" || updatedRecord.feeStatus === selectedFee;

      if (!matchesSearch || !matchesProg || !matchesSem || !matchesSt || !matchesF) {
        showToast(`Student record for "${record.fullName}" updated in database. (Note: Record hidden by active filters).`);
      } else {
        showToast(`Student record for "${record.fullName}" updated successfully in database.`);
      }

      setFormModalOpen(false);
      setFormStudent(null);
      loadData(); // Sync background
      return { success: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to update student";
      return { success: false, error: msg };
    }
  };

  const handleDeleteStudent = async (id: string) => {

    try {
      const target = students.find((s) => s.id === id);
      const res = await deleteStudentAction(id);
      if (!res.success) {
        showToast("Error removing student: " + (res.error || "Permission denied"));
        return;
      }

      showToast(`Record for "${target?.fullName || id}" removed from database.`);
      setDeleteStudent(null);
      await loadData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to delete student";
      showToast("Error: " + msg);
    } finally {

    }
  };

  const clearFilters = () => {
    setSearchQuery("");
    setSelectedProgramme("all");
    setSelectedSemester("all");
    setSelectedDivision("all");
    setSelectedStatus("all");
    setSelectedFee("all");
  };

  const isFilterActive =
    searchQuery.trim() !== "" ||
    selectedProgramme !== "all" ||
    selectedSemester !== "all" ||
    selectedDivision !== "all" ||
    selectedStatus !== "all" ||
    selectedFee !== "all";

  const handleExportCSV = () => {
    const csvContent = buildCsvDocument(
      ["PRN", "Roll No", "Full Name", "Email", "Programme", "Semester", "Division", "Status", "Fee Status"],
      filteredStudents.map((s) => [
        s.prn,
        s.rollNumber,
        s.fullName,
        s.email,
        s.programmeName,
        `Sem ${s.semester}`,
        s.division,
        s.enrollmentStatus,
        s.feeStatus,
      ])
    );
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `CampusOS_Students_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const getStatusBadge = (status: StudentStatus) => {
    switch (status) {
      case "Active":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "On Leave":
        return "bg-amber-50 text-amber-700 border-amber-200";
      case "Graduated":
        return "bg-blue-50 text-[#1657D9] border-blue-200";
      default:
        return "bg-purple-50 text-purple-700 border-purple-200";
    }
  };

  const getFeeBadge = (status: FeeStatus) => {
    switch (status) {
      case "Paid":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "Partial":
        return "bg-amber-50 text-amber-700 border-amber-200";
      default:
        return "bg-red-50 text-[#D92534] border-red-200";
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center space-x-2.5 px-4 py-3 bg-[#0B1528] text-white rounded-xl shadow-2xl border border-blue-400/30 text-xs animate-in fade-in slide-in-from-bottom-3 duration-200">
          <Icon name="check" className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Breadcrumb Navigation */}
      <nav aria-label="Breadcrumb" className="flex items-center space-x-2 text-xs text-slate-500">
        <Link
          href="/"
          className="hover:text-[#1657D9] flex items-center space-x-1 font-medium transition-colors"
        >
          <Icon name="arrow-left" className="h-3.5 w-3.5" />
          <span>Dashboard</span>
        </Link>
        <span>/</span>
        <span className="text-slate-400">Modules</span>
        <span>/</span>
        <span className="font-bold text-slate-900">
          Students & Admissions
        </span>
      </nav>

      {/* Header Banner */}
      <AnimatedReveal delay={0}>
        <div className="relative overflow-hidden rounded-2xl border border-slate-200/90 shadow-xs group bg-[#071322]">
          {/* Full-box background camouflage image with smooth cursor hover zoom */}
          <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
            <Image
              src="/images/campus-illuminated-sign.png"
              alt="R. P. Institute of Hospitality & Management Campus Signage"
              fill
              sizes="100vw"
              className="object-cover object-right opacity-80 transition-transform duration-700 ease-out group-hover:scale-108"
              priority
            />
            {/* Frosted white camouflage overlay */}
            <div className="absolute inset-0 bg-gradient-to-r from-white via-white/95 to-white/70 z-10 backdrop-blur-[1.5px]"></div>
          </div>

          <div className="relative z-10 p-6 sm:p-8">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start space-x-4">
                <div className="p-3.5 rounded-2xl bg-blue-50 text-[#1657D9] border border-blue-100 shrink-0">
                  <Icon name="users" className="h-8 w-8" />
                </div>
                <div>
                  <div className="flex items-center space-x-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#1657D9]">
                      Student Affairs & Registrar Office
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Live SQLite Database • AY 2026 – 27
                    </span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 font-serif mt-1">
                    Student Management Register
                  </h1>
                  <p className="text-sm text-slate-600 mt-1 max-w-2xl leading-relaxed">
                    Student master database, enrollment dossiers, and academic records across technology and hospitality disciplines.
                  </p>
                </div>
              </div>

              <div className="shrink-0 flex items-center space-x-2.5">
                {prototypeRecords.length > 0 && (
                  <TactileButton
                    variant="glass"
                    size="sm"
                    onClick={() => setReconcileModalOpen(true)}
                    title="Inspect and reconcile uncommitted prototype student records"
                  >
                    <Icon name="archive-box" className="h-4 w-4 text-amber-600" />
                    <span>Data Tools</span>
                    <span className="px-1.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                      {prototypeRecords.length}
                    </span>
                  </TactileButton>
                )}
                {canWrite && (
                  <>
                    <TactileButton
                      variant="secondary"
                      size="md"
                      onClick={() => setCohortModalOpen(true)}
                    >
                      <Icon name="arrow-path" className="h-4 w-4 text-[#1657D9]" />
                      <span>Cohort Progression</span>
                    </TactileButton>
                    <TactileButton
                      variant="primary"
                      size="md"
                      onClick={() => {
                        setFormMode("add");
                        setFormStudent(null);
                        setFormModalOpen(true);
                      }}
                    >
                      <Icon name="plus" className="h-4 w-4" />
                      <span>Enroll New Student</span>
                    </TactileButton>
                  </>
                )}
              </div>
            </div>

            {/* Quick Metrics Strip (Selective Frosted Glass over Campus Header) */}
            <div className="mt-6 pt-4 border-t border-slate-200/80 grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              <GlassSurface intensity="strong" refraction={false} fallbackMode="frosted" radius={12} className="p-3.5">
                <div className="text-[12px] text-slate-600 font-semibold">
                  Registered Students
                </div>
                <div className="text-2xl font-extrabold text-[#0F172A] mt-0.5 rpihm-tabular">
                  {stats.total}
                </div>
              </GlassSurface>
              <GlassSurface intensity="strong" refraction={false} fallbackMode="frosted" radius={12} className="p-3.5">
                <div className="text-[12px] text-slate-600 font-semibold">
                  Active in Classrooms
                </div>
                <div className="text-2xl font-extrabold text-emerald-700 mt-0.5 rpihm-tabular">
                  {stats.active}
                </div>
              </GlassSurface>
              <GlassSurface intensity="strong" refraction={false} fallbackMode="frosted" radius={12} className="p-3.5">
                <div className="text-[12px] text-slate-600 font-semibold">
                  On Leave / Training
                </div>
                <div className="text-2xl font-extrabold text-amber-700 mt-0.5 rpihm-tabular">
                  {stats.onLeave}
                </div>
              </GlassSurface>
              <GlassSurface intensity="strong" refraction={false} fallbackMode="frosted" radius={12} className="p-3.5">
                <div className="text-[12px] text-slate-600 font-semibold">
                  Fee Clearance
                </div>
                <div className="text-2xl font-extrabold text-slate-900 mt-0.5 rpihm-tabular">
                  {stats.clearedFees} <span className="text-[13px] font-medium text-slate-500">/ {stats.total}</span>
                </div>
                <div className="text-[12px] text-slate-500 mt-0.5">
                  {stats.pendingFees > 0 ? `${stats.pendingFees} with pending dues` : "Live Ledger Sync"}
                </div>
              </GlassSurface>
            </div>
          </div>
        </div>
      </AnimatedReveal>

      {/* Workspace Mode Tabs: Student Directory | Admissions Funnel */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("directory")}
          className={`rounded-full px-4 py-2 text-xs font-semibold border transition-colors cursor-pointer ${
            activeTab === "directory"
              ? "bg-[#0F2447] text-white border-[#0F2447]"
              : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
          }`}
        >
          Student Directory ({students.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("admissions")}
          className={`rounded-full px-4 py-2 text-xs font-semibold border transition-colors cursor-pointer ${
            activeTab === "admissions"
              ? "bg-[#0F2447] text-white border-[#0F2447]"
              : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
          }`}
        >
          Admissions Funnel
        </button>
      </div>

      {activeTab === "admissions" ? (
        <AdmissionsFunnelPanel />
      ) : (
        <>



      {/* Server Connection Error Alert */}
      {serverError && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 shadow-2xs flex items-center justify-between gap-3 text-red-900">
          <div className="flex items-center space-x-3 text-xs">
            <Icon name="exclamation-circle" className="h-5 w-5 text-red-600 shrink-0" />
            <div>
              <span className="font-bold">Database Connection Warning: </span>
              <span>{serverError}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="px-3 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Main Student Register Console (Solid & Readable Surface) */}
      <div className="rpihm-card-tactile overflow-hidden">
        {/* Controls Bar: Recessed Search, 5-Column Filters & Tactile Actions */}
        <div className="p-4 sm:p-5 border-b border-slate-200/80 bg-slate-50/70 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Institutional Module Search Input */}
            <ModuleSearchInput
              id="student-search-input"
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search students by name, PRN, roll number, programme, email..."
              ariaLabel="Search students by name, PRN, roll number, programme, or email"
              className="flex-1 max-w-xl"
            />

            {/* Quick Actions */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isFilterActive && (
                <TactileButton
                  variant="secondary"
                  size="sm"
                  onClick={clearFilters}
                  className="text-[#1657D9] border-blue-200"
                >
                  <Icon name="x-mark" className="h-3.5 w-3.5" />
                  <span>Clear Filters</span>
                </TactileButton>
              )}

              <TactileButton
                variant="secondary"
                size="sm"
                onClick={loadData}
                disabled={isLoading}
                title="Refresh records from database"
              >
                <Icon name="arrow-path" className={`h-3.5 w-3.5 ${isLoading ? "animate-spin text-[#1657D9]" : ""}`} />
                <span>Refresh Live Records</span>
              </TactileButton>
            </div>
          </div>

          {/* Filter Dropdowns Grid (5 filters aligned cleanly in one row on desktop) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
            <div>
              <label htmlFor="student-programme-filter" className="text-[12px] font-semibold text-slate-600 block mb-1">
                Programme
              </label>
              <select
                id="student-programme-filter"
                value={selectedProgramme}
                onChange={(e) => setSelectedProgramme(e.target.value)}
                className="w-full px-3 py-2 min-h-[38px] text-[13px] rounded-xl bg-white border border-slate-200 text-slate-800 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#1657D9]/25 focus:border-[#1657D9] cursor-pointer"
              >
                <option value="all">All Programmes</option>
                {programmes && programmes.length > 0
                  ? programmes.map((prog) => (
                    <option key={prog.id} value={prog.id}>
                      {prog.code} ({prog.name.length > 24 ? `${prog.name.slice(0, 24)}...` : prog.name})
                    </option>
                  ))
                  : ACADEMIC_PROGRAMMES.map((prog) => (
                    <option key={prog.id} value={prog.id}>
                      {prog.code} ({prog.name.length > 24 ? `${prog.name.slice(0, 24)}...` : prog.name})
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label htmlFor="student-semester-filter" className="text-[12px] font-semibold text-slate-600 block mb-1">
                Semester
              </label>
              <select
                id="student-semester-filter"
                value={selectedSemester}
                onChange={(e) => setSelectedSemester(e.target.value)}
                className="w-full px-3 py-2 min-h-[38px] text-[13px] rounded-xl bg-white border border-slate-200 text-slate-800 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#1657D9]/25 focus:border-[#1657D9] cursor-pointer"
              >
                <option value="all">All Semesters</option>
                <option value="1">Semester 1 (FY)</option>
                <option value="2">Semester 2 (FY)</option>
                <option value="3">Semester 3 (SY)</option>
                <option value="4">Semester 4 (SY)</option>
                <option value="5">Semester 5 (TY)</option>
                <option value="6">Semester 6 (TY)</option>
              </select>
            </div>

            <div>
              <label htmlFor="student-division-filter" className="text-[12px] font-semibold text-slate-600 block mb-1">
                Division
              </label>
              <select
                id="student-division-filter"
                value={selectedDivision}
                onChange={(e) => setSelectedDivision(e.target.value)}
                className="w-full px-3 py-2 min-h-[38px] text-[13px] rounded-xl bg-white border border-slate-200 text-slate-800 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#1657D9]/25 focus:border-[#1657D9] cursor-pointer"
              >
                <option value="all">All Divisions</option>
                {divisionFilterOptions.map((div) => (
                  <option key={div.id} value={div.id}>
                    {div.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="student-status-filter" className="text-[12px] font-semibold text-slate-600 block mb-1">
                Enrolment Status
              </label>
              <select
                id="student-status-filter"
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="w-full px-3 py-2 min-h-[38px] text-[13px] rounded-xl bg-white border border-slate-200 text-slate-800 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#1657D9]/25 focus:border-[#1657D9] cursor-pointer"
              >
                <option value="all">All Statuses</option>
                <option value="Active">Active</option>
                <option value="On Leave">On Leave</option>
                <option value="Pending Verification">Pending Verification</option>
                <option value="Graduated">Graduated</option>
              </select>
            </div>

            <div>
              <label htmlFor="student-fee-filter" className="text-[12px] font-semibold text-slate-600 block mb-1">
                Fee Ledger
              </label>
              <select
                id="student-fee-filter"
                value={selectedFee}
                onChange={(e) => setSelectedFee(e.target.value)}
                className="w-full px-3 py-2 min-h-[38px] text-[13px] rounded-xl bg-white border border-slate-200 text-slate-800 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#1657D9]/25 focus:border-[#1657D9] cursor-pointer"
              >
                <option value="all">All Fee Statuses</option>
                <option value="Paid">Cleared (Paid)</option>
                <option value="Partial">Partially Paid</option>
                <option value="Pending">Pending Dues</option>
                <option value="Not configured">Not Invoiced</option>
              </select>
            </div>
          </div>
        </div>

        {/* Results Counter Strip */}
        <div className="px-5 py-3 bg-slate-50/90 border-b border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-[13px] text-slate-600">
          <div className="flex items-center gap-2 flex-wrap">
            <span>
              Showing <strong className="text-slate-900 rpihm-tabular">{filteredStudents.length}</strong> of{" "}
              <strong className="text-slate-900 rpihm-tabular">{students.length}</strong>
              {totalExpectedStudents !== null && totalExpectedStudents > students.length
                ? ` (${totalExpectedStudents} total)`
                : ""}{" "}
              students in register
            </span>
            {isLoadingMore && (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-blue-50 text-[#1657D9] border border-blue-200 text-[12px] font-medium">
                <Icon name="arrow-path" className="h-3 w-3 animate-spin" />
                Loading remaining records…
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <TactileButton variant="secondary" size="sm" onClick={handleExportCSV}>
              Export CSV
            </TactileButton>
          </div>
        </div>

        {/* Single Responsive Representation: Desktop Table (>=768px) */}
        {isDesktopView && (
          <div className="rpihm-table-wrap">
            <table className="w-full text-left text-[14px]">
              <thead className="bg-slate-50/95 text-slate-600 font-semibold uppercase tracking-wider text-[12px] border-b border-slate-200">
                <tr>
                  <th className="py-3.5 px-4">PRN / Roll No</th>
                  <th className="py-3.5 px-4">Student Dossier</th>
                  <th className="py-3.5 px-4">Programme & Cohort</th>
                  <th className="py-3.5 px-4">Attendance</th>
                  <th className="py-3.5 px-4">Fee Ledger</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700 bg-white">
                {filteredStudents.map((std) => (
                  <tr key={std.id} className="hover:bg-slate-50/90 transition-colors group">
                    <td className="py-3.5 px-4 font-mono font-bold text-[13px] text-[#1657D9] rpihm-tabular">
                      <Link href={`/modules/students/${std.id}`} className="hover:underline" title="Open 360° Student Dossier">
                        {std.prn}
                      </Link>
                      {std.rollNumber && std.rollNumber !== std.prn && (
                        <div className="font-mono font-normal text-[12px] text-slate-500 mt-0.5">
                          {std.rollNumber}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center space-x-3">
                        <Link
                          href={`/modules/students/${std.id}`}
                          className="shrink-0"
                          title="Open 360° Student Dossier"
                        >
                          <IdentityPhoto fullName={std.fullName} photoUrl={std.photoUrl} status={std.photoStatus} identityKind="students" identityId={std.id} size="md" />
                        </Link>
                        <div>
                          <Link
                            href={`/modules/students/${std.id}`}
                            className="font-bold text-[14px] text-slate-900 group-hover:text-[#1657D9] transition-colors hover:underline block"
                          >
                            {std.fullName}
                          </Link>
                          <div className="text-[12px] text-slate-500">{std.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-[14px] text-slate-800">{std.programmeName}</div>
                      <div className="text-[12px] text-slate-500">
                        Semester {std.semester} • {std.yearGroup} ({std.division})
                      </div>
                    </td>
                    <td className="py-3.5 px-4 rpihm-tabular">
                      <div className="flex items-center space-x-2">
                        <span
                          className={`font-semibold text-[13px] ${std.attendanceRate >= 85
                            ? "text-emerald-700"
                            : std.attendanceRate >= 75
                              ? "text-amber-700"
                              : "text-[#D92534]"
                            }`}
                        >
                          {std.attendanceRate}%
                        </span>
                        <div className="w-16 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${std.attendanceRate >= 85
                              ? "bg-emerald-500"
                              : std.attendanceRate >= 75
                                ? "bg-amber-500"
                                : "bg-[#D92534]"
                              }`}
                            style={{ width: `${std.attendanceRate}%` }}
                          ></div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <button
                        type="button"
                        onClick={() => setDetailStudent(std)}
                        className={`text-[12px] font-semibold px-2.5 py-0.5 rounded-full border cursor-pointer hover:opacity-85 transition-opacity ${std.feeStatus === "Paid"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : std.feeStatus === "Partial"
                            ? "bg-amber-50 text-amber-700 border-amber-200"
                            : std.feeStatus === "Pending"
                              ? "bg-rose-50 text-rose-700 border-rose-200"
                              : "bg-slate-100 text-slate-700 border-slate-200"
                          }`}
                        title="Inspect Financial Ledger in Quick Modal"
                      >
                        {std.feeStatus === "Paid"
                          ? "Paid"
                          : std.feeStatus === "Partial"
                            ? "Partially paid"
                            : std.feeStatus === "Pending"
                              ? "Payment pending"
                              : "Not Invoiced"}
                      </button>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`text-[12px] font-semibold px-2.5 py-0.5 rounded-full border ${getStatusBadge(
                          std.enrollmentStatus
                        )}`}
                      >
                        {std.enrollmentStatus}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end space-x-1.5">
                        <Link
                          href={`/modules/students/${std.id}`}
                          className="p-2 rounded-lg text-[#1657D9] hover:bg-blue-50 transition-colors"
                          title="Open Full 360° Dossier"
                          aria-label={`Open dossier for ${std.fullName}`}
                        >
                          <Icon name="eye" className="h-4 w-4" />
                        </Link>
                        <a
                          href={`/modules/finance?studentId=${std.id}`}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer"
                          title="Collect Fee / Open Cashier POS"
                        >
                          <Icon name="credit-card" className="h-4 w-4" />
                        </a>

                        {canWrite && (
                          <button
                            type="button"
                            onClick={() => {
                              setFormMode("edit");
                              setFormStudent(std);
                              setFormModalOpen(true);
                            }}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                            title="Edit Record"
                          >
                            <Icon name="pencil" className="h-4 w-4" />
                          </button>
                        )}
                        {canDelete ? (
                          <button
                            type="button"
                            onClick={() => setDeleteStudent(std)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-[#D92534] hover:bg-red-50 transition-colors cursor-pointer"
                            title="Delete Record"
                          >
                            <Icon name="trash" className="h-4 w-4" />
                          </button>
                        ) : userRole === "ACADEMIC_ADMIN" ? (
                          <button
                            type="button"
                            onClick={() => setRequestDeleteStudent(std)}
                            className="p-1.5 rounded-lg text-amber-600 hover:text-amber-700 hover:bg-amber-50 transition-colors cursor-pointer"
                            title="Request Deletion (Principal Approval Required)"
                          >
                            <Icon name="shield-check" className="h-4 w-4" />
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Single Responsive Representation: Mobile Cards (<768px) */}
        {!isDesktopView && (
          <div className="divide-y divide-slate-100 bg-white">
            {filteredStudents.map((std) => (
              <div key={std.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <IdentityPhoto fullName={std.fullName} photoUrl={std.photoUrl} status={std.photoStatus} identityKind="students" identityId={std.id} size="md" />
                  <div className="min-w-0">
                    <span className="font-mono text-[12px] font-bold text-[#1657D9] bg-blue-50 px-2 py-0.5 rounded border border-blue-100 rpihm-tabular">
                      {std.prn}
                    </span>
                    <h3 className="text-[15px] font-bold text-slate-900 mt-1 truncate">{std.fullName}</h3>
                    <p className="text-[13px] text-slate-600 truncate">{std.programmeName}</p>
                  </div>
                  <span
                    className={`text-[12px] font-semibold px-2.5 py-0.5 rounded-full border shrink-0 ${getStatusBadge(
                      std.enrollmentStatus
                    )}`}
                  >
                    {std.enrollmentStatus}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-[13px] bg-slate-50 p-3 rounded-xl border border-slate-200/70">
                  <div>
                    <span className="text-[12px] text-slate-500 block">Semester & Div</span>
                    <span className="font-semibold text-slate-800">
                      Sem {std.semester} • {std.yearGroup} ({std.division})
                    </span>
                  </div>
                  <div>
                    <span className="text-[12px] text-slate-500 block">Attendance</span>
                    <span
                      className={`font-semibold rpihm-tabular ${std.attendanceRate >= 85
                        ? "text-emerald-700"
                        : std.attendanceRate >= 75
                          ? "text-amber-700"
                          : "text-[#D92534]"
                        }`}
                    >
                      {std.attendanceRate}%
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className={`text-[12px] font-medium px-2.5 py-0.5 rounded-full border ${std.feeStatus === "Paid"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : std.feeStatus === "Partial"
                      ? "bg-amber-50 text-amber-700 border-amber-200"
                      : std.feeStatus === "Pending"
                        ? "bg-rose-50 text-rose-700 border-rose-200"
                        : "bg-slate-100 text-slate-700 border-slate-200"
                    }`}>
                    Fee: {std.feeStatus === "Paid" ? "Cleared" : std.feeStatus === "Partial" ? "Partial" : std.feeStatus === "Pending" ? "Pending" : "Not Invoiced"}
                  </span>

                  <div className="flex items-center space-x-2">
                    <Link
                      href={`/modules/students/${std.id}`}
                      className="rpihm-btn rpihm-btn-secondary px-3 py-1.5 min-h-[36px] text-[13px] text-[#1657D9]"
                    >
                      Dossier
                    </Link>
                    {canWrite && (
                      <TactileButton
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setFormMode("edit");
                          setFormStudent(std);
                          setFormModalOpen(true);
                        }}
                      >
                        Edit
                      </TactileButton>
                    )}
                    {canDelete ? (
                      <button
                        type="button"
                        onClick={() => setDeleteStudent(std)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-[#D92534] cursor-pointer"
                        title="Delete Record"
                      >
                        <Icon name="trash" className="h-4 w-4" />
                      </button>
                    ) : userRole === "ACADEMIC_ADMIN" ? (
                      <button
                        type="button"
                        onClick={() => setRequestDeleteStudent(std)}
                        className="p-1.5 rounded-lg text-amber-600 hover:text-amber-700 cursor-pointer"
                        title="Request Deletion (Principal Approval Required)"
                      >
                        <Icon name="shield-check" className="h-4 w-4" />
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Empty / No Results States */}
        {filteredStudents.length === 0 && (
          <div className="p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#1657D9] flex items-center justify-center mx-auto border border-blue-100">
              <Icon name="search" className="h-6 w-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-800">No Student Records Found</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
              {students.length === 0
                ? "The student register is currently empty. You can restore the sample demonstration records or enroll a new student."
                : `No student records match the active search query "${searchQuery}" and applied filters.`}
            </p>
            <div className="flex items-center justify-center space-x-2 pt-2">
              {isFilterActive && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="px-4 py-2 text-xs font-semibold text-[#1657D9] bg-blue-50 hover:bg-blue-100 rounded-xl transition-all border border-blue-200 cursor-pointer"
                >
                  Clear All Filters
                </button>
              )}
              {students.length === 0 && (
                <button
                  type="button"
                  onClick={loadData}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#1657D9] hover:bg-[#1248B8] rounded-xl transition-all cursor-pointer shadow-xs"
                >
                  Reload Database Records
                </button>
              )}
            </div>
          </div>
        )}
      </div>
        </>
      )}

      {/* Modals */}
      <StudentDetailModal
        student={detailStudent}
        isOpen={!!detailStudent}
        onClose={() => setDetailStudent(null)}
        onEdit={(std) => {
          setFormMode("edit");
          setFormStudent(std);
          setFormModalOpen(true);
        }}
      />

      <StudentFormModal
        key={formStudent?.id || formStudent?.prn || (formModalOpen ? "add" : "none")}
        isOpen={formModalOpen}
        mode={formMode}
        initialData={formStudent}
        programmes={programmes}
        onClose={() => {
          setFormModalOpen(false);
          setFormStudent(null);
        }}
        onSave={async (record) => {
          if (formMode === "add") {
            return await handleAddStudent(record);
          } else {
            return await handleEditStudent(record);
          }
        }}
      />

      <DeleteConfirmModal
        student={deleteStudent}
        isOpen={!!deleteStudent}
        onClose={() => setDeleteStudent(null)}
        onConfirm={handleDeleteStudent}
      />

      <DeletionRequestModal
        isOpen={!!requestDeleteStudent}
        onClose={() => setRequestDeleteStudent(null)}
        entityType="STUDENT"
        targetRecordId={requestDeleteStudent?.id || ""}
        targetRecordSummary={
          requestDeleteStudent
            ? `${requestDeleteStudent.fullName} (PRN: ${requestDeleteStudent.prn || "N/A"})`
            : undefined
        }
        onSubmitted={() => {
          showToast("Deletion request submitted for Principal review.");
        }}
      />

      {/* Prototype Data Reconciliation Modal */}
      <PrototypeReconciliationModal
        isOpen={reconcileModalOpen}
        entityName="Student"
        storageKey={STORAGE_KEY}
        items={reconciliationItems}
        onClose={() => setReconcileModalOpen(false)}
        onImport={handleReconcileImport}
        onPruneDuplicates={handlePruneDuplicates}
      />

      {/* Cohort Progression Modal */}
      <CohortProgressionModal
        isOpen={cohortModalOpen}
        programmes={programmes}
        onClose={() => setCohortModalOpen(false)}
        onSuccess={(summary) => {
          showToast(summary);
          loadData();
        }}
      />
    </div>
  );
};
