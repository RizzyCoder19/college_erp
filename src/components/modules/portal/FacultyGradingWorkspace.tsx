"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { Icon } from "@/components/common/Icon";
import {
  getFacultyAssessmentAssignmentsAction,
  getDivisionRosterAction,
  saveDivisionDraftMarksAction,
  submitDivisionMarksAction,
} from "@/lib/actions/examinations";
import { FacultyAssessmentCardDTO, DivisionRosterItem, DivisionSubmissionDetails } from "@/lib/dal/assessmentDivisionRepository";
import { MarkEntryPayload } from "@/lib/services/assessmentDivisionService";

export const FacultyGradingWorkspace: React.FC = () => {
  // Assessment Cards state
  const [cards, setCards] = useState<FacultyAssessmentCardDTO[] | null>(null);
  const [isLoadingCards, setIsLoadingCards] = useState<boolean>(true);
  const [cardsError, setCardsError] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Selected Batch Grading Sheet state
  const [selectedCard, setSelectedCard] = useState<FacultyAssessmentCardDTO | null>(null);
  const [roster, setRoster] = useState<DivisionRosterItem[] | null>(null);
  const [submissionDetails, setSubmissionDetails] = useState<DivisionSubmissionDetails | null>(null);
  const [isLoadingRoster, setIsLoadingRoster] = useState<boolean>(false);
  const [rosterError, setRosterError] = useState<string | null>(null);
  const rosterReqRef = useRef(0);

  // In-memory edits
  const [marksMap, setMarksMap] = useState<Record<string, { marks: number | null; status: string; remarks: string }>>({});
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);
  const [isSavingDraft, setIsSavingDraft] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [actionSuccessMessage, setActionSuccessMessage] = useState<string | null>(null);
  const [actionErrorMessage, setActionErrorMessage] = useState<string | null>(null);

  // Modals
  const [isSubmitConfirmOpen, setIsSubmitConfirmOpen] = useState<boolean>(false);
  const [incompleteModalOpen, setIncompleteModalOpen] = useState<boolean>(false);
  const [incompleteList, setIncompleteList] = useState<string[]>([]);

  // Load faculty assigned cards
  const loadCards = useCallback(async () => {
    setIsLoadingCards(true);
    setCardsError(null);
    try {
      const res = await getFacultyAssessmentAssignmentsAction();
      if (res.success && res.data) {
        setCards(res.data);
      } else {
        setCardsError(res.error || "Failed to load assessment assignments.");
      }
    } catch (err) {
      setCardsError(err instanceof Error ? err.message : "Network error");
    } finally {
      setIsLoadingCards(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    void getFacultyAssessmentAssignmentsAction().then((res) => {
      if (!isMounted) return;
      if (res.success && res.data) {
        setCards(res.data);
      } else {
        setCardsError(res.error || "Failed to load assessment assignments.");
      }
      setIsLoadingCards(false);
    }).catch((err) => {
      if (!isMounted) return;
      setCardsError(err instanceof Error ? err.message : "Network error");
      setIsLoadingCards(false);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  // Load roster for selected card
  const handleSelectCard = async (card: FacultyAssessmentCardDTO) => {
    if (hasUnsavedChanges) {
      const confirmLeave = window.confirm(
        "You have unsaved marks on this grading sheet. If you switch batches now, unsaved changes will be lost. Proceed?"
      );
      if (!confirmLeave) return;
    }

    const reqId = ++rosterReqRef.current;
    setSelectedCard(card);
    setRoster(null);
    setSubmissionDetails(null);
    setMarksMap({});
    setIsLoadingRoster(true);
    setRosterError(null);
    setActionSuccessMessage(null);
    setActionErrorMessage(null);
    setHasUnsavedChanges(false);

    try {
      const res = await getDivisionRosterAction(card.componentId, card.divisionId);
      if (reqId !== rosterReqRef.current) return;
      if (res.success && res.data) {
        setRoster(res.data.roster);
        setSubmissionDetails(res.data.submission);

        // Populate local state
        const initialMap: Record<string, { marks: number | null; status: string; remarks: string }> = {};
        for (const item of res.data.roster) {
          initialMap[item.studentId] = {
            marks: item.marksObtained,
            status: item.entryStatus || "PENDING",
            remarks: item.remarks || "",
          };
        }
        setMarksMap(initialMap);
      } else {
        setRosterError(res.error || "Failed to load division roster.");
      }
    } catch (err) {
      if (reqId !== rosterReqRef.current) return;
      setRosterError(err instanceof Error ? err.message : "Network error");
    } finally {
      if (reqId === rosterReqRef.current) {
        setIsLoadingRoster(false);
      }
    }
  };

  const handleBackToOverview = () => {
    if (hasUnsavedChanges) {
      const confirmLeave = window.confirm("You have unsaved changes. Leave without saving?");
      if (!confirmLeave) return;
    }
    ++rosterReqRef.current;
    setSelectedCard(null);
    setRoster(null);
    setSubmissionDetails(null);
    setMarksMap({});
    setIsLoadingRoster(false);
    setHasUnsavedChanges(false);
    loadCards();
  };

  // Mark input handlers
  const handleMarkChange = (studentId: string, valueStr: string) => {
    const val = valueStr === "" ? null : parseFloat(valueStr);
    setMarksMap((prev) => {
      const current = prev[studentId] || { marks: null, status: "PENDING", remarks: "" };
      let newStatus = current.status;
      if (val !== null && !isNaN(val) && (current.status === "PENDING" || current.status === "ABSENT")) {
        newStatus = "ENTERED";
      }
      return {
        ...prev,
        [studentId]: {
          ...current,
          marks: isNaN(val as number) ? null : val,
          status: newStatus,
        },
      };
    });
    setHasUnsavedChanges(true);
    setActionSuccessMessage(null);
  };

  const handleStatusChange = (studentId: string, newStatus: string) => {
    setMarksMap((prev) => {
      const current = prev[studentId] || { marks: null, status: "PENDING", remarks: "" };
      let marksVal = current.marks;
      if (newStatus === "ABSENT") {
        marksVal = 0;
      }
      return {
        ...prev,
        [studentId]: {
          ...current,
          status: newStatus,
          marks: marksVal,
        },
      };
    });
    setHasUnsavedChanges(true);
    setActionSuccessMessage(null);
  };

  const handleRemarksChange = (studentId: string, remarks: string) => {
    setMarksMap((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || { marks: null, status: "PENDING", remarks: "" }),
        remarks,
      },
    }));
    setHasUnsavedChanges(true);
  };

  // Draft Save Handler
  const handleSaveDraft = async () => {
    if (!selectedCard || !submissionDetails) return;
    setIsSavingDraft(true);
    setActionErrorMessage(null);
    setActionSuccessMessage(null);

    const entries: MarkEntryPayload[] = Object.entries(marksMap).map(([studentId, data]) => ({
      studentId,
      marksObtained: data.marks,
      entryStatus: data.status as MarkEntryPayload["entryStatus"],
      remarks: data.remarks || null,
    }));

    try {
      const res = await saveDivisionDraftMarksAction({
        componentId: selectedCard.componentId,
        divisionId: selectedCard.divisionId,
        expectedVersion: submissionDetails.version,
        entries,
      });

      if (res.success && res.data) {
        setSubmissionDetails(res.data.submission);
        setHasUnsavedChanges(false);
        setActionSuccessMessage(`Draft marks successfully saved (v${res.data.submission.version}).`);
        setTimeout(() => setActionSuccessMessage(null), 4000);
      } else {
        setActionErrorMessage(res.error || "Failed to save draft marks.");
      }
    } catch (err) {
      setActionErrorMessage(err instanceof Error ? err.message : "Network error");
    } finally {
      setIsSavingDraft(false);
    }
  };

  // Submit Handler
  const handleInitiateSubmit = () => {
    if (!selectedCard || !roster) return;

    // Check for incomplete or unentered students
    const missing: string[] = [];
    for (const item of roster) {
      const entry = marksMap[item.studentId];
      if (!entry || entry.status === "PENDING" || (entry.status !== "ABSENT" && entry.status !== "EXEMPT" && entry.status !== "MEDICAL_LEAVE" && entry.marks === null)) {
        missing.push(`${item.rollNumber} - ${item.fullName}`);
      }
    }

    if (missing.length > 0) {
      setIncompleteList(missing);
      setIncompleteModalOpen(true);
      return;
    }

    // Check out of range marks
    for (const item of roster) {
      const entry = marksMap[item.studentId];
      if (entry && entry.marks !== null && (entry.marks < 0 || entry.marks > selectedCard.maxMarks)) {
        setActionErrorMessage(`Student ${item.rollNumber} has an invalid mark (${entry.marks}). Max allowable is ${selectedCard.maxMarks}.`);
        return;
      }
    }

    setIsSubmitConfirmOpen(true);
  };

  const handleConfirmSubmit = async () => {
    if (!selectedCard || !submissionDetails) return;
    setIsSubmitting(true);
    setActionErrorMessage(null);
    setActionSuccessMessage(null);
    setIsSubmitConfirmOpen(false);

    const entries: MarkEntryPayload[] = Object.entries(marksMap).map(([studentId, data]) => ({
      studentId,
      marksObtained: data.marks,
      entryStatus: data.status as MarkEntryPayload["entryStatus"],
      remarks: data.remarks || null,
    }));

    const idempotencyKey = `idemp-${selectedCard.componentId}-${selectedCard.divisionId}-v${submissionDetails.version}-${Date.now()}`;

    try {
      const res = await submitDivisionMarksAction({
        componentId: selectedCard.componentId,
        divisionId: selectedCard.divisionId,
        expectedVersion: submissionDetails.version,
        entries,
        idempotencyKey,
      });

      if (res.success && res.data) {
        const submittedData = res.data;
        setSubmissionDetails(submittedData.submission);
        setSelectedCard((prev) => (prev ? { ...prev, submissionStatus: "SUBMITTED", version: submittedData.submission.version } : null));
        setHasUnsavedChanges(false);
        setActionSuccessMessage(`Division marks successfully submitted (v${submittedData.submission.version}). The grading sheet is now locked pending HOD moderation.`);
      } else {
        setActionErrorMessage(res.error || "Failed to submit marks.");
      }
    } catch (err) {
      setActionErrorMessage(err instanceof Error ? err.message : "Network error");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filtered Cards
  const filteredCards = useMemo(() => {
    if (!cards) return [];
    return cards.filter((c) => {
      if (filterStatus === "DRAFT" && c.submissionStatus !== "DRAFT") return false;
      if (filterStatus === "SUBMITTED" && c.submissionStatus !== "SUBMITTED") return false;
      if (filterStatus === "APPROVED" && c.submissionStatus !== "APPROVED") return false;
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        return (
          c.subjectCode.toLowerCase().includes(query) ||
          c.subjectTitle.toLowerCase().includes(query) ||
          c.divisionName.toLowerCase().includes(query) ||
          c.componentName.toLowerCase().includes(query)
        );
      }
      return true;
    });
  }, [cards, filterStatus, searchQuery]);

  // Statistics for selected card
  const sheetStats = useMemo(() => {
    if (!roster) return { total: 0, graded: 0, absent: 0, missing: 0, avg: 0 };
    let graded = 0;
    let absent = 0;
    let totalScore = 0;
    let missing = 0;

    for (const item of roster) {
      const entry = marksMap[item.studentId];
      if (!entry || entry.status === "PENDING" || (entry.status !== "ABSENT" && entry.status !== "EXEMPT" && entry.status !== "MEDICAL_LEAVE" && entry.marks === null)) {
        missing++;
      } else if (entry.status === "ABSENT") {
        absent++;
      } else if (entry.marks !== null) {
        graded++;
        totalScore += entry.marks;
      }
    }

    const avg = graded > 0 ? (totalScore / graded).toFixed(1) : "0.0";
    return { total: roster.length, graded, absent, missing, avg };
  }, [roster, marksMap]);

  const isLocked = Boolean(submissionDetails && submissionDetails.status !== "DRAFT");

  // Render Overview View (Cards List)
  if (!selectedCard) {
    return (
      <div className="space-y-6">
        {/* Header Banner */}
        <div className="bg-gradient-to-r from-slate-900 to-indigo-950 p-6 rounded-2xl border border-white/10 text-white flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
          <div>
            <div className="flex items-center space-x-2.5">
              <span className="p-2 bg-indigo-500/20 text-indigo-300 rounded-lg">
                <Icon name="document-text" className="h-5 w-5" />
              </span>
              <h2 className="text-xl font-bold tracking-tight">Faculty Assessment & Continuous Grading</h2>
            </div>
            <p className="mt-1 text-xs text-slate-300 max-w-xl">
              Enter and submit internal, practical, and continuous assessment marks for your assigned divisions. Submissions are division-isolated and protected by cryptographic optimistic concurrency.
            </p>
          </div>
          <button
            onClick={loadCards}
            disabled={isLoadingCards}
            className="flex items-center space-x-2 px-3.5 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-semibold transition-all cursor-pointer w-fit"
          >
            <Icon name="refresh" className={`h-4 w-4 ${isLoadingCards ? "animate-spin" : ""}`} />
            <span>Refresh Batches</span>
          </button>
        </div>

        {/* Filter and Search Bar */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center space-x-2">
            {[
              { id: "ALL", label: "All Batches" },
              { id: "DRAFT", label: "Drafts In-Progress" },
              { id: "SUBMITTED", label: "Submitted for Moderation" },
              { id: "APPROVED", label: "HOD Approved" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilterStatus(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                  filterStatus === tab.id
                    ? "bg-[#1657D9] text-white font-semibold"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Icon name="magnifying-glass" className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search subject or division..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
        </div>

        {/* Cards Grid */}
        {isLoadingCards ? (
          <div className="flex flex-col items-center justify-center p-12 bg-white rounded-xl border border-slate-200">
            <Icon name="refresh" className="h-8 w-8 text-blue-500 animate-spin" />
            <p className="mt-3 text-xs text-slate-500">Loading assigned assessment components...</p>
          </div>
        ) : cardsError ? (
          <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs flex items-center space-x-2">
            <Icon name="exclamation-circle" className="h-5 w-5 shrink-0" />
            <span>{cardsError}</span>
          </div>
        ) : filteredCards.length === 0 ? (
          <div className="p-12 bg-white rounded-xl border border-slate-200 text-center">
            <Icon name="inbox" className="h-10 w-10 text-slate-300 mx-auto" />
            <h3 className="mt-3 text-sm font-semibold text-slate-700">No Assessment Batches Found</h3>
            <p className="mt-1 text-xs text-slate-400 max-w-sm mx-auto">
              No examination assessment components match your current filter criteria or teaching assignments.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredCards.map((card) => {
              const isCardLocked = card.submissionStatus !== "DRAFT";
              const progressPct = card.enrolledCount > 0 ? Math.round((card.gradedCount / card.enrolledCount) * 100) : 0;

              return (
                <div
                  key={`${card.componentId}-${card.divisionId}`}
                  onClick={() => handleSelectCard(card)}
                  className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:border-blue-400 hover:shadow-md transition-all cursor-pointer flex flex-col justify-between group"
                >
                  <div>
                    {/* Header: Subject & Division */}
                    <div className="flex items-start justify-between">
                      <div>
                        <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 uppercase">
                          {card.subjectCode} • Sem {card.semesterNumber}
                        </span>
                        <h4 className="mt-2 text-sm font-bold text-slate-900 group-hover:text-blue-600 transition-colors">
                          {card.subjectTitle}
                        </h4>
                        <p className="text-xs text-slate-500 font-medium">{card.divisionName}</p>
                      </div>

                      {/* Status Badge */}
                      <span
                        className={`text-[10px] font-bold px-2 py-1 rounded-full uppercase shrink-0 ${
                          card.submissionStatus === "APPROVED"
                            ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                            : card.submissionStatus === "MODERATED"
                            ? "bg-teal-100 text-teal-800 border border-teal-300"
                            : card.submissionStatus === "SUBMITTED"
                            ? "bg-purple-100 text-purple-800 border border-purple-300"
                            : "bg-amber-100 text-amber-800 border border-amber-300"
                        }`}
                      >
                        {card.submissionStatus}
                      </span>
                    </div>

                    {/* Component Info */}
                    <div className="mt-4 p-3 bg-slate-50 rounded-lg border border-slate-100 text-xs space-y-1">
                      <div className="flex justify-between text-slate-700">
                        <span className="text-slate-500">Component:</span>
                        <span className="font-semibold text-slate-800">{card.componentName}</span>
                      </div>
                      <div className="flex justify-between text-slate-700">
                        <span className="text-slate-500">Max Score:</span>
                        <span className="font-bold text-blue-700">{card.maxMarks} Marks</span>
                      </div>
                      <div className="flex justify-between text-slate-700">
                        <span className="text-slate-500">Session:</span>
                        <span className="text-slate-700 font-medium truncate max-w-[160px]">{card.examSessionName}</span>
                      </div>
                    </div>

                    {/* Reopen notice alert */}
                    {card.reopenReason && card.submissionStatus === "DRAFT" && (
                      <div className="mt-2 p-2 bg-amber-50 border border-amber-200 rounded text-[11px] text-amber-800 flex items-start space-x-1.5">
                        <Icon name="exclamation-circle" className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                        <span className="line-clamp-2"><strong>Reopened by HOD:</strong> {card.reopenReason}</span>
                      </div>
                    )}
                  </div>

                  {/* Progress & Footer */}
                  <div className="mt-5 pt-3 border-t border-slate-100">
                    <div className="flex justify-between text-[11px] text-slate-500 mb-1.5 font-medium">
                      <span>Grading Progress</span>
                      <span>{card.gradedCount} / {card.enrolledCount} Enrolled ({progressPct}%)</span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          progressPct === 100 ? "bg-emerald-500" : "bg-blue-600"
                        }`}
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>

                    <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400">
                      <span>v{card.version}</span>
                      <span className="text-blue-600 font-semibold group-hover:underline flex items-center space-x-1">
                        <span>{isCardLocked ? "View Marks Sheet" : "Open Marks Sheet"}</span>
                        <Icon name="arrow-right" className="h-3 w-3" />
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // Render Selected Card's Interactive Grading Sheet
  return (
    <div className="space-y-5">
      {/* Back Button & Top Navigation */}
      <div className="flex items-center justify-between">
        <button
          onClick={handleBackToOverview}
          className="flex items-center space-x-1.5 text-xs font-semibold text-slate-600 hover:text-blue-600 cursor-pointer"
        >
          <Icon name="arrow-left" className="h-4 w-4" />
          <span>Back to All Assessment Batches</span>
        </button>

        <div className="flex items-center space-x-2">
          {hasUnsavedChanges && (
            <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 bg-amber-50 text-amber-700 text-xs font-medium rounded-md border border-amber-200">
              <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
              <span>Unsaved Changes</span>
            </span>
          )}
          <span
            className={`text-xs font-bold px-3 py-1 rounded-full uppercase ${
              selectedCard.submissionStatus === "APPROVED"
                ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                : selectedCard.submissionStatus === "MODERATED"
                ? "bg-teal-100 text-teal-800 border border-teal-300"
                : selectedCard.submissionStatus === "SUBMITTED"
                ? "bg-purple-100 text-purple-800 border border-purple-300"
                : "bg-amber-100 text-amber-800 border border-amber-300"
            }`}
          >
            {selectedCard.submissionStatus} (v{submissionDetails?.version || selectedCard.version})
          </span>
        </div>
      </div>

      {/* Class & Component Banner */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="text-xs font-bold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded border border-blue-200">
              {selectedCard.subjectCode} • Semester {selectedCard.semesterNumber}
            </span>
            <span className="text-xs text-slate-400">•</span>
            <span className="text-xs font-semibold text-slate-700">{selectedCard.programmeName}</span>
          </div>
          <h2 className="mt-1 text-lg font-bold text-slate-900">{selectedCard.subjectTitle}</h2>
          <p className="text-xs text-slate-500">
            {selectedCard.divisionName} • Component: <strong>{selectedCard.componentName}</strong> (Max: {selectedCard.maxMarks} Marks)
          </p>
        </div>

        {/* Live Stats Pills */}
        <div className="flex items-center space-x-3 text-center">
          <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 min-w-[70px]">
            <span className="block text-[10px] uppercase font-bold text-slate-400">Enrolled</span>
            <span className="text-base font-bold text-slate-800">{sheetStats.total}</span>
          </div>
          <div className="p-2.5 bg-emerald-50 rounded-xl border border-emerald-200 min-w-[70px]">
            <span className="block text-[10px] uppercase font-bold text-emerald-600">Graded</span>
            <span className="text-base font-bold text-emerald-700">{sheetStats.graded}</span>
          </div>
          <div className="p-2.5 bg-amber-50 rounded-xl border border-amber-200 min-w-[70px]">
            <span className="block text-[10px] uppercase font-bold text-amber-600">Absent</span>
            <span className="text-base font-bold text-amber-700">{sheetStats.absent}</span>
          </div>
          <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 min-w-[70px]">
            <span className="block text-[10px] uppercase font-bold text-slate-400">Average</span>
            <span className="text-base font-bold text-blue-700">{sheetStats.avg}</span>
          </div>
        </div>
      </div>

      {/* Lock Notice Banner if SUBMITTED or APPROVED */}
      {isLocked && (
        <div className="p-4 bg-purple-50 border border-purple-200 rounded-xl text-xs text-purple-900 flex items-start space-x-3">
          <Icon name="lock-closed" className="h-5 w-5 text-purple-600 shrink-0 mt-0.5" />
          <div>
            <h4 className="font-bold text-purple-950">
              DIVISION MARKS ARE CURRENTLY LOCKED ({submissionDetails?.status})
            </h4>
            <p className="mt-0.5 text-purple-800">
              This marks batch was submitted by <strong>{submissionDetails?.submittedBy?.fullName || "Faculty"}</strong> on{" "}
              {submissionDetails?.submittedAt ? new Date(submissionDetails.submittedAt).toLocaleString() : "record"} (v{submissionDetails?.version}).
              Editing is restricted while pending HOD moderation and approval.
            </p>
          </div>
        </div>
      )}

      {/* Reopened Alert Banner if reopened */}
      {submissionDetails?.reopenReason && !isLocked && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start space-x-3">
          <Icon name="exclamation-circle" className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <h4 className="font-bold text-amber-950">BATCH REOPENED BY HOD FOR FACULTY REVISION</h4>
            <p className="mt-0.5 text-amber-800">
              <strong>Mandatory Justification:</strong> {submissionDetails.reopenReason}
            </p>
            <p className="mt-1 text-[11px] text-amber-700">
              Please rectify the requested scores and submit the updated division marks batch.
            </p>
          </div>
        </div>
      )}

      {/* Action Notification Messages */}
      {actionSuccessMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg flex items-center space-x-2">
          <Icon name="check-circle" className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{actionSuccessMessage}</span>
        </div>
      )}

      {actionErrorMessage && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-800 text-xs rounded-lg flex items-center space-x-2">
          <Icon name="exclamation-circle" className="h-4 w-4 text-red-600 shrink-0" />
          <span>{actionErrorMessage}</span>
        </div>
      )}

      {/* Interactive Marks Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {isLoadingRoster ? (
          <div className="p-12 text-center">
            <Icon name="refresh" className="h-8 w-8 text-blue-500 animate-spin mx-auto" />
            <p className="mt-2 text-xs text-slate-500">Loading student marks roster...</p>
          </div>
        ) : rosterError ? (
          <div className="p-6 text-center text-xs text-red-600">{rosterError}</div>
        ) : !roster || roster.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">No active students enrolled in this division.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700 border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] tracking-wider font-semibold">
                  <th className="py-3 px-4 w-12 text-center">#</th>
                  <th className="py-3 px-4 w-32">Roll Number</th>
                  <th className="py-3 px-4">Student Name & PRN</th>
                  <th className="py-3 px-4 w-36">Entry Status</th>
                  <th className="py-3 px-4 w-36">Marks (0 - {selectedCard.maxMarks})</th>
                  {selectedCard.submissionStatus !== "DRAFT" && (
                    <th className="py-3 px-4 w-32">Moderated Mark</th>
                  )}
                  <th className="py-3 px-4">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {roster.map((student, idx) => {
                  const entry = marksMap[student.studentId] || { marks: null, status: "PENDING", remarks: "" };
                  const isAbsent = entry.status === "ABSENT";
                  const isOutOfRange = entry.marks !== null && (entry.marks < 0 || entry.marks > selectedCard.maxMarks);

                  return (
                    <tr
                      key={student.studentId}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        isOutOfRange ? "bg-red-50/50" : ""
                      }`}
                    >
                      <td className="py-3 px-4 text-center text-slate-400 font-mono">{idx + 1}</td>
                      <td className="py-3 px-4 font-mono font-bold text-slate-800">{student.rollNumber}</td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-900 block">{student.fullName}</span>
                        <span className="text-[10px] text-slate-400 font-mono">{student.prn}</span>
                      </td>

                      {/* Status Selector */}
                      <td className="py-3 px-4">
                        <select
                          disabled={isLocked}
                          value={entry.status}
                          onChange={(e) => handleStatusChange(student.studentId, e.target.value)}
                          className={`w-full py-1 px-2 border rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none ${
                            isLocked
                              ? "bg-slate-100 text-slate-600 border-slate-200 cursor-not-allowed"
                              : entry.status === "ABSENT"
                              ? "bg-amber-50 text-amber-800 border-amber-300 font-semibold"
                              : entry.status === "ENTERED"
                              ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                              : "bg-white text-slate-700 border-slate-200"
                          }`}
                        >
                          <option value="PENDING">PENDING</option>
                          <option value="ENTERED">ENTERED</option>
                          <option value="ABSENT">ABSENT</option>
                          <option value="EXEMPT">EXEMPT</option>
                          <option value="WITHHELD">WITHHELD</option>
                          <option value="MEDICAL_LEAVE">MEDICAL LEAVE</option>
                        </select>
                      </td>

                      {/* Marks Input */}
                      <td className="py-3 px-4">
                        <div className="relative">
                          <input
                            type="number"
                            min="0"
                            max={selectedCard.maxMarks}
                            step="0.5"
                            disabled={isLocked || isAbsent}
                            placeholder={isAbsent ? "0 (Absent)" : "Enter mark"}
                            value={isAbsent ? 0 : entry.marks === null ? "" : entry.marks}
                            onChange={(e) => handleMarkChange(student.studentId, e.target.value)}
                            className={`w-full py-1.5 px-3 border rounded text-xs font-mono font-bold focus:outline-none focus:ring-1 ${
                              isLocked
                                ? "bg-slate-100 text-slate-600 border-slate-200 cursor-not-allowed"
                                : isAbsent
                                ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed"
                                : isOutOfRange
                                ? "bg-red-50 text-red-900 border-red-400 focus:ring-red-500"
                                : "bg-white text-slate-900 border-slate-300 focus:ring-blue-500"
                            }`}
                          />
                          {isOutOfRange && (
                            <span className="text-[10px] text-red-600 font-medium block mt-0.5">
                              Exceeds {selectedCard.maxMarks}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Moderated Mark Column if applicable */}
                      {selectedCard.submissionStatus !== "DRAFT" && (
                        <td className="py-3 px-4">
                          {student.moderatedMarks !== null ? (
                            <span className="font-mono font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                              {student.moderatedMarks}
                            </span>
                          ) : (
                            <span className="text-slate-400 font-mono">-</span>
                          )}
                        </td>
                      )}

                      {/* Remarks */}
                      <td className="py-3 px-4">
                        <input
                          type="text"
                          disabled={isLocked}
                          placeholder="Optional notes"
                          value={entry.remarks}
                          onChange={(e) => handleRemarksChange(student.studentId, e.target.value)}
                          className={`w-full py-1 px-2 border rounded text-xs focus:outline-none focus:ring-1 ${
                            isLocked
                              ? "bg-slate-100 text-slate-500 border-slate-200 cursor-not-allowed"
                              : "bg-white text-slate-700 border-slate-200 focus:ring-blue-500"
                          }`}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Floating Action Controls Footer (Only when DRAFT) */}
      {!isLocked && (
        <div className="bg-slate-900 text-white p-4 rounded-xl border border-white/10 shadow-lg flex flex-col sm:flex-row items-center justify-between gap-3 sticky bottom-4 z-10">
          <div className="flex items-center space-x-3 text-xs">
            <span className="font-medium text-slate-300">
              Ready to submit: <strong>{sheetStats.graded + sheetStats.absent}</strong> / {sheetStats.total}
            </span>
            {sheetStats.missing > 0 ? (
              <span className="text-amber-400 font-semibold flex items-center space-x-1">
                <Icon name="exclamation-circle" className="h-3.5 w-3.5" />
                <span>{sheetStats.missing} student(s) unentered</span>
              </span>
            ) : (
              <span className="text-emerald-400 font-semibold flex items-center space-x-1">
                <Icon name="check-circle" className="h-3.5 w-3.5" />
                <span>Roster 100% Complete</span>
              </span>
            )}
          </div>

          <div className="flex items-center space-x-2.5 w-full sm:w-auto justify-end">
            <button
              onClick={handleSaveDraft}
              disabled={isSavingDraft || isSubmitting || isLoadingRoster || !roster}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed text-slate-200 text-xs font-semibold rounded-lg border border-white/10 transition-all cursor-pointer flex items-center space-x-1.5"
            >
              <Icon name="arrow-path" className={`h-4 w-4 ${isSavingDraft ? "animate-spin" : ""}`} />
              <span>{isSavingDraft ? "Saving..." : "Save Draft"}</span>
            </button>

            <button
              onClick={handleInitiateSubmit}
              disabled={isSavingDraft || isSubmitting || isLoadingRoster || !roster}
              className="px-4 py-2 bg-[#1657D9] hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold rounded-lg shadow-sm transition-all cursor-pointer flex items-center space-x-1.5"
            >
              <Icon name="check" className={`h-4 w-4 ${isSubmitting ? "animate-spin" : ""}`} />
              <span>Submit Division Marks</span>
            </button>
          </div>
        </div>
      )}

      {/* Incomplete Roster Warning Modal */}
      {incompleteModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200">
            <div className="flex items-center space-x-2.5 text-amber-600">
              <Icon name="exclamation-triangle" className="h-6 w-6 shrink-0" />
              <h3 className="text-base font-bold text-slate-900">Incomplete Marks Roster</h3>
            </div>
            <p className="mt-2 text-xs text-slate-600">
              Cannot submit division marks. Every enrolled student must have a valid score or be explicitly marked as{" "}
              <strong>ABSENT</strong>, <strong>EXEMPT</strong>, or <strong>MEDICAL LEAVE</strong>.
            </p>

            <div className="mt-3 max-h-48 overflow-y-auto bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs space-y-1 font-mono">
              {incompleteList.map((str, i) => (
                <div key={i} className="text-slate-700 flex items-center space-x-2">
                  <span className="text-red-500">•</span>
                  <span>{str}</span>
                </div>
              ))}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                onClick={() => setIncompleteModalOpen(false)}
                className="px-4 py-2 bg-[#1657D9] text-white rounded-lg text-xs font-semibold cursor-pointer"
              >
                Return to Grading Sheet
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Final Submission Confirmation Modal */}
      {isSubmitConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200">
            <div className="flex items-center space-x-2.5 text-blue-600">
              <Icon name="lock-closed" className="h-6 w-6 shrink-0" />
              <h3 className="text-base font-bold text-slate-900">Confirm Division Marks Submission</h3>
            </div>
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">
              You are about to formally submit final marks for <strong>{selectedCard.divisionName}</strong> (
              {roster?.length} students) in <strong>{selectedCard.componentName}</strong>.
            </p>
            <div className="mt-3 p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-900">
              <p className="font-semibold">Locking Guarantee:</p>
              <p className="text-[11px] text-blue-800 mt-0.5">
                Upon submission, this sheet will be permanently locked against faculty editing and forwarded to the Head of Department for moderation.
              </p>
            </div>

            <div className="mt-5 flex items-center justify-end space-x-2.5">
              <button
                onClick={() => setIsSubmitConfirmOpen(false)}
                disabled={isSubmitting}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmSubmit}
                disabled={isSubmitting}
                className="px-4 py-2 bg-[#1657D9] hover:bg-blue-600 text-white rounded-lg text-xs font-bold cursor-pointer flex items-center space-x-1.5"
              >
                <Icon name="check" className={`h-4 w-4 ${isSubmitting ? "animate-spin" : ""}`} />
                <span>{isSubmitting ? "Submitting..." : "Yes, Submit & Lock"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
