"use client";

import React, { useState, useEffect, useTransition, useMemo } from "react";
import Link from "next/link";
import { Icon } from "@/components/common/Icon";
import { ModuleSearchInput } from "@/components/common/ui";
import { TactileButton } from "@/components/ui/tactile";
import { GlassSurface } from "@/components/ui/glass";
import { useAcademicYear } from "@/components/layout/AcademicYearContext";
import {
  getExamSessionsAction,
  createExamSessionAction,
  createAssessmentComponentAction,
  getComponentsForSessionAction,
  getExamRosterForComponentAction,
  recordStudentMarksAction,
  calculateSessionResultsAction,
  publishSessionResultsAction,
  getStudentResultSummariesAction,
  amendPublishedMarkAction,
  getAdministrativeSubmissionsOverviewAction,
  getDivisionRosterAction,
  moderateDivisionMarksAction,
  approveDivisionBatchAction,
  reopenDivisionBatchAction,
  validateSessionCompilationReadinessAction,
  compileSessionResultsAction,
  approveSessionResultsAction,
  getActiveOfficialExamPolicyAction,
} from "@/lib/actions/examinations";
import { getCurrentUserAction } from "@/lib/actions/auth";
import { getAcademicYearsAction, getSubjectsAction, getSemestersAction, getProgrammesAction } from "@/lib/actions/academics";
import {
  AdministrativeDivisionSubmissionDTO,
  AdministrativeOverviewStatsDTO,
  DivisionRosterItem,
  DivisionSubmissionDetails,
} from "@/lib/dal/assessmentDivisionRepository";
import {
  ResultCompilationPolicy,
  DEFAULT_COMPILATION_POLICY,
  SessionCompilationReadinessDTO,
} from "@/lib/services/resultCompilationService";

type TabType = "overview" | "submissions" | "moderation" | "sessions" | "marks" | "gradecards";

interface AcademicYearOption {
  id: string;
  yearName?: string;
  name?: string;
  code?: string;
  isCurrent?: boolean;
  [key: string]: unknown;
}

interface ProgrammeOption {
  id: string;
  name: string;
  code: string;
}

interface SemesterOption {
  id: string;
  name?: string;
  semesterNumber?: number;
  termType?: string;
  programmeId?: string;
  programme?: { id?: string; code?: string; name?: string;[key: string]: unknown };
  academicYearId?: string;
  divisions?: { id: string; name: string }[];
  [key: string]: unknown;
}

interface SubjectOption {
  id: string;
  name?: string;
  title?: string;
  code?: string;
  credits?: number;
  semesterId?: string;
  semester?: { id?: string; programmeId?: string;[key: string]: unknown };
  teachingAssignments?: { staff?: { fullName?: string;[key: string]: unknown };[key: string]: unknown }[];
  [key: string]: unknown;
}

interface ExamSessionOption {
  id: string;
  name: string;
  sessionCode: string;
  sessionType: string;
  status: string;
  startDate?: string | Date;
  endDate?: string | Date;
  academicYear?: { name?: string; yearName?: string;[key: string]: unknown };
  _count?: { assessmentComponents?: number; resultSummaries?: number;[key: string]: unknown };
  [key: string]: unknown;
}

interface ComponentOption {
  id: string;
  name: string;
  componentType: string;
  maxMarks: number;
  weightagePercentage: number;
  passingMarks?: number | null;
  minPassingMarks?: number | null;
  examSessionId?: string;
  subjectId?: string;
  subject?: SubjectOption;
  _count?: { studentEntries?: number; markEntries?: number;[key: string]: unknown };
  [key: string]: unknown;
}

interface RosterCandidateItem {
  entryId?: string;
  studentId: string;
  rollNumber: string;
  studentName?: string;
  fullName?: string;
  prn?: string;
  divisionName?: string;
  enrolmentId: string;
  marksObtained: number | null;
  moderatedMarks?: number | null;
  moderatedBy?: string | { fullName?: string;[key: string]: unknown };
  entryStatus: string;
  remarks: string;
  isPassed?: boolean | null;
  [key: string]: unknown;
}

interface SubjectResultOption {
  id: string;
  subjectId?: string;
  subject?: { code?: string; title?: string; name?: string;[key: string]: unknown };
  subjectName?: string;
  subjectCode?: string;
  credits?: number;
  totalMarksObtained?: number | null;
  totalMaxMarks?: number;
  marksObtained?: number;
  maxMarks?: number;
  letterGrade?: string;
  grade?: string;
  gradePoint?: number;
  status?: string;
  resultStatus?: string;
  isPassed?: boolean;
  [key: string]: unknown;
}

interface StudentSummaryOption {
  id?: string;
  studentId: string;
  student?: { name?: string; prn?: string; rollNumber?: string; fullName?: string;[key: string]: unknown };
  semester?: { semesterNumber?: number; programme?: { code?: string; name?: string;[key: string]: unknown };[key: string]: unknown };
  examSession?: { name?: string; sessionCode?: string;[key: string]: unknown };
  studentName?: string;
  fullName?: string;
  rollNumber?: string;
  totalMarksObtained: number;
  totalMaxMarks: number;
  percentage: number;
  sgpa?: number | null;
  letterGrade?: string;
  resultStatus: string;
  isPublished?: boolean;
  publishedBy?: { fullName?: string;[key: string]: unknown };
  subjectResults?: SubjectResultOption[];
  [key: string]: unknown;
}

export const ExaminationsView: React.FC = () => {
  const { selectedYearCode } = useAcademicYear();
  const [activeTab, setActiveTab] = useState<TabType>("overview");
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  // Reference data
  const [academicYears, setAcademicYears] = useState<AcademicYearOption[]>([]);
  const [programmes, setProgrammes] = useState<ProgrammeOption[]>([]);
  const [semesters, setSemesters] = useState<SemesterOption[]>([]);
  const [subjects, setSubjects] = useState<SubjectOption[]>([]);
  const [examSessions, setExamSessions] = useState<ExamSessionOption[]>([]);

  // =========================================================================
  // MILESTONE 2C PHASE 3: ADMINISTRATIVE & DIVISION MODERATION STATE
  // =========================================================================
  const [adminStats, setAdminStats] = useState<AdministrativeOverviewStatsDTO | null>(null);
  const [adminSubmissions, setAdminSubmissions] = useState<AdministrativeDivisionSubmissionDTO[]>([]);
  const [isLoadingOverview, setIsLoadingOverview] = useState<boolean>(false);

  // Filters for Division Submissions table
  const [filterSessionId, setFilterSessionId] = useState<string>("");
  const [filterProgrammeId, setFilterProgrammeId] = useState<string>("");
  const [filterSemesterId, setFilterSemesterId] = useState<string>("");
  const [filterSubjectId, setFilterSubjectId] = useState<string>("");
  const [filterDivisionId, setFilterDivisionId] = useState<string>("");
  const [filterStatus, setFilterStatus] = useState<string>("ALL");
  const [tableSearchQuery, setTableSearchQuery] = useState<string>("");

  // Active Moderation Workspace State
  const [selectedSubmission, setSelectedSubmission] = useState<AdministrativeDivisionSubmissionDTO | null>(null);
  const [moderationRoster, setModerationRoster] = useState<DivisionRosterItem[]>([]);
  const [moderationComponent, setModerationComponent] = useState<ComponentOption | null>(null);
  const [moderationDivision, setModerationDivision] = useState<{ id: string; name: string } | null>(null);
  const [moderationSubmissionDetails, setModerationSubmissionDetails] = useState<DivisionSubmissionDetails | null>(null);

  // Moderation adjustments inputs: studentId -> { moderatedMarks: number | null, reason: string }
  const [moderationEdits, setModerationEdits] = useState<{ [studentId: string]: { moderatedMarks: number | null; reason: string } }>({});
  const [batchModerationReason, setBatchModerationReason] = useState<string>("");
  const [showBatchModerationModal, setShowBatchModerationModal] = useState<boolean>(false);

  // Approval & Reopen Modals
  const [showApproveConfirmModal, setShowApproveConfirmModal] = useState<boolean>(false);
  const [showReopenConfirmModal, setShowReopenConfirmModal] = useState<boolean>(false);
  const [reopenReasonText, setReopenReasonText] = useState<string>("");

  // Audit Trails inspection
  const [showLifecycleAuditModal, setShowLifecycleAuditModal] = useState<boolean>(false);
  const [inspectedStudentAudits, setInspectedStudentAudits] = useState<DivisionRosterItem | null>(null);

  // =========================================================================
  // EXISTING TAB STATES (PRESERVED)
  // =========================================================================
  const [selectedSessionId, setSelectedSessionId] = useState<string>("");
  const [sessionComponents, setSessionComponents] = useState<ComponentOption[]>([]);
  const [showNewSessionModal, setShowNewSessionModal] = useState<boolean>(false);
  const [showNewComponentModal, setShowNewComponentModal] = useState<boolean>(false);
  const [newSessionForm, setNewSessionForm] = useState({
    academicYearId: "",
    name: "",
    sessionCode: "",
    sessionType: "REGULAR",
    startDate: "2026-11-15",
    endDate: "2026-12-05",
  });
  const [newComponentForm, setNewComponentForm] = useState<{
    name: string;
    componentType: "THEORY_SEE" | "INTERNAL_IA" | "PRACTICAL_SEE" | "VIVA_VOCE";
    maxMarks: number;
    weightagePercentage: number;
    passingMarks?: number;
    minPassingMarks: number;
    subjectId: string;
  }>({
    subjectId: "",
    name: "Theory End-Semester Exam",
    componentType: "THEORY_SEE" as const,
    maxMarks: 75,
    minPassingMarks: 30,
    weightagePercentage: 75,
  });

  // Tab: Marks Entry (Legacy un-divisioned view preserved)
  const [activeComponentId, setActiveComponentId] = useState<string>("");
  const [rosterData, setRosterData] = useState<{ component?: ComponentOption; roster: RosterCandidateItem[] }>({ roster: [] });
  const [markEdits, setMarkEdits] = useState<{ [studentId: string]: { marksObtained: number | null; entryStatus: string; remarks: string } }>({});

  // Tab: Grade Cards & Publication Gate (Milestone 2C Phase 4 Compilation Engine)
  const [moderationSemesterId, setModerationSemesterId] = useState<string>("");
  const [calculatedSummaries, setCalculatedSummaries] = useState<StudentSummaryOption[]>([]);
  const [selectedModerationEntry, setSelectedModerationEntry] = useState<RosterCandidateItem | null>(null);
  const [moderationScoreInput, setModerationScoreInput] = useState<string>("");
  const [moderationReasonInput, setModerationReasonInput] = useState<string>("");
  const [showPublishConfirm, setShowPublishConfirm] = useState<boolean>(false);

  // Phase 4 Engine State
  const [compilationReadiness, setCompilationReadiness] = useState<SessionCompilationReadinessDTO | null>(null);
  const [compilationPolicy, setCompilationPolicy] = useState<ResultCompilationPolicy>(DEFAULT_COMPILATION_POLICY);
  const [showPolicyModal, setShowPolicyModal] = useState<boolean>(false);
  const [compilationStats, setCompilationStats] = useState<{
    total: number;
    passed: number;
    atkt: number;
    failed: number;
    withheld: number;
    incomplete: number;
  } | null>(null);
  const [showCandidateDossierModal, setShowCandidateDossierModal] = useState<boolean>(false);
  const [allowProvisionalSim, setAllowProvisionalSim] = useState<boolean>(false);
  const [officialPolicyStatus, setOfficialPolicyStatus] = useState<{
    hasOfficialPolicy: boolean;
    policyTitle?: string;
    policyCode?: string;
    policyVersion?: number;
    publicationAuthorityRole?: string;
    policyConfig?: ResultCompilationPolicy;
    components?: Array<{
      id: string;
      name: string;
      componentType: string;
      maxMarks: number;
      minPassingMarks: number | null;
      subject: { code: string; title: string };
    }>;
  }>({ hasOfficialPolicy: false });
  const [userRole, setUserRole] = useState<string>("");
  const [showApproveResultsConfirm, setShowApproveResultsConfirm] = useState<boolean>(false);

  // Grade Cards Tab
  const [gradeCardSearch, setGradeCardSearch] = useState<string>("");
  const [gradeCardProgrammeId, setGradeCardProgrammeId] = useState<string>("");
  const [gradeCardSubjectId, setGradeCardSubjectId] = useState<string>("");
  const [isLoadingGradeCards, setIsLoadingGradeCards] = useState<boolean>(false);
  const [studentSummaries, setStudentSummaries] = useState<StudentSummaryOption[]>([]);
  const [selectedStudentSummary, setSelectedStudentSummary] = useState<StudentSummaryOption | null>(null);
  const [amendmentEntry, setAmendmentEntry] = useState<SubjectResultOption | null>(null);
  const [amendmentScore, setAmendmentScore] = useState<string>("");
  const [amendmentReason, setAmendmentReason] = useState<string>("");

  // Cascaded lists for Submissions filter
  const filteredSemestersForSubmissions = useMemo<SemesterOption[]>(() => {
    return filterProgrammeId ? semesters.filter((s: SemesterOption) => s.programmeId === filterProgrammeId) : semesters;
  }, [filterProgrammeId, semesters]);

  const filteredSubjectsForSubmissions = useMemo<SubjectOption[]>(() => {
    if (filterSemesterId) return subjects.filter((s: SubjectOption) => s.semesterId === filterSemesterId);
    if (filterProgrammeId) return subjects.filter((s: SubjectOption) => (s.semester as { programmeId?: string } | undefined)?.programmeId === filterProgrammeId);
    return subjects;
  }, [filterProgrammeId, filterSemesterId, subjects]);

  // Cascaded lists for Grade Cards filter
  const filteredGradeCardSemesters = useMemo<SemesterOption[]>(() => {
    return gradeCardProgrammeId ? semesters.filter((s: SemesterOption) => s.programmeId === gradeCardProgrammeId) : semesters;
  }, [gradeCardProgrammeId, semesters]);

  const filteredGradeCardSubjects = useMemo<SubjectOption[]>(() => {
    if (moderationSemesterId) return subjects.filter((s: SubjectOption) => s.semesterId === moderationSemesterId);
    if (gradeCardProgrammeId) return subjects.filter((s: SubjectOption) => (s.semester as { programmeId?: string } | undefined)?.programmeId === gradeCardProgrammeId);
    return subjects;
  }, [gradeCardProgrammeId, moderationSemesterId, subjects]);

  const showToast = (text: string, type: "success" | "error" = "success") => {
    setMessage({ text, type });
    setTimeout(() => setMessage(null), 6000);
  };

  // Load Reference Data
  const loadReferenceData = async () => {
    const [ayRes, progRes, semRes, subRes, userRes] = await Promise.all([
      getAcademicYearsAction(),
      getProgrammesAction(),
      getSemestersAction(),
      getSubjectsAction(),
      getCurrentUserAction(),
    ]);
    if (userRes.success && userRes.data) {
      setUserRole(userRes.data.role);
    }
    if (ayRes.success && ayRes.data) {
      setAcademicYears(ayRes.data);
      if (ayRes.data.length > 0) {
        setNewSessionForm((prev) => ({ ...prev, academicYearId: ayRes.data![0].id }));
      }
    }
    if (progRes.success && progRes.data) {
      setProgrammes(progRes.data as ProgrammeOption[]);
    }
    if (semRes.success && semRes.data) {
      setSemesters(semRes.data);
      if (semRes.data.length > 0) {
        setModerationSemesterId(semRes.data[0].id);
      }
    }
    if (subRes.success && subRes.data) {
      setSubjects(subRes.data);
      if (subRes.data.length > 0) {
        setNewComponentForm((prev) => ({ ...prev, subjectId: subRes.data![0].id }));
      }
    }
  };

  const loadRoster = async (compId: string) => {
    if (!compId) return;
    startTransition(async () => {
      const res = await getExamRosterForComponentAction(compId);
      if (res.success && res.data) {
        setRosterData(res.data as unknown as { component?: ComponentOption; roster: RosterCandidateItem[] });
        const initialEdits: Record<string, { marksObtained: number | null; entryStatus: string; remarks: string }> = {};
        for (const item of res.data.roster) {
          initialEdits[item.studentId] = {
            marksObtained: item.marksObtained,
            entryStatus: item.entryStatus || "PENDING",
            remarks: item.remarks || "",
          };
        }
        setMarkEdits(initialEdits);
      }
    });
  };

  const loadSessionComponents = async (sessionId: string) => {
    if (!sessionId) return;
    const res = await getComponentsForSessionAction(sessionId);
    if (res.success && res.data) {
      setSessionComponents(res.data as unknown as ComponentOption[]);
      if (res.data.length > 0) {
        setActiveComponentId(res.data[0].id);
        loadRoster(res.data[0].id);
      } else {
        setActiveComponentId("");
        setRosterData({ roster: [] });
      }
    }
  };

  const loadSessions = async () => {
    const res = await getExamSessionsAction();
    if (res.success && res.data) {
      setExamSessions(res.data as unknown as ExamSessionOption[]);
      if (res.data.length > 0 && !selectedSessionId) {
        setSelectedSessionId(res.data[0].id);
        loadSessionComponents(res.data[0].id);
      }
    }
  };

  useEffect(() => {
    if (!selectedSessionId) return;
    let active = true;
    getActiveOfficialExamPolicyAction(selectedSessionId).then((res) => {
      if (active && res.success && res.data) {
        setOfficialPolicyStatus(res.data);
      }
    });
    return () => {
      active = false;
    };
  }, [selectedSessionId]);

  // Fetch administrative overview
  const loadAdministrativeOverview = async () => {
    setIsLoadingOverview(true);
    try {
      const res = await getAdministrativeSubmissionsOverviewAction({
        examSessionId: filterSessionId || undefined,
        programmeId: filterProgrammeId || undefined,
        semesterId: filterSemesterId || undefined,
        subjectId: filterSubjectId || undefined,
        divisionId: filterDivisionId || undefined,
        status: filterStatus !== "ALL" ? filterStatus : undefined,
      });

      if (res.success && res.data) {
        setAdminStats(res.data.stats);
        setAdminSubmissions(res.data.submissions);
      } else {
        showToast(res.error || "Failed to load administrative submissions", "error");
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Error querying submissions overview", "error");
    } finally {
      setIsLoadingOverview(false);
    }
  };

  useEffect(() => {
    loadReferenceData();
    loadSessions();
    loadAdministrativeOverview();
  }, []);

  useEffect(() => {
    loadAdministrativeOverview();
  }, [filterSessionId, filterProgrammeId, filterSemesterId, filterSubjectId, filterDivisionId, filterStatus]);

  const loadStudentSummaries = async (
    sessionId?: string,
    programmeId?: string,
    semesterId?: string,
    subjectId?: string
  ) => {
    const targetSession = sessionId || selectedSessionId;
    if (!targetSession) return;
    setIsLoadingGradeCards(true);
    try {
      const res = await getStudentResultSummariesAction({
        examSessionId: targetSession,
        programmeId: programmeId || undefined,
        semesterId: semesterId || undefined,
        subjectId: subjectId || undefined,
      });
      if (res.success && res.data) {
        setStudentSummaries(res.data as unknown as StudentSummaryOption[]);
        if (res.data.length > 0) {
          setSelectedStudentSummary(res.data[0] as unknown as StudentSummaryOption);
        } else {
          setSelectedStudentSummary(null);
        }
      } else {
        setStudentSummaries([]);
        setSelectedStudentSummary(null);
      }
    } catch (err) {
      console.error("Failed to load student summaries", err);
      setStudentSummaries([]);
      setSelectedStudentSummary(null);
    } finally {
      setIsLoadingGradeCards(false);
    }
  };

  useEffect(() => {
    if (activeTab === "gradecards" && selectedSessionId) {
      loadStudentSummaries(selectedSessionId, gradeCardProgrammeId, moderationSemesterId, gradeCardSubjectId);
    }
  }, [activeTab, selectedSessionId, gradeCardProgrammeId, moderationSemesterId, gradeCardSubjectId]);

  // =========================================================================
  // HOD MODERATION WORKSPACE ACTIONS
  // =========================================================================

  const handleOpenModerationWorkspace = async (sub: AdministrativeDivisionSubmissionDTO) => {
    setSelectedSubmission(sub);
    setActiveTab("moderation");
    startTransition(async () => {
      const res = await getDivisionRosterAction(sub.componentId, sub.divisionId);
      if (res.success && res.data) {
        setModerationComponent(res.data.component as ComponentOption);
        setModerationDivision(res.data.division as { id: string; name: string });
        setModerationSubmissionDetails(res.data.submission);
        setModerationRoster(res.data.roster);

        // Prepopulate moderation edits
        const edits: Record<string, { moderatedMarks: number | null; reason: string }> = {};
        for (const r of res.data.roster) {
          edits[r.studentId] = {
            moderatedMarks: r.moderatedMarks ?? r.marksObtained,
            reason: "",
          };
        }
        setModerationEdits(edits);
      } else {
        showToast(res.error || "Failed to load division roster for moderation", "error");
      }
    });
  };

  const reloadActiveModerationRoster = async () => {
    if (!selectedSubmission) return;
    const res = await getDivisionRosterAction(selectedSubmission.componentId, selectedSubmission.divisionId);
    if (res.success && res.data) {
      setModerationComponent(res.data.component as ComponentOption);
      setModerationDivision(res.data.division as { id: string; name: string });
      setModerationSubmissionDetails(res.data.submission);
      setModerationRoster(res.data.roster);

      const edits: Record<string, { moderatedMarks: number | null; reason: string }> = {};
      for (const r of res.data.roster) {
        edits[r.studentId] = {
          moderatedMarks: r.moderatedMarks ?? r.marksObtained,
          reason: "",
        };
      }
      setModerationEdits(edits);
      loadAdministrativeOverview();
    }
  };

  const handleSaveModeration = async () => {
    if (!selectedSubmission || !moderationSubmissionDetails) return;
    if (!batchModerationReason || batchModerationReason.trim().length < 5) {
      showToast("A valid moderation justification reason (min 5 characters) is required.", "error");
      return;
    }

    const adjustments: Array<{ entryId: string; moderatedMarks: number; reason?: string }> = [];

    for (const r of moderationRoster) {
      const edit = moderationEdits[r.studentId];
      if (!edit || edit.moderatedMarks === null || edit.moderatedMarks === undefined) continue;

      const effectiveOld = r.moderatedMarks ?? r.marksObtained ?? 0;
      if (edit.moderatedMarks !== effectiveOld) {
        if (!r.entryId) {
          showToast(`Student ${r.fullName} has no active entry ID. Save drafts first.`, "error");
          return;
        }
        adjustments.push({
          entryId: r.entryId,
          moderatedMarks: edit.moderatedMarks,
          reason: edit.reason || batchModerationReason,
        });
      }
    }

    startTransition(async () => {
      const res = await moderateDivisionMarksAction({
        componentId: selectedSubmission.componentId,
        divisionId: selectedSubmission.divisionId,
        expectedVersion: moderationSubmissionDetails.version,
        adjustments,
        reason: batchModerationReason.trim(),
      });

      if (res.success) {
        showToast(`Moderation persisted successfully. ${res.data?.adjustedCount || 0} marks updated; batch set to MODERATED.`);
        setShowBatchModerationModal(false);
        setBatchModerationReason("");
        await reloadActiveModerationRoster();
      } else {
        showToast(res.error || "Failed to persist moderation adjustments", "error");
      }
    });
  };

  const handleApproveBatch = async () => {
    if (!selectedSubmission || !moderationSubmissionDetails) return;

    if (moderationSubmissionDetails.status !== "MODERATED") {
      showToast("Cannot approve batch: Division assessment must be in MODERATED status before HOD approval.", "error");
      return;
    }

    startTransition(async () => {
      const res = await approveDivisionBatchAction({
        componentId: selectedSubmission.componentId,
        divisionId: selectedSubmission.divisionId,
        expectedVersion: moderationSubmissionDetails.version,
      });

      if (res.success) {
        showToast("Division assessment batch approved successfully. Immutable record committed.");
        setShowApproveConfirmModal(false);
        await reloadActiveModerationRoster();
      } else {
        showToast(res.error || "Failed to approve division batch", "error");
      }
    });
  };

  const handleReopenBatch = async () => {
    if (!selectedSubmission || !moderationSubmissionDetails) return;
    if (!reopenReasonText || reopenReasonText.trim().length < 5) {
      showToast("A mandatory justification reason (min 5 characters) is required to reopen a batch.", "error");
      return;
    }

    startTransition(async () => {
      const res = await reopenDivisionBatchAction({
        componentId: selectedSubmission.componentId,
        divisionId: selectedSubmission.divisionId,
        expectedVersion: moderationSubmissionDetails.version,
        reason: reopenReasonText.trim(),
      });

      if (res.success) {
        showToast("Division assessment batch reopened to DRAFT. Faculty may now revise entries.");
        setShowReopenConfirmModal(false);
        setReopenReasonText("");
        await reloadActiveModerationRoster();
      } else {
        showToast(res.error || "Failed to reopen division batch", "error");
      }
    });
  };

  // =========================================================================
  // EXISTING TAB HANDLERS (SESSIONS, RAW MARKS, CBCS RESULTS)
  // =========================================================================

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createExamSessionAction({
        academicYearId: newSessionForm.academicYearId,
        name: newSessionForm.name,
        sessionCode: newSessionForm.sessionCode,
        sessionType: newSessionForm.sessionType as "REGULAR" | "ATKT_SUPPLEMENTARY" | "REVALUATION",
        startDate: new Date(newSessionForm.startDate),
        endDate: new Date(newSessionForm.endDate),
      });
      if (res.success && res.data) {
        showToast(`Exam Session '${res.data.name}' created successfully.`);
        setShowNewSessionModal(false);
        loadSessions();
      } else {
        showToast(res.error || "Failed to create exam session", "error");
      }
    });
  };

  const handleCreateComponent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSessionId) {
      showToast("Please select an Exam Session first.", "error");
      return;
    }
    startTransition(async () => {
      const res = await createAssessmentComponentAction({
        examSessionId: selectedSessionId,
        subjectId: newComponentForm.subjectId,
        name: newComponentForm.name,
        componentType: newComponentForm.componentType,
        maxMarks: Number(newComponentForm.maxMarks),
        weightagePercentage: Number(newComponentForm.weightagePercentage),
        minPassingMarks: Number(newComponentForm.minPassingMarks),
      });
      if (res.success && res.data) {
        showToast(`Component '${res.data.name}' configured successfully.`);
        setShowNewComponentModal(false);
        loadSessionComponents(selectedSessionId);
      } else {
        showToast(res.error || "Failed to configure component", "error");
      }
    });
  };

  const handleScoreChange = (studentId: string, val: string) => {
    const num = val === "" ? null : parseFloat(val);
    setMarkEdits((prev) => ({
      ...prev,
      [studentId]: {
        ...prev[studentId],
        marksObtained: isNaN(num as number) ? null : num,
      },
    }));
  };

  const handleSaveMarks = async () => {
    if (!activeComponentId) return;
    const comp = rosterData.component;
    const max = comp?.maxMarks ?? 100;

    for (const [studentId, edit] of Object.entries(markEdits)) {
      if (edit.marksObtained !== null && (edit.marksObtained < 0 || edit.marksObtained > max)) {
        showToast(`Invalid mark for student: ${edit.marksObtained}. Must be between 0 and ${max}.`, "error");
        return;
      }
    }

    startTransition(async () => {
      const entries = Object.entries(markEdits).map(([studentId, edit]) => {
        const item = rosterData.roster.find((r) => r.studentId === studentId);
        return {
          studentId,
          enrolmentId: item?.enrolmentId || "",
          marksObtained: edit.marksObtained,
          entryStatus: edit.entryStatus as "PENDING" | "ENTERED" | "ABSENT" | "EXEMPT" | "WITHHELD",
          remarks: edit.remarks,
        };
      });

      const res = await recordStudentMarksAction({
        componentId: activeComponentId,
        entries,
      });

      if (res.success) {
        showToast(`Saved marks for ${res.data?.count || entries.length} students successfully.`);
        loadRoster(activeComponentId);
      } else {
        showToast(res.error || "Encountered error while saving marks.", "error");
      }
    });
  };

  const handleCheckReadiness = async (sessionId = selectedSessionId, semId = moderationSemesterId) => {
    if (!sessionId || !semId) {
      showToast("Select both an Exam Session and a Semester Cohort first.", "error");
      return;
    }
    startTransition(async () => {
      const res = await validateSessionCompilationReadinessAction(sessionId, semId);
      if (res.success && res.data) {
        setCompilationReadiness(res.data);
        if (res.data.isReadyForOfficialCompilation) {
          showToast(`Pre-flight Passed: All ${res.data.totalRequiredBatches} division batches are APPROVED.`);
        } else {
          showToast(`Pre-flight Warning: ${res.data.unapprovedBatchesCount} assessment batches are not yet APPROVED.`, "error");
        }
      } else {
        showToast(res.error || "Failed to check readiness", "error");
      }
    });
  };

  const handleCompileResults = async (allowProvisional = false) => {
    if (!selectedSessionId || !moderationSemesterId) {
      showToast("Select both an Exam Session and a Semester Cohort.", "error");
      return;
    }
    startTransition(async () => {
      const res = await compileSessionResultsAction({
        examSessionId: selectedSessionId,
        semesterId: moderationSemesterId,
        policy: compilationPolicy,
        allowProvisionalUnapproved: allowProvisional,
      });

      if (res.success && res.data) {
        setCompilationStats({
          total: res.data.studentsCalculated,
          passed: res.data.passedCount,
          atkt: res.data.atktCount,
          failed: res.data.failedCount,
          withheld: res.data.withheldCount,
          incomplete: res.data.incompleteCount,
        });
        showToast(`Compiled results: ${res.data.passedCount} Passed, ${res.data.atktCount} ATKT, ${res.data.failedCount} Failed (${res.data.studentsCalculated} total).`);
        loadStudentSummaries(selectedSessionId);
      } else {
        showToast(res.error || "Failed to compile results.", "error");
      }
    });
  };

  const handleCalculateSGPA = async () => {
    handleCompileResults(allowProvisionalSim);
  };

  const handleApproveResults = async () => {
    if (!selectedSessionId || !moderationSemesterId) {
      showToast("Select both an Exam Session and a Semester Cohort.", "error");
      return;
    }
    startTransition(async () => {
      const res = await approveSessionResultsAction(selectedSessionId, moderationSemesterId);
      if (res.success) {
        showToast("Semester results approved for publication.");
        setShowApproveResultsConfirm(false);
        loadStudentSummaries(selectedSessionId);
      } else {
        showToast(res.error || "Failed to approve semester results.", "error");
      }
    });
  };

  const handlePublishResults = async () => {
    if (!selectedSessionId || !moderationSemesterId) return;
    startTransition(async () => {
      const res = await publishSessionResultsAction(selectedSessionId, moderationSemesterId, compilationPolicy);
      if (res.success) {
        showToast("Ratified results published to student portals.");
        setShowPublishConfirm(false);
        loadSessions();
        loadStudentSummaries(selectedSessionId);
      } else {
        showToast(res.error || "Failed to publish results. Authorized publication role required (SYSTEM_ADMIN or ACADEMIC_ADMIN).", "error");
      }
    });
  };

  const handleApplyAmendment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amendmentEntry) return;
    const score = parseFloat(amendmentScore);
    if (isNaN(score)) {
      showToast("Invalid score entered.", "error");
      return;
    }
    startTransition(async () => {
      const res = await amendPublishedMarkAction({
        entryId: amendmentEntry.id,
        newScore: score,
        reason: amendmentReason,
      });
      if (res.success) {
        showToast("Post-publication mark amended with immutable audit trail.");
        setAmendmentEntry(null);
        setAmendmentScore("");
        setAmendmentReason("");
        if (selectedSessionId) loadStudentSummaries(selectedSessionId);
      } else {
        showToast(res.error || "Failed to apply amendment.", "error");
      }
    });
  };

  // Helper for status badge styling
  const getStatusBadge = (status: string) => {
    switch (status) {
      case "DRAFT":
        return <span className="px-2 py-0.5 text-[10px] font-bold tracking-wider rounded-md bg-slate-100 text-slate-700 border border-slate-200">DRAFT</span>;
      case "SUBMITTED":
        return <span className="px-2 py-0.5 text-[10px] font-bold tracking-wider rounded-md bg-blue-50 text-blue-700 border border-blue-200 animate-pulse">SUBMITTED (REVIEW)</span>;
      case "MODERATED":
        return <span className="px-2 py-0.5 text-[10px] font-bold tracking-wider rounded-md bg-purple-50 text-purple-700 border border-purple-200">MODERATED (AWAITING APPROVAL)</span>;
      case "APPROVED":
        return <span className="px-2 py-0.5 text-[10px] font-bold tracking-wider rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">APPROVED</span>;
      default:
        return <span className="px-2 py-0.5 text-[10px] font-bold tracking-wider rounded-md bg-slate-100 text-slate-600 border border-slate-200">{status}</span>;
    }
  };

  // Filtered submissions list based on table search
  const filteredSubmissionsList = adminSubmissions.filter((sub) => {
    if (!tableSearchQuery.trim()) return true;
    const q = tableSearchQuery.toLowerCase();
    return (
      sub.subjectCode.toLowerCase().includes(q) ||
      sub.subjectTitle.toLowerCase().includes(q) ||
      sub.divisionName.toLowerCase().includes(q) ||
      sub.programmeName.toLowerCase().includes(q) ||
      sub.componentName.toLowerCase().includes(q) ||
      sub.responsibleFacultyName.toLowerCase().includes(q)
    );
  });

  const currentSession = examSessions.find((s) => s.id === selectedSessionId);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16">
      {/* Toast Notification */}
      {message && (
        <div
          className={`p-4 rounded-xl text-xs font-semibold flex items-center justify-between border transition-all ${message.type === "success"
            ? "bg-emerald-50 text-emerald-800 border-emerald-200"
            : "bg-rose-50 text-rose-800 border-rose-200"
            }`}
        >
          <span>{message.text}</span>
          <button onClick={() => setMessage(null)} className="text-xs font-bold hover:opacity-75 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Examination Management Studio Header */}
      <div className="rounded-2xl rpihm-glass-panel p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] font-bold bg-[#0B1528] text-white">
                <Icon name="academic-cap" className="h-3.5 w-3.5 text-red-300" />
                <span>Examination Management Studio</span>
              </span>
              {selectedYearCode && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-semibold bg-blue-50 text-[#1657D9] border border-blue-200">
                  AY {selectedYearCode}
                </span>
              )}
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-medium bg-slate-100 text-slate-700">
                CBCS 10-Point Framework
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0B1528]">
              Examination Administration &amp; Moderation
            </h1>
            <p className="text-[13px] text-slate-600 max-w-2xl">
              Division-level assessment governance, HOD moderation workspace, examination schedules, and controlled result publication.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <GlassSurface className="hidden sm:block px-3.5 py-2 rounded-xl border border-slate-200/80 text-[12px] rpihm-tabular">
              <div className="inline-flex items-center gap-3">
                <span className="text-slate-600">
                  Sessions: <strong className="text-[#0B1528]">{examSessions.length}</strong>
                </span>
                <span className="h-3.5 w-px bg-slate-200" />
                <span className="text-slate-600">
                  Pending HOD: <strong className="text-[#D92534]">{(adminStats?.submittedCount ?? 0) + (adminStats?.moderatedCount ?? 0)}</strong>
                </span>
              </div>
            </GlassSurface>

            <TactileButton
              variant="secondary"
              size="md"
              disabled={isLoadingOverview}
              onClick={loadAdministrativeOverview}
            >
              <Icon name="refresh" className="w-4 h-4 mr-1.5" />
              {isLoadingOverview ? "Refreshing..." : "Refresh"}
            </TactileButton>

            <TactileButton
              variant="primary"
              size="md"
              onClick={() => setShowNewSessionModal(true)}
              id="exam-new-session-btn"
            >
              <Icon name="clipboard-check" className="w-4 h-4 mr-1.5" />
              New Exam Session
            </TactileButton>
          </div>
        </div>

        {/* Studio Navigation Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-3 border-t border-slate-100" role="tablist" aria-label="Examinations workspace tabs">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "overview"}
            onClick={() => setActiveTab("overview")}
            className={`px-3.5 py-2 text-[13px] font-semibold rounded-xl transition-all cursor-pointer flex items-center gap-2 shrink-0 ${activeTab === "overview"
              ? "bg-[#0B1528] text-white shadow-xs"
              : "bg-slate-100/80 text-slate-700 hover:bg-slate-200/80"
              }`}
          >
            <Icon name="chart-bar" className="w-4 h-4" />
            <span>Overview &amp; Pipeline</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "submissions"}
            onClick={() => setActiveTab("submissions")}
            className={`px-3.5 py-2 text-[13px] font-semibold rounded-xl transition-all cursor-pointer flex items-center gap-2 shrink-0 ${activeTab === "submissions"
              ? "bg-[#0B1528] text-white shadow-xs"
              : "bg-slate-100/80 text-slate-700 hover:bg-slate-200/80"
              }`}
          >
            <Icon name="users" className="w-4 h-4" />
            <span>Division Submissions ({adminSubmissions.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "moderation"}
            onClick={() => setActiveTab("moderation")}
            className={`px-3.5 py-2 text-[13px] font-semibold rounded-xl transition-all cursor-pointer flex items-center gap-2 shrink-0 ${activeTab === "moderation"
              ? "bg-[#0B1528] text-white shadow-xs"
              : "bg-slate-100/80 text-slate-700 hover:bg-slate-200/80"
              }`}
          >
            <Icon name="award" className="w-4 h-4" />
            <span>HOD Moderation {selectedSubmission ? `(${selectedSubmission.subjectCode} - ${selectedSubmission.divisionName})` : ""}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "sessions"}
            onClick={() => setActiveTab("sessions")}
            className={`px-3.5 py-2 text-[13px] font-semibold rounded-xl transition-all cursor-pointer flex items-center gap-2 shrink-0 ${activeTab === "sessions"
              ? "bg-[#0B1528] text-white shadow-xs"
              : "bg-slate-100/80 text-slate-700 hover:bg-slate-200/80"
              }`}
          >
            <Icon name="briefcase" className="w-4 h-4" />
            <span>Sessions &amp; Heads ({examSessions.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "gradecards"}
            onClick={() => {
              setActiveTab("gradecards");
              if (selectedSessionId) {
                loadStudentSummaries(selectedSessionId);
                getActiveOfficialExamPolicyAction(selectedSessionId).then((res) => {
                  if (res.success && res.data) setOfficialPolicyStatus(res.data);
                });
              }
            }}
            className={`px-3.5 py-2 text-[13px] font-semibold rounded-xl transition-all cursor-pointer flex items-center gap-2 shrink-0 ${activeTab === "gradecards"
              ? "bg-[#0B1528] text-white shadow-xs"
              : "bg-slate-100/80 text-slate-700 hover:bg-slate-200/80"
              }`}
          >
            <Icon name="academic-cap" className="w-4 h-4" />
            <span>Grade Cards &amp; Publication</span>
          </button>
        </div>
      </div>

      {/* =========================================================================
          TAB: OVERVIEW & KPI METRICS
         ========================================================================= */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          {/* KPI Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">Total Batches</span>
              <div className="text-2xl font-black text-slate-900">{adminStats?.totalBatches ?? adminSubmissions.length}</div>
              <span className="text-[10px] text-slate-500 mt-1 block">Division components</span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">Draft Batches</span>
              <div className="text-2xl font-black text-slate-700">{adminStats?.draftCount ?? 0}</div>
              <span className="text-[10px] text-slate-500 mt-1 block">Faculty editing</span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-blue-200 bg-blue-50/30 shadow-xs">
              <span className="text-[11px] font-bold text-blue-700 uppercase tracking-wider block mb-1">Pending Review</span>
              <div className="text-2xl font-black text-blue-700">{adminStats?.submittedCount ?? 0}</div>
              <span className="text-[10px] text-blue-600 font-medium mt-1 block">Awaiting HOD Moderation</span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-purple-200 bg-purple-50/30 shadow-xs">
              <span className="text-[11px] font-bold text-purple-700 uppercase tracking-wider block mb-1">Moderated</span>
              <div className="text-2xl font-black text-purple-700">{adminStats?.moderatedCount ?? 0}</div>
              <span className="text-[10px] text-purple-600 font-medium mt-1 block">Ready for Approval</span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-emerald-200 bg-emerald-50/30 shadow-xs">
              <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider block mb-1">Approved</span>
              <div className="text-2xl font-black text-emerald-700">{adminStats?.approvedCount ?? 0}</div>
              <span className="text-[10px] text-emerald-600 font-medium mt-1 block">Ratified by HOD</span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-amber-200 bg-amber-50/30 shadow-xs">
              <span className="text-[11px] font-bold text-amber-700 uppercase tracking-wider block mb-1">Incomplete</span>
              <div className="text-2xl font-black text-amber-700">{adminStats?.incompleteCount ?? 0}</div>
              <span className="text-[10px] text-amber-600 font-medium mt-1 block">Missing cohort marks</span>
            </div>
          </div>

          {/* Active Examination Sessions & Pending Review Quick Actions */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Active Sessions */}
            <div className="lg:col-span-1 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center space-x-1.5">
                  <Icon name="briefcase" className="w-4 h-4 text-blue-600" />
                  <span>Active Examination Sessions</span>
                </h3>
                <span className="text-[11px] font-semibold text-slate-500">{examSessions.length} total</span>
              </div>

              <div className="space-y-3">
                {examSessions.slice(0, 4).map((s) => (
                  <div key={s.id} className="p-3 rounded-xl border border-slate-100 bg-slate-50/50 hover:bg-slate-100 transition-all flex flex-col justify-between">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900">{s.name}</span>
                      <span className={`px-2 py-0.5 text-[9px] font-bold rounded-full ${s.status === "ACTIVE" ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
                        {s.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
                      <span>Code: {s.sessionCode}</span>
                      <span>{s.sessionType}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Pending HOD Action Items */}
            <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center space-x-1.5">
                  <Icon name="clipboard-check" className="w-4 h-4 text-purple-600" />
                  <span>Batches Awaiting HOD Action</span>
                </h3>
                <button
                  onClick={() => {
                    setFilterStatus("SUBMITTED");
                    setActiveTab("submissions");
                  }}
                  className="text-xs font-bold text-[#1657D9] hover:underline cursor-pointer"
                >
                  View all pending ({adminSubmissions.filter((s) => s.status === "SUBMITTED" || s.status === "MODERATED").length})
                </button>
              </div>

              <div className="space-y-2">
                {adminSubmissions
                  .filter((s) => s.status === "SUBMITTED" || s.status === "MODERATED")
                  .slice(0, 5)
                  .map((sub) => (
                    <div
                      key={`${sub.componentId}-${sub.divisionId}`}
                      className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-blue-50/40 transition-all flex items-center justify-between"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center space-x-2">
                          <span className="text-xs font-black text-slate-900">{sub.subjectCode}</span>
                          <span className="text-xs text-slate-600 truncate max-w-xs">{sub.subjectTitle}</span>
                          <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-slate-200 text-slate-800">Div {sub.divisionName}</span>
                          {getStatusBadge(sub.status)}
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center space-x-3">
                          <span>{sub.componentName} (Max: {sub.maxMarks})</span>
                          <span>Faculty: {sub.responsibleFacultyName}</span>
                          <span>Cohort: {sub.completedMarksCount}/{sub.enrolledCount} graded</span>
                        </div>
                      </div>

                      <button
                        onClick={() => handleOpenModerationWorkspace(sub)}
                        className="px-3 py-1.5 text-xs font-bold bg-[#1657D9] text-white hover:bg-blue-700 rounded-lg transition-all shadow-xs cursor-pointer flex items-center space-x-1"
                      >
                        <Icon name="award" className="w-3.5 h-3.5" />
                        <span>Moderate</span>
                      </button>
                    </div>
                  ))}

                {adminSubmissions.filter((s) => s.status === "SUBMITTED" || s.status === "MODERATED").length === 0 && (
                  <div className="p-8 text-center text-slate-500 text-xs">
                    No division batches currently pending moderation or approval.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB: DIVISION SUBMISSION MANAGEMENT (DENSE DATA TABLE)
         ========================================================================= */}
      {activeTab === "submissions" && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              {/* Exam Session Filter */}
              <div>
                <label className="block text-[12px] font-semibold text-slate-600 mb-1">Exam Session</label>
                <select
                  value={filterSessionId}
                  onChange={(e) => setFilterSessionId(e.target.value)}
                  className="rpihm-input-recessed w-full px-3 py-2 min-h-[38px] text-[13px]"
                >
                  <option value="">All Sessions</option>
                  {examSessions.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.sessionCode})</option>
                  ))}
                </select>
              </div>

              {/* Programme Filter */}
              <div>
                <label className="block text-[12px] font-semibold text-slate-600 mb-1">Programme</label>
                <select
                  value={filterProgrammeId}
                  onChange={(e) => {
                    setFilterProgrammeId(e.target.value);
                    setFilterSemesterId("");
                    setFilterSubjectId("");
                  }}
                  className="rpihm-input-recessed w-full px-3 py-2 min-h-[38px] text-[13px]"
                >
                  <option value="">All Programmes</option>
                  {programmes.map((p) => (
                    <option key={p.id} value={p.id}>{p.code} - {p.name}</option>
                  ))}
                </select>
              </div>

              {/* Semester Filter */}
              <div>
                <label className="block text-[12px] font-semibold text-slate-600 mb-1">Semester</label>
                <select
                  value={filterSemesterId}
                  onChange={(e) => {
                    setFilterSemesterId(e.target.value);
                    setFilterSubjectId("");
                  }}
                  className="rpihm-input-recessed w-full px-3 py-2 min-h-[38px] text-[13px]"
                >
                  <option value="">All Semesters</option>
                  {filteredSemestersForSubmissions.map((s: SemesterOption) => (
                    <option key={s.id} value={s.id}>
                      {s.programme?.code ? `${s.programme.code} — ` : ""}Sem {s.semesterNumber} ({s.termType})
                    </option>
                  ))}
                </select>
              </div>

              {/* Subject Filter */}
              <div>
                <label className="block text-[12px] font-semibold text-slate-600 mb-1">Subject</label>
                <select
                  value={filterSubjectId}
                  onChange={(e) => setFilterSubjectId(e.target.value)}
                  className="rpihm-input-recessed w-full px-3 py-2 min-h-[38px] text-[13px]"
                >
                  <option value="">All Subjects</option>
                  {filteredSubjectsForSubmissions.map((sub: SubjectOption) => (
                    <option key={sub.id} value={sub.id}>{sub.code} - {sub.title}</option>
                  ))}
                </select>
              </div>

              {/* Status Filter */}
              <div>
                <label className="block text-[12px] font-semibold text-slate-600 mb-1">Batch Status</label>
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="rpihm-input-recessed w-full px-3 py-2 min-h-[38px] text-[13px]"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="DRAFT">DRAFT (Faculty editing)</option>
                  <option value="SUBMITTED">SUBMITTED (Pending HOD)</option>
                  <option value="MODERATED">MODERATED (Awaiting approval)</option>
                  <option value="APPROVED">APPROVED (Ratified)</option>
                </select>
              </div>

              {/* Search Box */}
              <div>
                <label className="block text-[12px] font-semibold text-slate-600 mb-1">Search Submissions</label>
                <input
                  id="exam-submissions-search"
                  type="text"
                  placeholder="Subject, division, faculty..."
                  value={tableSearchQuery}
                  onChange={(e) => setTableSearchQuery(e.target.value)}
                  className="rpihm-input-recessed w-full px-3 py-2 min-h-[38px] text-[13px]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[13px]">
              <span className="text-slate-600 rpihm-tabular">
                Showing <strong className="text-[#0B1528]">{filteredSubmissionsList.length}</strong> of {adminSubmissions.length} division batches
              </span>
              <div className="flex items-center gap-2">
                {(filterSessionId || filterProgrammeId || filterSemesterId || filterSubjectId || filterStatus !== "ALL" || tableSearchQuery) && (
                  <TactileButton
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setFilterSessionId("");
                      setFilterProgrammeId("");
                      setFilterSemesterId("");
                      setFilterSubjectId("");
                      setFilterStatus("ALL");
                      setTableSearchQuery("");
                    }}
                  >
                    Reset Filters
                  </TactileButton>
                )}
                <TactileButton
                  variant="secondary"
                  size="sm"
                  onClick={loadAdministrativeOverview}
                  disabled={isLoadingOverview}
                >
                  <Icon name="refresh" className="w-3.5 h-3.5 mr-1" />
                  {isLoadingOverview ? "Refreshing..." : "Refresh"}
                </TactileButton>
              </div>
            </div>
          </div>

          {/* Dense Submissions Table (Desktop md+) */}
          <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="rpihm-table-wrap">
              <table className="w-full text-left border-collapse text-[14px]">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 font-bold uppercase text-[12px] tracking-wider border-b border-slate-200">
                    <th className="px-4 py-3">Prog / Sem</th>
                    <th className="px-4 py-3">Division</th>
                    <th className="px-4 py-3">Subject</th>
                    <th className="px-4 py-3">Component</th>
                    <th className="px-4 py-3">Faculty</th>
                    <th className="px-4 py-3 text-center">Cohort Progress</th>
                    <th className="px-4 py-3 text-center">Batch Status</th>
                    <th className="px-4 py-3">Latest Event</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSubmissionsList.map((sub) => {
                    const progressPercent = sub.enrolledCount > 0 ? Math.round((sub.completedMarksCount / sub.enrolledCount) * 100) : 0;
                    const isFullyGraded = sub.enrolledCount > 0 && sub.completedMarksCount === sub.enrolledCount;

                    return (
                      <tr key={`${sub.componentId}-${sub.divisionId}`} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {sub.programmeName}
                          <div className="text-[12px] text-slate-500">Sem {sub.semesterNumber}</div>
                        </td>

                        <td className="px-4 py-3">
                          <span className="font-bold text-[12px] text-slate-900 bg-slate-100 px-2.5 py-0.5 rounded-md border border-slate-200">
                            Div {sub.divisionName}
                          </span>
                        </td>

                        <td className="px-4 py-3">
                          <div className="font-bold text-[#0B1528]">{sub.subjectCode}</div>
                          <div className="text-[12px] text-slate-500 truncate max-w-xs">{sub.subjectTitle}</div>
                        </td>

                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{sub.componentName}</div>
                          <div className="text-[12px] text-slate-500 rpihm-tabular">{sub.componentType} • Max: {sub.maxMarks}</div>
                        </td>

                        <td className="px-4 py-3 text-slate-700 text-[13px]">
                          {sub.responsibleFacultyName}
                        </td>

                        <td className="px-4 py-3 text-center rpihm-tabular">
                          <div className="text-[13px] font-bold text-slate-800">
                            {sub.completedMarksCount} / {sub.enrolledCount}
                          </div>
                          <div className="w-24 bg-slate-200 rounded-full h-1.5 mx-auto mt-1 overflow-hidden">
                            <div
                              className={`h-full ${isFullyGraded ? "bg-emerald-500" : "bg-[#1657D9]"}`}
                              style={{ width: `${progressPercent}%` }}
                            />
                          </div>
                        </td>

                        <td className="px-4 py-3 text-center">
                          {getStatusBadge(sub.status)}
                        </td>

                        <td className="px-4 py-3 text-[12px] text-slate-500">
                          {sub.latestEvent ? (
                            <div>
                              <span className="font-semibold text-slate-700">{sub.latestEvent.action}</span> by {sub.latestEvent.performedByName}
                              <div className="text-[11px] text-slate-400">{new Date(sub.latestEvent.performedAt).toLocaleDateString()}</div>
                            </div>
                          ) : (
                            <span className="text-slate-400">Initialized</span>
                          )}
                        </td>

                        <td className="px-4 py-3 text-right">
                          <TactileButton
                            variant="primary"
                            size="sm"
                            onClick={() => handleOpenModerationWorkspace(sub)}
                          >
                            <Icon name="award" className="w-3.5 h-3.5 mr-1" />
                            Moderate
                          </TactileButton>
                        </td>
                      </tr>
                    );
                  })}

                  {filteredSubmissionsList.length === 0 && (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-slate-500 text-[14px]">
                        No division assessment batches match the selected criteria.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Submissions Cards (md:hidden) */}
          <div className="md:hidden space-y-3">
            {filteredSubmissionsList.map((sub) => {
              const progressPercent = sub.enrolledCount > 0 ? Math.round((sub.completedMarksCount / sub.enrolledCount) * 100) : 0;
              return (
                <div key={`m-${sub.componentId}-${sub.divisionId}`} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5 shadow-2xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[14px] font-bold text-[#0B1528] truncate">
                        {sub.subjectCode} — {sub.subjectTitle}
                      </div>
                      <div className="text-[12px] text-slate-500">
                        {sub.programmeName} • Sem {sub.semesterNumber} • Div {sub.divisionName}
                      </div>
                    </div>
                    {getStatusBadge(sub.status)}
                  </div>
                  <div className="text-[13px] text-slate-700">
                    <strong>{sub.componentName}</strong> (Max {sub.maxMarks}) • {sub.responsibleFacultyName}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[12px] font-semibold text-slate-600 rpihm-tabular">
                      Graded: {sub.completedMarksCount}/{sub.enrolledCount} ({progressPercent}%)
                    </span>
                    <TactileButton variant="primary" size="sm" onClick={() => handleOpenModerationWorkspace(sub)}>
                      Moderate
                    </TactileButton>
                  </div>
                </div>
              );
            })}
            {filteredSubmissionsList.length === 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-[14px] text-slate-500">
                No division assessment batches match the selected criteria.
              </div>
            )}
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB: HOD MODERATION WORKSPACE (STUDENT-LEVEL MODERATION SHEET)
         ========================================================================= */}
      {activeTab === "moderation" && (
        <div className="space-y-4">
          {selectedSubmission && moderationSubmissionDetails ? (
            <>
              {/* Batch Metadata & Governance Header */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center space-x-2">
                      <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-blue-100 text-blue-800">
                        {selectedSubmission.programmeName} — Sem {selectedSubmission.semesterNumber}
                      </span>
                      <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-slate-100 text-slate-800 border border-slate-200">
                        Division {selectedSubmission.divisionName}
                      </span>
                      {getStatusBadge(moderationSubmissionDetails.status)}
                      <span className="text-[11px] font-mono text-slate-400">v{moderationSubmissionDetails.version}</span>
                    </div>

                    <h2 className="text-lg font-bold text-slate-900 mt-1">
                      {selectedSubmission.subjectCode} — {selectedSubmission.subjectTitle}
                    </h2>
                    <p className="text-xs text-slate-500">
                      Component: <strong>{selectedSubmission.componentName}</strong> ({selectedSubmission.componentType}) • Max Marks: <strong>{selectedSubmission.maxMarks}</strong> • Passing: <strong>{selectedSubmission.minPassingMarks ?? 0}</strong>
                    </p>
                  </div>

                  {/* Actions Toolbar */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => setShowLifecycleAuditModal(true)}
                      className="px-3 py-1.5 text-xs font-bold rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer flex items-center space-x-1"
                    >
                      <Icon name="document-text" className="w-3.5 h-3.5 text-slate-600" />
                      <span>Audit Trail</span>
                    </button>

                    <button
                      onClick={() => setShowBatchModerationModal(true)}
                      disabled={isPending || moderationSubmissionDetails.status === "APPROVED"}
                      className="px-3.5 py-1.5 text-xs font-bold rounded-xl bg-purple-600 hover:bg-purple-700 text-white shadow-xs cursor-pointer disabled:opacity-50 flex items-center space-x-1.5"
                    >
                      <Icon name="pencil-alt" className="w-3.5 h-3.5" />
                      <span>Save Moderation</span>
                    </button>

                    <button
                      onClick={() => setShowApproveConfirmModal(true)}
                      disabled={isPending || moderationSubmissionDetails.status !== "MODERATED"}
                      className="px-3.5 py-1.5 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs cursor-pointer disabled:opacity-50 flex items-center space-x-1.5"
                      title={moderationSubmissionDetails.status !== "MODERATED" ? "Batch must be moderated before approval" : ""}
                    >
                      <Icon name="check-circle" className="w-3.5 h-3.5" />
                      <span>Approve Division Batch</span>
                    </button>

                    <button
                      onClick={() => setShowReopenConfirmModal(true)}
                      disabled={isPending || moderationSubmissionDetails.status === "DRAFT"}
                      className="px-3 py-1.5 text-xs font-bold rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer disabled:opacity-50 flex items-center space-x-1"
                    >
                      <Icon name="refresh" className="w-3.5 h-3.5" />
                      <span>Reopen to Draft</span>
                    </button>

                    <button
                      onClick={() => setActiveTab("submissions")}
                      className="px-3 py-1.5 text-xs font-bold rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                    >
                      Back
                    </button>
                  </div>
                </div>

                {/* Submitter & Metadata strip */}
                <div className="pt-3 border-t border-slate-100 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center space-x-4">
                    <span>
                      Submitted by: <strong>{moderationSubmissionDetails.submittedBy?.fullName || "Unrecorded"}</strong>
                    </span>
                    {moderationSubmissionDetails.submittedAt && (
                      <span>Date: {new Date(moderationSubmissionDetails.submittedAt).toLocaleString()}</span>
                    )}
                    {moderationSubmissionDetails.moderatedBy && (
                      <span className="text-purple-700">
                        Moderated by: <strong>{moderationSubmissionDetails.moderatedBy.fullName}</strong>
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Cohort: {moderationRoster.length} enrolled students
                  </div>
                </div>
              </div>

              {/* Authoritative Roster Moderation Sheet */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Authoritative Student Moderation Roster
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Note: Faculty marks are permanently preserved. Moderated marks take effective precedence.
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 text-slate-600 font-bold uppercase text-[10px] tracking-wider border-b border-slate-200">
                        <th className="px-4 py-3">Roll No</th>
                        <th className="px-4 py-3">PRN</th>
                        <th className="px-4 py-3">Student Name</th>
                        <th className="px-4 py-3 text-center">Entry Status</th>
                        <th className="px-4 py-3 text-right">Original Faculty Mark</th>
                        <th className="px-4 py-3 text-right">Moderated Mark</th>
                        <th className="px-4 py-3 text-center">Net Delta</th>
                        <th className="px-4 py-3 text-center">Audit Records</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {moderationRoster.map((item) => {
                        const edit = moderationEdits[item.studentId] || {
                          moderatedMarks: item.moderatedMarks ?? item.marksObtained,
                          reason: "",
                        };
                        const maxMarks = selectedSubmission.maxMarks;
                        const origScore = item.marksObtained ?? 0;
                        const currentScore = edit.moderatedMarks ?? origScore;
                        const delta = currentScore - origScore;
                        const isExceeded = edit.moderatedMarks !== null && (edit.moderatedMarks < 0 || edit.moderatedMarks > maxMarks);

                        return (
                          <tr key={item.studentId} className="hover:bg-slate-50/80 transition-colors">
                            <td className="px-4 py-3 font-mono font-bold text-slate-900">{item.rollNumber}</td>
                            <td className="px-4 py-3 font-mono text-slate-600">{item.prn}</td>
                            <td className="px-4 py-3 font-bold text-slate-900">{item.fullName}</td>

                            <td className="px-4 py-3 text-center">
                              <span
                                className={`px-2 py-0.5 text-[9px] font-bold rounded ${item.entryStatus === "ENTERED"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : item.entryStatus === "ABSENT"
                                    ? "bg-rose-100 text-rose-800"
                                    : item.entryStatus === "EXEMPT"
                                      ? "bg-amber-100 text-amber-800"
                                      : item.entryStatus === "WITHHELD"
                                        ? "bg-indigo-100 text-indigo-800"
                                        : "bg-slate-100 text-slate-600"
                                  }`}
                              >
                                {item.entryStatus}
                              </span>
                            </td>

                            <td className="px-4 py-3 text-right font-mono font-bold text-slate-700">
                              <div className="flex items-center justify-end space-x-1">
                                <Icon name="lock-closed" className="w-3 h-3 text-slate-400" />
                                <span>{item.marksObtained !== null ? item.marksObtained : "—"}</span>
                              </div>
                            </td>

                            <td className="px-4 py-3 text-right">
                              <input
                                type="number"
                                step="0.5"
                                min="0"
                                max={maxMarks}
                                disabled={
                                  moderationSubmissionDetails.status === "APPROVED" ||
                                  item.entryStatus === "ABSENT" ||
                                  item.entryStatus === "WITHHELD"
                                }
                                value={edit.moderatedMarks !== null ? edit.moderatedMarks : ""}
                                onChange={(e) => {
                                  const val = e.target.value === "" ? null : parseFloat(e.target.value);
                                  setModerationEdits((prev) => ({
                                    ...prev,
                                    [item.studentId]: {
                                      ...prev[item.studentId],
                                      moderatedMarks: isNaN(val as number) ? null : val,
                                    },
                                  }));
                                }}
                                className={`w-24 px-2 py-1 text-right font-mono font-bold text-xs rounded-lg border ${isExceeded
                                  ? "border-rose-500 bg-rose-50 text-rose-800"
                                  : "border-slate-200 bg-white text-slate-900 focus:ring-purple-500"
                                  }`}
                              />
                            </td>

                            <td className="px-4 py-3 text-center">
                              {delta !== 0 ? (
                                <span
                                  className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${delta > 0
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-amber-100 text-amber-800"
                                    }`}
                                >
                                  {delta > 0 ? `+${delta}` : delta}
                                </span>
                              ) : (
                                <span className="text-slate-400 text-xs">0</span>
                              )}
                            </td>

                            <td className="px-4 py-3 text-center">
                              {item.revisionAudits && item.revisionAudits.length > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => setInspectedStudentAudits(item)}
                                  className="px-2 py-0.5 text-[10px] font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 rounded-md border border-purple-200 cursor-pointer"
                                >
                                  {item.revisionAudits.length} Revisions
                                </button>
                              ) : (
                                <span className="text-[10px] text-slate-400">None</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}

                      {moderationRoster.length === 0 && (
                        <tr>
                          <td colSpan={8} className="px-4 py-8 text-center text-slate-500 text-xs">
                            No students enrolled in this division cohort.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : (
            <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center space-y-4">
              <Icon name="award" className="w-12 h-12 text-slate-300 mx-auto" />
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-800">No Assessment Batch Selected</h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Please select a division assessment submission from the Division Submissions tab to open the HOD Moderation Workspace.
                </p>
              </div>
              <button
                onClick={() => setActiveTab("submissions")}
                className="px-4 py-2 text-xs font-bold bg-[#1657D9] text-white rounded-xl shadow-xs hover:bg-blue-700 cursor-pointer"
              >
                Go to Division Submissions
              </button>
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          TAB: SESSIONS & EXAMINATION SCHEDULES (PRESERVED)
         ========================================================================= */}
      {activeTab === "sessions" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-1 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">Exam Sessions</h3>
                <button
                  onClick={() => setShowNewSessionModal(true)}
                  className="px-2.5 py-1 text-xs font-bold text-blue-600 bg-blue-50 rounded-lg hover:bg-blue-100 cursor-pointer"
                >
                  + Add
                </button>
              </div>

              <div className="space-y-2">
                {examSessions.map((s) => (
                  <div
                    key={s.id}
                    onClick={() => {
                      setSelectedSessionId(s.id);
                      loadSessionComponents(s.id);
                    }}
                    className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${selectedSessionId === s.id
                      ? "border-[#1657D9] bg-blue-50/50 shadow-xs"
                      : "border-slate-100 bg-slate-50/50 hover:bg-slate-100"
                      }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900">{s.name}</span>
                      <span className="text-[10px] font-semibold text-slate-500">{s.sessionCode}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1">
                      <span>{s.sessionType}</span>
                      <span className={`px-2 py-0.5 rounded text-[9px] font-bold ${s.status === "ACTIVE" ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
                        {s.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Assessment Components list for session */}
            <div className="md:col-span-2 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    Assessment Heads ({sessionComponents.length})
                  </h3>
                  <p className="text-[11px] text-slate-500">Components configured for {currentSession?.name || "Session"}</p>
                </div>
                <button
                  onClick={() => setShowNewComponentModal(true)}
                  className="px-3 py-1.5 text-xs font-bold bg-[#1657D9] text-white rounded-xl hover:bg-blue-700 cursor-pointer"
                >
                  + Add Component
                </button>
              </div>

              <div className="space-y-3">
                {sessionComponents.map((c) => (
                  <div key={c.id} className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/50 flex items-center justify-between">
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="text-xs font-bold text-slate-900">{c.subject?.code}</span>
                        <span className="text-xs text-slate-600">— {c.subject?.title}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1 flex items-center space-x-3">
                        <span>Head: <strong>{c.name}</strong></span>
                        <span>Type: {c.componentType}</span>
                        <span>Max Marks: <strong>{c.maxMarks}</strong></span>
                      </div>
                    </div>
                  </div>
                ))}

                {sessionComponents.length === 0 && (
                  <div className="p-8 text-center text-slate-500 text-xs">
                    No assessment heads configured for this session yet.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB: GRADE CARDS & PUBLICATION GATE (PRESERVED)
         ========================================================================= */}
      {/* =========================================================================
          TAB: GRADE CARDS & PUBLICATION GATE (Milestone 2C Phase 4)
         ========================================================================= */}
      {activeTab === "gradecards" && (
        <div className="space-y-6">
          {/* Cohort Selection & Action Bar */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              {/* Exam Session Filter */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Exam Session</label>
                <select
                  value={selectedSessionId}
                  onChange={(e) => {
                    setSelectedSessionId(e.target.value);
                    if (e.target.value && moderationSemesterId) {
                      handleCheckReadiness(e.target.value, moderationSemesterId);
                    }
                  }}
                  className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-medium"
                >
                  {examSessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.sessionCode})
                    </option>
                  ))}
                </select>
              </div>

              {/* Academic Programme Filter */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Academic Programme</label>
                <select
                  value={gradeCardProgrammeId}
                  onChange={(e) => {
                    const nextProgId = e.target.value;
                    setGradeCardProgrammeId(nextProgId);
                    const progSems = nextProgId ? semesters.filter((s) => s.programmeId === nextProgId) : semesters;
                    const nextSemId = progSems.length > 0 ? progSems[0].id : "";
                    setModerationSemesterId(nextSemId);
                    setGradeCardSubjectId("");
                    if (selectedSessionId && nextSemId) {
                      handleCheckReadiness(selectedSessionId, nextSemId);
                    }
                  }}
                  className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-medium"
                >
                  <option value="">All Programmes</option>
                  {programmes.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Semester Filter */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Semester</label>
                <select
                  value={moderationSemesterId}
                  onChange={(e) => {
                    const nextSemId = e.target.value;
                    setModerationSemesterId(nextSemId);
                    setGradeCardSubjectId("");
                    if (selectedSessionId && nextSemId) {
                      handleCheckReadiness(selectedSessionId, nextSemId);
                    }
                  }}
                  className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-medium"
                >
                  <option value="">All Semesters</option>
                  {filteredGradeCardSemesters.map((s: SemesterOption) => (
                    <option key={s.id} value={s.id}>
                      {s.programme?.code ? `${s.programme.code} — ` : ""}Semester {s.semesterNumber} ({s.termType})
                    </option>
                  ))}
                </select>
              </div>

              {/* Course / Subject Filter */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Course / Subject</label>
                <select
                  value={gradeCardSubjectId}
                  onChange={(e) => setGradeCardSubjectId(e.target.value)}
                  className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-medium"
                >
                  <option value="">All Courses</option>
                  {filteredGradeCardSubjects.map((sub: SubjectOption) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.code} — {sub.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center space-x-2 mt-4">
                <button
                  onClick={() => handleCheckReadiness()}
                  disabled={isPending}
                  className="px-3.5 py-2 text-xs font-bold bg-slate-100 text-slate-800 hover:bg-slate-200 rounded-xl transition-all shadow-xs cursor-pointer flex items-center space-x-1.5"
                >
                  <Icon name="check-circle" className="w-4 h-4 text-slate-600" />
                  <span>Check Batch Readiness</span>
                </button>

                <button
                  onClick={() => setShowPolicyModal(true)}
                  className="px-3.5 py-2 text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 rounded-xl transition-all shadow-xs cursor-pointer flex items-center space-x-1.5"
                >
                  <Icon name="cog" className="w-4 h-4 text-amber-600" />
                  <span>
                    {officialPolicyStatus.hasOfficialPolicy
                      ? `Policy: ${officialPolicyStatus.policyCode || "OFFICIAL"} (v${officialPolicyStatus.policyVersion ?? 1} Approved)`
                      : `Policy: ${compilationPolicy.policyVersion} (Unratified Prototype)`}
                  </span>
                </button>

                <button
                  onClick={() => handleCompileResults(allowProvisionalSim)}
                  disabled={isPending || (!allowProvisionalSim && !officialPolicyStatus.hasOfficialPolicy)}
                  title={!allowProvisionalSim && !officialPolicyStatus.hasOfficialPolicy ? "Official compilation blocked: Academic Council policy ratification pending. Check 'Allow Provisional Simulation' for draft testing." : allowProvisionalSim ? "Run provisional draft calculation." : "Run official compilation using approved institutional policy."}
                  className={`px-4 py-2 text-xs font-bold rounded-xl transition-all shadow-xs flex items-center space-x-1.5 ${allowProvisionalSim || officialPolicyStatus.hasOfficialPolicy
                    ? "bg-[#1657D9] text-white hover:bg-blue-700 cursor-pointer"
                    : "bg-slate-200 text-slate-500 cursor-not-allowed"
                    }`}
                >
                  <Icon name="chart-bar" className="w-4 h-4" />
                  <span>
                    {isPending
                      ? "Compiling..."
                      : allowProvisionalSim
                        ? "Run Provisional Simulation (Draft)"
                        : officialPolicyStatus.hasOfficialPolicy
                          ? "Run Official Compilation"
                          : "Official Compilation Blocked (Pending Policy)"}
                  </span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center space-x-2 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowProvisionalSim}
                  onChange={(e) => setAllowProvisionalSim(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-0"
                />
                <span className="text-[11px] font-medium">Allow Provisional Simulation</span>
              </label>

              <button
                id="exam-approve-results-btn"
                onClick={() => setShowApproveResultsConfirm(true)}
                disabled={
                  isPending ||
                  !officialPolicyStatus.hasOfficialPolicy ||
                  !moderationSemesterId ||
                  !studentSummaries.some((s) => s.approvalStatus === "DRAFT")
                }
                title={
                  !officialPolicyStatus.hasOfficialPolicy
                    ? "Requires an approved institutional policy."
                    : "Approve compiled DRAFT results before publication."
                }
                className="px-4 py-2 text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 rounded-xl transition-all shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-1.5"
              >
                <Icon name="check-circle" className="w-4 h-4" />
                <span>Approve Semester Results</span>
              </button>

              <button
                id="exam-publish-results-btn"
                onClick={() => setShowPublishConfirm(true)}
                disabled={
                  isPending ||
                  !officialPolicyStatus.hasOfficialPolicy ||
                  !moderationSemesterId ||
                  !studentSummaries.some((s) => s.approvalStatus === "APPROVED" && !s.isPublished) ||
                  (officialPolicyStatus.publicationAuthorityRole === "SYSTEM_ADMIN" && userRole !== "SYSTEM_ADMIN")
                }
                title={
                  officialPolicyStatus.publicationAuthorityRole === "SYSTEM_ADMIN" && userRole !== "SYSTEM_ADMIN"
                    ? "Publication is restricted to Principal (SYSTEM_ADMIN) by active policy."
                    : !moderationSemesterId || !studentSummaries.some((s) => s.approvalStatus === "APPROVED" && !s.isPublished)
                      ? "Compile and approve semester results before publishing."
                      : "Authorize and publish approved semester results."
                }
                className="px-4 py-2 text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 rounded-xl transition-all shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-1.5"
              >
                <Icon name="award" className="w-4 h-4" />
                <span>Authorize & Publish Dossiers</span>
              </button>
            </div>
          </div>

          {/* Division Batch Readiness Pre-flight Status Card */}
          {compilationReadiness && (
            <div
              className={`p-5 rounded-2xl border transition-all ${compilationReadiness.isReadyForOfficialCompilation
                ? "bg-emerald-50/70 border-emerald-200 text-emerald-950"
                : "bg-amber-50/70 border-amber-200 text-amber-950"
                }`}
            >
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <div className="flex items-center space-x-2">
                    <Icon
                      name={compilationReadiness.isReadyForOfficialCompilation ? "check-circle" : "alert-circle"}
                      className={`w-5 h-5 ${compilationReadiness.isReadyForOfficialCompilation ? "text-emerald-600" : "text-amber-600"
                        }`}
                    />
                    <h4 className="text-sm font-bold">
                      {compilationReadiness.isReadyForOfficialCompilation
                        ? "Division Assessment Readiness: 100% Approved"
                        : `Division Assessment Readiness: ${compilationReadiness.unapprovedBatchesCount} Batches Pending HOD Approval`}
                    </h4>
                  </div>
                  <p className="text-xs opacity-90 leading-relaxed">
                    {compilationReadiness.isReadyForOfficialCompilation
                      ? `All ${compilationReadiness.totalRequiredBatches} division assessment batches for ${compilationReadiness.programmeName} (Semester ${compilationReadiness.semesterNumber}) have been moderated and APPROVED by HOD. The cohort is cleared for official result compilation.`
                      : `Official semester result compilation requires all division assessment batches to be formally APPROVED by HOD. Currently ${compilationReadiness.approvedBatchesCount} of ${compilationReadiness.totalRequiredBatches} batches are approved.`}
                  </p>
                </div>

                <div className="flex items-center space-x-4 text-xs font-mono">
                  <div className="text-center px-3 py-1.5 rounded-xl bg-white/70 border border-current/10">
                    <div className="text-[10px] uppercase font-sans font-bold opacity-70">Enrolled</div>
                    <div className="text-base font-bold">{compilationReadiness.totalEnrolledStudents}</div>
                  </div>
                  <div className="text-center px-3 py-1.5 rounded-xl bg-white/70 border border-current/10">
                    <div className="text-[10px] uppercase font-sans font-bold opacity-70">Approved</div>
                    <div className="text-base font-bold text-emerald-700">{compilationReadiness.approvedBatchesCount}</div>
                  </div>
                  <div className="text-center px-3 py-1.5 rounded-xl bg-white/70 border border-current/10">
                    <div className="text-[10px] uppercase font-sans font-bold opacity-70">Unapproved</div>
                    <div className="text-base font-bold text-amber-700">{compilationReadiness.unapprovedBatchesCount}</div>
                  </div>
                </div>
              </div>

              {/* Unapproved Batches List */}
              {!compilationReadiness.isReadyForOfficialCompilation && compilationReadiness.unapprovedBatches.length > 0 && (
                <div className="mt-4 pt-3 border-t border-amber-200/60">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-amber-900 mb-2">
                    Unapproved Division Batches (Blocking Official Compilation):
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                    {compilationReadiness.unapprovedBatches.map((b, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl bg-white/80 border border-amber-200/80 flex items-center justify-between"
                      >
                        <div>
                          <div className="font-bold text-slate-800">
                            {b.subjectCode} — {b.componentName}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Division: <strong>{b.divisionName}</strong> {b.responsibleFacultyName ? `(${b.responsibleFacultyName})` : ""}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 text-[9px] font-bold rounded ${b.status === "MODERATED"
                            ? "bg-purple-100 text-purple-800"
                            : b.status === "SUBMITTED"
                              ? "bg-blue-100 text-blue-800"
                              : "bg-slate-100 text-slate-700"
                            }`}
                        >
                          {b.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Compilation Result Cohort Statistics Cards */}
          {compilationStats && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="p-3.5 rounded-xl bg-white border border-slate-200 shadow-2xs text-center">
                <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Total Evaluated</div>
                <div className="text-xl font-bold text-slate-900 font-mono mt-0.5">{compilationStats.total}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 shadow-2xs text-center">
                <div className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider">Passed</div>
                <div className="text-xl font-bold text-emerald-800 font-mono mt-0.5">{compilationStats.passed}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 shadow-2xs text-center">
                <div className="text-[10px] font-bold text-blue-700 uppercase tracking-wider">ATKT Eligible</div>
                <div className="text-xl font-bold text-blue-800 font-mono mt-0.5">{compilationStats.atkt}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 shadow-2xs text-center">
                <div className="text-[10px] font-bold text-rose-700 uppercase tracking-wider">Failed</div>
                <div className="text-xl font-bold text-rose-800 font-mono mt-0.5">{compilationStats.failed}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 shadow-2xs text-center">
                <div className="text-[10px] font-bold text-amber-700 uppercase tracking-wider">Withheld</div>
                <div className="text-xl font-bold text-amber-800 font-mono mt-0.5">{compilationStats.withheld}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 shadow-2xs text-center">
                <div className="text-[10px] font-bold text-slate-600 uppercase tracking-wider">Incomplete</div>
                <div className="text-xl font-bold text-slate-700 font-mono mt-0.5">{compilationStats.incomplete}</div>
              </div>
            </div>
          )}

          {/* Student Dossiers List */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center space-x-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">Official Result Dossiers</h3>
                <span className="text-[11px] text-slate-500 font-medium">
                  Click any student row to inspect subject breakdowns and marks provenance
                </span>
                {isLoadingGradeCards && (
                  <span className="text-[11px] font-semibold text-blue-600 flex items-center space-x-1">
                    <Icon name="arrow-path" className="w-3.5 h-3.5 animate-spin" />
                    <span>Updating dossiers...</span>
                  </span>
                )}
              </div>
              <ModuleSearchInput
                value={gradeCardSearch}
                onChange={setGradeCardSearch}
                placeholder="Search PRN, roll, or name..."
                ariaLabel="Search examination grade cards"
                className="w-full sm:w-80 min-w-0"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 font-bold uppercase text-[10px] tracking-wider border-b border-slate-200">
                    <th className="px-4 py-3">Roll No</th>
                    <th className="px-4 py-3">PRN</th>
                    <th className="px-4 py-3">Candidate</th>
                    <th className="px-4 py-3 text-right">Total Marks</th>
                    <th className="px-4 py-3 text-right">Percentage</th>
                    <th className="px-4 py-3 text-center">SGPA</th>
                    <th className="px-4 py-3 text-center">Grade</th>
                    <th className="px-4 py-3 text-center">Result Status</th>
                    <th className="px-4 py-3 text-center">Version</th>
                    <th className="px-4 py-3 text-center">Publication Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {studentSummaries
                    .filter(
                      (s) =>
                        !gradeCardSearch.trim() ||
                        s.student?.rollNumber?.toLowerCase().includes(gradeCardSearch.toLowerCase()) ||
                        s.student?.prn?.toLowerCase().includes(gradeCardSearch.toLowerCase()) ||
                        s.student?.fullName?.toLowerCase().includes(gradeCardSearch.toLowerCase())
                    )
                    .map((sum) => (
                      <tr
                        key={sum.id}
                        onClick={() => {
                          setSelectedStudentSummary(sum);
                          setShowCandidateDossierModal(true);
                        }}
                        className="hover:bg-blue-50/50 transition-colors cursor-pointer"
                      >
                        <td className="px-4 py-3 font-mono font-bold text-slate-900">{sum.student?.rollNumber}</td>
                        <td className="px-4 py-3 font-mono text-slate-600">{sum.student?.prn}</td>
                        <td className="px-4 py-3 font-bold text-slate-900">{sum.student?.fullName}</td>
                        <td className="px-4 py-3 text-right font-mono">
                          {sum.totalMarksObtained} / {sum.totalMaxMarks}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold">{sum.percentage}%</td>
                        <td className="px-4 py-3 text-center font-mono font-bold text-[#1657D9]">
                          {sum.sgpa?.toFixed(2) ?? "—"}
                        </td>
                        <td className="px-4 py-3 text-center font-bold text-slate-800">{sum.letterGrade ?? "—"}</td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold rounded ${sum.resultStatus === "PASSED"
                              ? "bg-emerald-100 text-emerald-800"
                              : sum.resultStatus === "ATKT"
                                ? "bg-blue-100 text-blue-800"
                                : sum.resultStatus === "WITHHELD"
                                  ? "bg-amber-100 text-amber-800"
                                  : sum.resultStatus === "INCOMPLETE"
                                    ? "bg-slate-100 text-slate-700"
                                    : "bg-rose-100 text-rose-800"
                              }`}
                          >
                            {sum.resultStatus}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center font-mono text-[11px] text-slate-500 font-semibold">
                          v{(sum as unknown as { calculationVersion?: number }).calculationVersion || 1}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold rounded ${sum.approvalStatus === "PUBLISHED" || sum.isPublished
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-amber-100 text-amber-800"
                              }`}
                          >
                            {sum.approvalStatus === "PUBLISHED" || sum.isPublished ? "PUBLISHED" : "UNPUBLISHED"}
                          </span>
                        </td>
                      </tr>
                    ))}

                  {studentSummaries.length === 0 && (
                    <tr>
                      <td colSpan={10} className="px-4 py-12 text-center">
                        <div className="max-w-md mx-auto space-y-2">
                          <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center mx-auto text-slate-400">
                            <Icon name="academic-cap" className="w-5 h-5" />
                          </div>
                          <div className="text-xs font-bold text-slate-700">No Student Dossiers Match Active Filters</div>
                          <div className="text-[11px] text-slate-500">
                            No result summaries found for the selected session, programme cohort, semester, and course filters. Ensure division batches have been approved and compiled for this cohort.
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODALS & DRAWERS
         ========================================================================= */}

      {/* Modal: Batch Moderation Justification */}
      {showBatchModerationModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl border border-slate-200">
            <div className="flex items-center space-x-3 text-purple-700">
              <Icon name="award" className="w-6 h-6" />
              <h3 className="text-base font-bold text-slate-900">Commit HOD Moderation Adjustments</h3>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Recording moderation adjustments creates an immutable audit trail for every modified student mark and transitions this division assessment batch to <strong>MODERATED</strong> status.
            </p>

            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-700 uppercase">
                Institutional Justification Reason <span className="text-rose-500">*</span>
              </label>
              <textarea
                value={batchModerationReason}
                onChange={(e) => setBatchModerationReason(e.target.value)}
                placeholder="State rationale for marks moderation (e.g. standard deviation normalization, rubric alignment, answer script review)..."
                rows={3}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 text-slate-900"
              />
              <span className="text-[10px] text-slate-400">Minimum 5 characters required.</span>
            </div>

            <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowBatchModerationModal(false)}
                className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveModeration}
                disabled={isPending || batchModerationReason.trim().length < 5}
                className="px-4 py-2 rounded-xl bg-purple-600 text-white text-xs font-bold hover:bg-purple-700 cursor-pointer disabled:opacity-50"
              >
                {isPending ? "Persisting..." : "Save & Set MODERATED"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Approve Division Batch */}
      {showApproveConfirmModal && selectedSubmission && moderationSubmissionDetails && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl border border-slate-200">
            <div className="flex items-center space-x-3 text-emerald-600">
              <Icon name="check-circle" className="w-6 h-6" />
              <h3 className="text-base font-bold text-slate-900">Approve Division Assessment Batch</h3>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              You are formally approving assessment marks for:
            </p>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
              <div>Subject: <strong>{selectedSubmission.subjectCode} — {selectedSubmission.subjectTitle}</strong></div>
              <div>Division: <strong>{selectedSubmission.divisionName}</strong> ({moderationRoster.length} candidates)</div>
              <div>Component: <strong>{selectedSubmission.componentName}</strong></div>
              <div>Current Status: <strong>{moderationSubmissionDetails.status}</strong></div>
            </div>

            <div className="text-xs text-amber-800 bg-amber-50 p-3 rounded-xl border border-amber-200">
              <strong>Institutional Boundary Notice:</strong> Approving this division batch locks the marks against further faculty or HOD modification. Official semester result publication to students remains separate and strictly governed by Principal authorization.
            </div>

            <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowApproveConfirmModal(false)}
                className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApproveBatch}
                disabled={isPending}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
              >
                {isPending ? "Approving..." : "Confirm HOD Approval"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Reopen Division Batch */}
      {showReopenConfirmModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl border border-slate-200">
            <div className="flex items-center space-x-3 text-rose-600">
              <Icon name="refresh" className="w-6 h-6" />
              <h3 className="text-base font-bold text-slate-900">Reopen Division Assessment Batch</h3>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Reopening this batch will reset its lifecycle status back to <strong>DRAFT</strong>, unlocking mark entries for responsible faculty to revise and resubmit.
            </p>

            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-700 uppercase">
                Mandatory Reopening Rationale <span className="text-rose-500">*</span>
              </label>
              <textarea
                value={reopenReasonText}
                onChange={(e) => setReopenReasonText(e.target.value)}
                placeholder="Explain why this assessment batch is being returned to faculty (e.g. discrepancy in practical marks, missing attendance exemptions)..."
                rows={3}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 text-slate-900"
              />
              <span className="text-[10px] text-slate-400">Minimum 5 characters required.</span>
            </div>

            <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowReopenConfirmModal(false)}
                className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleReopenBatch}
                disabled={isPending || reopenReasonText.trim().length < 5}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 cursor-pointer disabled:opacity-50"
              >
                {isPending ? "Reopening..." : "Confirm Reopen to DRAFT"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Student Revision Audits History */}
      {inspectedStudentAudits && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Mark Revision Audit History</h3>
                <p className="text-xs text-slate-500">
                  {inspectedStudentAudits.fullName} ({inspectedStudentAudits.rollNumber})
                </p>
              </div>
              <button
                onClick={() => setInspectedStudentAudits(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 max-h-80 overflow-y-auto">
              {inspectedStudentAudits.revisionAudits && inspectedStudentAudits.revisionAudits.length > 0 ? (
                inspectedStudentAudits.revisionAudits.map((ra) => (
                  <div key={ra.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 text-xs space-y-1">
                    <div className="flex items-center justify-between font-bold text-slate-800">
                      <span>
                        Score: {ra.previousScore ?? "—"} → <strong className="text-purple-700">{ra.newScore}</strong>
                      </span>
                      <span className="text-[10px] text-slate-500 font-normal">
                        {new Date(ra.revisedAt).toLocaleString()}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600">
                      Revised by: <strong>{ra.revisedByName}</strong> ({ra.revisedByRole})
                    </div>
                    <div className="text-[11px] text-slate-700 bg-white p-2 rounded border border-slate-100 mt-1">
                      Reason: <em>{ra.reason}</em>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-500 text-center py-4">No revisions recorded for this student.</p>
              )}
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setInspectedStudentAudits(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Batch Lifecycle Audit History */}
      {showLifecycleAuditModal && moderationSubmissionDetails && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Batch Lifecycle Audit Log</h3>
                <p className="text-xs text-slate-500">
                  Submission ID: {moderationSubmissionDetails.id}
                </p>
              </div>
              <button
                onClick={() => setShowLifecycleAuditModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 max-h-96 overflow-y-auto">
              {moderationSubmissionDetails.lifecycleAudits && moderationSubmissionDetails.lifecycleAudits.length > 0 ? (
                moderationSubmissionDetails.lifecycleAudits.map((la) => (
                  <div key={la.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 text-xs space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 flex items-center space-x-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-mono">{la.action}</span>
                        <span>{la.fromStatus ? `${la.fromStatus} → ${la.toStatus}` : `Status: ${la.toStatus}`}</span>
                      </span>
                      <span className="text-[10px] text-slate-500">
                        {new Date(la.performedAt).toLocaleString()}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-600">
                      Actor: <strong>{la.performedBy.fullName}</strong> ({la.performedBy.role})
                    </div>

                    {la.reason && (
                      <div className="text-[11px] text-slate-700 bg-white p-2 rounded border border-slate-100">
                        Reason: <em>{la.reason}</em>
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-500 text-center py-4">No lifecycle audits recorded.</p>
              )}
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowLifecycleAuditModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Approve Semester Results */}
      {showApproveResultsConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl border border-slate-200">
            <div className="flex items-center space-x-3 text-indigo-600">
              <Icon name="check-circle" className="w-6 h-6" />
              <h3 className="text-base font-bold text-slate-900">Approve Compiled Semester Results</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              This transitions all complete compiled <strong>DRAFT</strong> semester results for the selected cohort to{" "}
              <strong>APPROVED</strong> status so the Principal can publish them to student portals.
            </p>
            <div className="flex justify-end space-x-2 pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowApproveResultsConfirm(false)}
                className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApproveResults}
                disabled={isPending}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-all cursor-pointer disabled:opacity-50"
              >
                {isPending ? "Approving..." : "Confirm & Approve Results"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Publish Confirmation (Preserved) */}
      {showPublishConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl border border-slate-200">
            <div className="flex items-center space-x-3 text-amber-600">
              <Icon name="award" className="w-6 h-6" />
              <h3 className="text-base font-bold text-slate-900">Official Result Publication Confirmation</h3>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              You are about to publish examination results for <strong>{currentSession?.name}</strong>. Upon publication by authorized authorities:
            </p>

            <ul className="text-xs text-slate-600 space-y-1 list-disc pl-5">
              <li>Raw marks roster will be permanently locked against regular edits.</li>
              <li>Official provisional grade cards will become visible to all enrolled students.</li>
              <li>Future score alterations will require post-publication amendment with mandatory audit records.</li>
            </ul>

            <div className="flex justify-end space-x-2 pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowPublishConfirm(false)}
                className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
              >
                Abort
              </button>
              <button
                type="button"
                onClick={handlePublishResults}
                disabled={isPending}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition-all cursor-pointer disabled:opacity-50"
              >
                {isPending ? "Publishing..." : "Confirm & Publish Results"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: New Exam Session (Preserved) */}
      {showNewSessionModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl border border-slate-200">
            <h3 className="text-base font-bold text-slate-900">Create Examination Session</h3>
            <form onSubmit={handleCreateSession} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Session Name</label>
                <input
                  type="text"
                  placeholder="e.g. Winter 2026 Regular Examinations"
                  value={newSessionForm.name}
                  onChange={(e) => setNewSessionForm({ ...newSessionForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Session Code</label>
                  <input
                    type="text"
                    placeholder="e.g. W26-REG"
                    value={newSessionForm.sessionCode}
                    onChange={(e) => setNewSessionForm({ ...newSessionForm, sessionCode: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium uppercase font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Session Type</label>
                  <select
                    value={newSessionForm.sessionType}
                    onChange={(e) => setNewSessionForm({ ...newSessionForm, sessionType: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium"
                  >
                    <option value="REGULAR">Regular</option>
                    <option value="REMEDIAL">Remedial (ATKT)</option>
                    <option value="SPECIAL">Special / Supplementary</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Start Date</label>
                  <input
                    type="date"
                    value={newSessionForm.startDate}
                    onChange={(e) => setNewSessionForm({ ...newSessionForm, startDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">End Date</label>
                  <input
                    type="date"
                    value={newSessionForm.endDate}
                    onChange={(e) => setNewSessionForm({ ...newSessionForm, endDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium"
                    required
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowNewSessionModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="px-4 py-2 rounded-xl bg-[#1657D9] text-white text-xs font-bold hover:bg-blue-700 cursor-pointer disabled:opacity-50"
                >
                  {isPending ? "Creating..." : "Create Session"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: New Assessment Component (Preserved) */}
      {showNewComponentModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl border border-slate-200">
            <h3 className="text-base font-bold text-slate-900">Configure Assessment Component</h3>
            <form onSubmit={handleCreateComponent} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Subject</label>
                <select
                  value={newComponentForm.subjectId}
                  onChange={(e) => setNewComponentForm({ ...newComponentForm, subjectId: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium"
                  required
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>{s.code} — {s.title}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Component Name</label>
                <input
                  type="text"
                  value={newComponentForm.name}
                  onChange={(e) => setNewComponentForm({ ...newComponentForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Type</label>
                  <select
                    value={newComponentForm.componentType}
                    onChange={(e) =>
                      setNewComponentForm({
                        ...newComponentForm,
                        componentType: e.target.value as "THEORY_SEE" | "INTERNAL_IA" | "PRACTICAL_SEE" | "VIVA_VOCE",
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium"
                  >
                    <option value="THEORY_SEE">Theory (SEE)</option>
                    <option value="INTERNAL_IA">Internal (IA)</option>
                    <option value="PRACTICAL_SEE">Practical (SEE)</option>
                    <option value="VIVA_VOCE">Viva Voce</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Max Marks</label>
                  <input
                    type="number"
                    value={newComponentForm.maxMarks}
                    onChange={(e) => setNewComponentForm({ ...newComponentForm, maxMarks: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium"
                    required
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowNewComponentModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="px-4 py-2 rounded-xl bg-[#1657D9] text-white text-xs font-bold hover:bg-blue-700 cursor-pointer disabled:opacity-50"
                >
                  {isPending ? "Configuring..." : "Add Component"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal: Read-Only Institutional Policy Inspection */}
      {showPolicyModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2 text-slate-900">
                <Icon name="cog" className="w-5 h-5 text-indigo-600" />
                <h3 className="text-base font-bold text-slate-900">
                  {officialPolicyStatus.hasOfficialPolicy
                    ? `Active Examination Policy: ${officialPolicyStatus.policyCode || "OFFICIAL"} (v${officialPolicyStatus.policyVersion ?? 1})`
                    : "Examination Compilation Policy"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPolicyModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label="Close policy drawer"
              >
                ✕
              </button>
            </div>

            {!officialPolicyStatus.hasOfficialPolicy || !officialPolicyStatus.policyConfig ? (
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 space-y-2">
                <div className="font-bold flex items-center space-x-1.5">
                  <Icon name="exclamation-circle" className="w-4 h-4 text-amber-600" />
                  <span>No approved policy</span>
                </div>
                <p className="text-[11px] text-amber-800 leading-relaxed">
                  No approved examination compilation policy is ratified for this academic year. Official compilation and result publication remain blocked until an institutional policy is approved in Settings.
                </p>
                <div className="pt-1">
                  <Link
                    href="/modules/settings"
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1657D9] hover:underline"
                  >
                    Open Academic Council &amp; Policy Registry in Settings →
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-4 max-h-[65vh] overflow-y-auto pr-1 text-xs">
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-emerald-900">{officialPolicyStatus.policyTitle}</div>
                    <div className="text-[11px] text-emerald-800 font-mono">
                      Code: {officialPolicyStatus.policyCode} • Ratified Version: v{officialPolicyStatus.policyVersion ?? 1}
                      {officialPolicyStatus.policyConfig.policyVersion ? ` (${officialPolicyStatus.policyConfig.policyVersion})` : ""}
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[10px] font-bold uppercase">
                    Approved • Read-Only
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[11px] text-slate-500 font-semibold">Separate Passing Heads</div>
                    <div className="font-bold text-slate-900 mt-0.5">
                      {officialPolicyStatus.policyConfig.separatePassingHeads ? "Enabled (Required per component)" : "Disabled (Aggregate passing)"}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[11px] text-slate-500 font-semibold">Component Weights</div>
                    <div className="font-bold text-slate-900 mt-0.5">
                      {officialPolicyStatus.policyConfig.componentWeightsEnabled ? "Enabled" : "Disabled (Raw component marks)"}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[11px] text-slate-500 font-semibold">ATKT Threshold (Max Failed Subjects)</div>
                    <div className="font-bold text-slate-900 mt-0.5">
                      {officialPolicyStatus.policyConfig.atktMaxFailedSubjects}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[11px] text-slate-500 font-semibold">Publication Authority</div>
                    <div className="font-bold text-slate-900 mt-0.5 font-mono">
                      {officialPolicyStatus.policyConfig.publicationAuthorityRole}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[11px] text-slate-500 font-semibold">Cumulative CGPA</div>
                    <div className="font-bold text-slate-900 mt-0.5">
                      {officialPolicyStatus.policyConfig.cumulativeCgpaEnabled ? "Enabled" : "Disabled (Semester SGPA only)"}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[11px] text-slate-500 font-semibold">Grace Marks Rule</div>
                    <div className="font-bold text-slate-900 mt-0.5 font-mono">
                      {officialPolicyStatus.policyConfig.graceMarksRule}
                      {officialPolicyStatus.policyConfig.graceMarksParam ? ` (max ${officialPolicyStatus.policyConfig.graceMarksParam})` : ""}
                    </div>
                  </div>
                </div>

                {officialPolicyStatus.components && officialPolicyStatus.components.length > 0 && (
                  <div className="rounded-xl border border-slate-200 overflow-hidden">
                    <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 font-bold text-slate-700 text-[11px] uppercase tracking-wider">
                      Session Assessment Components
                    </div>
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50/70 text-[10px] uppercase text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="py-2 px-3">Subject</th>
                          <th className="py-2 px-3">Component</th>
                          <th className="py-2 px-3">Type</th>
                          <th className="py-2 px-3 text-right">Max</th>
                          <th className="py-2 px-3 text-right">Min Pass</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {officialPolicyStatus.components.map((c) => (
                          <tr key={c.id}>
                            <td className="py-2 px-3 font-medium text-slate-900">{c.subject.code}</td>
                            <td className="py-2 px-3 text-slate-700">{c.name}</td>
                            <td className="py-2 px-3 font-mono text-[11px] text-slate-500">{c.componentType}</td>
                            <td className="py-2 px-3 text-right font-mono font-semibold">{c.maxMarks}</td>
                            <td className="py-2 px-3 text-right font-mono">{c.minPassingMarks ?? "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {officialPolicyStatus.policyConfig.gradeScale && officialPolicyStatus.policyConfig.gradeScale.length > 0 && (
                  <div className="rounded-xl border border-slate-200 overflow-hidden">
                    <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 font-bold text-slate-700 text-[11px] uppercase tracking-wider">
                      Grade Scale
                    </div>
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50/70 text-[10px] uppercase text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="py-2 px-3">Grade</th>
                          <th className="py-2 px-3">Percentage Range</th>
                          <th className="py-2 px-3 text-right">Grade Points</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {[...officialPolicyStatus.policyConfig.gradeScale]
                          .sort((a, b) => b.minPercentage - a.minPercentage)
                          .map((band) => (
                            <tr key={`${band.letterGrade}-${band.minPercentage}`}>
                              <td className="py-1.5 px-3 font-bold text-slate-900">{band.letterGrade}</td>
                              <td className="py-1.5 px-3 font-mono text-slate-700">
                                {band.minPercentage}% – {band.maxPercentage}%
                              </td>
                              <td className="py-1.5 px-3 text-right font-mono font-semibold">{band.gradePoint}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowPolicyModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Candidate Result Dossier Drill-down */}
      {showCandidateDossierModal && selectedStudentSummary && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full p-6 space-y-4 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {selectedStudentSummary.student?.fullName || selectedStudentSummary.fullName}
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  Roll: {selectedStudentSummary.student?.rollNumber || selectedStudentSummary.rollNumber} | PRN: {selectedStudentSummary.student?.prn}
                </p>
              </div>
              <button
                onClick={() => setShowCandidateDossierModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Performance Overview Chips */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <div>
                <div className="text-[10px] text-slate-500 uppercase font-bold">Total Marks</div>
                <div className="text-sm font-bold font-mono text-slate-900">
                  {selectedStudentSummary.totalMarksObtained} / {selectedStudentSummary.totalMaxMarks} ({selectedStudentSummary.percentage}%)
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 uppercase font-bold">CBCS SGPA</div>
                <div className="text-sm font-bold font-mono text-[#1657D9]">
                  {selectedStudentSummary.sgpa?.toFixed(2) ?? "—"}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 uppercase font-bold">Overall Grade</div>
                <div className="text-sm font-bold text-slate-900">
                  {selectedStudentSummary.letterGrade ?? "—"}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 uppercase font-bold">Classification</div>
                <span
                  className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded mt-0.5 ${selectedStudentSummary.resultStatus === "PASSED"
                    ? "bg-emerald-100 text-emerald-800"
                    : selectedStudentSummary.resultStatus === "ATKT"
                      ? "bg-blue-100 text-blue-800"
                      : "bg-rose-100 text-rose-800"
                    }`}
                >
                  {selectedStudentSummary.resultStatus}
                </span>
              </div>
            </div>

            {/* Subject-wise Results Breakdown */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">Subject-wise Evaluation Breakdown</h4>
              <div className="max-h-60 overflow-y-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 font-bold uppercase text-[10px] border-b border-slate-200">
                      <th className="px-3 py-2">Subject</th>
                      <th className="px-3 py-2 text-right">Marks</th>
                      <th className="px-3 py-2 text-center">Credits</th>
                      <th className="px-3 py-2 text-center">Grade Point</th>
                      <th className="px-3 py-2 text-center">Grade</th>
                      <th className="px-3 py-2 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(gradeCardSubjectId
                      ? selectedStudentSummary.subjectResults?.filter((sr) => sr.subjectId === gradeCardSubjectId)
                      : selectedStudentSummary.subjectResults
                    )?.map((sr, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50">
                        <td className="px-3 py-2 font-medium">
                          {sr.subject?.code || sr.subjectId} — {sr.subject?.title || ""}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">
                          {sr.totalMarksObtained ?? "—"} / {sr.totalMaxMarks}
                        </td>
                        <td className="px-3 py-2 text-center font-mono">{sr.credits}</td>
                        <td className="px-3 py-2 text-center font-mono font-bold">{sr.gradePoint ?? "—"}</td>
                        <td className="px-3 py-2 text-center font-bold">{sr.letterGrade ?? "—"}</td>
                        <td className="px-3 py-2 text-center">
                          <span
                            className={`px-1.5 py-0.5 text-[9px] font-bold rounded ${sr.status === "PASS"
                              ? "bg-emerald-100 text-emerald-800"
                              : sr.status === "ABSENT"
                                ? "bg-rose-100 text-rose-800"
                                : "bg-amber-100 text-amber-800"
                              }`}
                          >
                            {sr.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {(!selectedStudentSummary.subjectResults || selectedStudentSummary.subjectResults.length === 0) && (
                      <tr>
                        <td colSpan={6} className="px-3 py-4 text-center text-slate-400 text-xs">
                          No individual subject records available.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex justify-between items-center pt-3 border-t border-slate-100">
              <span className="text-[11px] text-slate-400 font-mono">
                Calculation Version: v{(selectedStudentSummary as unknown as { calculationVersion?: number }).calculationVersion || 1}
              </span>
              <button
                type="button"
                onClick={() => setShowCandidateDossierModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200 cursor-pointer"
              >
                Close Dossier
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
