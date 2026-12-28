"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Icon } from "@/components/common/Icon";
import { ModuleSearchInput } from "@/components/common/ui";
import { TactileButton } from "@/components/ui/tactile";
import { GlassSurface } from "@/components/ui/glass";
import { useAcademicYear } from "@/components/layout/AcademicYearContext";
import {
  NoticeDTO,
  NoticeCategory,
  NoticePriority,
  NoticeAudience,
  NoticeMetricsDTO,
} from "@/lib/dal/noticesRepository";
import {
  getNoticeMetricsAction,
  listAdministrativeNoticesAction,
  deleteNoticeDraftAction,
  getNoticeAudienceOptionsAction,
} from "@/lib/actions/notices";
import { NoticeFormModal } from "./NoticeFormModal";
import { PublishConfirmModal } from "./PublishConfirmModal";
import { RevisionModal } from "./RevisionModal";
import { ArchiveConfirmModal } from "./ArchiveConfirmModal";
import { AcknowledgementReportModal } from "./AcknowledgementReportModal";
import { RevisionHistoryModal } from "./RevisionHistoryModal";
import { NoticeDetailModal } from "./NoticeDetailModal";

type ActiveTab = "ALL" | "DRAFT" | "PUBLISHED" | "ARCHIVED";
type SortOption = "newest" | "oldest" | "priority" | "title";

const PRIORITY_RANK: Record<string, number> = {
  URGENT: 0,
  HIGH: 1,
  NORMAL: 2,
};

export const NoticesView: React.FC = () => {
  const { selectedYearCode } = useAcademicYear();
  // Navigation & Filter State
  const [activeTab, setActiveTab] = useState<ActiveTab>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [selectedPriority, setSelectedPriority] = useState<string>("ALL");
  const [selectedAudience, setSelectedAudience] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [selectedNoticeId, setSelectedNoticeId] = useState<string | null>(null);

  // Data State
  const [notices, setNotices] = useState<NoticeDTO[]>([]);
  const [metrics, setMetrics] = useState<NoticeMetricsDTO>({
    totalPublished: 0,
    totalDrafts: 0,
    totalArchived: 0,
    awaitingAcknowledgement: 0,
  });
  const [audienceOptions, setAudienceOptions] = useState<{
    departments: Array<{ id: string; name: string; code: string }>;
    programmes: Array<{ id: string; name: string; code: string; departmentId: string }>;
  }>({ departments: [], programmes: [] });

  const [isLoading, setIsLoading] = useState(true);
  const [serverError, setServerError] = useState<string | null>(null);
  const [notification, setNotification] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Modals State
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [formModalMode, setFormModalMode] = useState<"create" | "edit">("create");
  const [editingDraft, setEditingDraft] = useState<NoticeDTO | null>(null);

  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [publishingNotice, setPublishingNotice] = useState<NoticeDTO | null>(null);

  const [revisionModalOpen, setRevisionModalOpen] = useState(false);
  const [revisingNotice, setRevisingNotice] = useState<NoticeDTO | null>(null);

  const [archiveModalOpen, setArchiveModalOpen] = useState(false);
  const [archivingNotice, setArchivingNotice] = useState<NoticeDTO | null>(null);

  const [ackReportModalOpen, setAckReportModalOpen] = useState(false);
  const [ackReportNoticeId, setAckReportNoticeId] = useState<string | null>(null);

  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [historyNoticeId, setHistoryNoticeId] = useState<string | null>(null);

  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [detailNotice, setDetailNotice] = useState<NoticeDTO | null>(null);

  const searchParams = useSearchParams();
  const deepLinkedNoticeId = searchParams?.get("noticeId") || null;

  // Load audience options once on mount
  useEffect(() => {
    getNoticeAudienceOptionsAction()
      .then((res) => {
        if (res.success && res.data) {
          setAudienceOptions(res.data);
        }
      })
      .catch((err: unknown) => {
        console.error("Failed to load notice audience options:", err);
      });
  }, []);

  // Deep-link selection from global search (?noticeId=<id>) strictly within authorized loaded notices
  useEffect(() => {
    if (!deepLinkedNoticeId || notices.length === 0) return;
    const match = notices.find((n) => n.id === deepLinkedNoticeId);
    if (match) {
      setSelectedNoticeId(match.id);
    }
  }, [deepLinkedNoticeId, notices]);

  // Global metrics do not depend on the list filters.
  useEffect(() => {
    let active = true;
    getNoticeMetricsAction().then((res) => {
      if (active && res.success && res.data) setMetrics(res.data);
    }).catch(() => { /* The list remains available if metrics fail. */ });
    return () => { active = false; };
  }, []);

  // Fetch the list on filter changes, debouncing text entry.
  useEffect(() => {
    let active = true;
    const fetchNotices = async () => {
      try {
        const noticesRes = await listAdministrativeNoticesAction({
            status: activeTab,
            category: selectedCategory !== "ALL" ? (selectedCategory as NoticeCategory) : undefined,
            priority: selectedPriority !== "ALL" ? (selectedPriority as NoticePriority) : undefined,
            targetAudience: selectedAudience !== "ALL" ? (selectedAudience as NoticeAudience) : undefined,
            search: searchQuery.trim() || undefined,
          });

        if (!active) return;
        setServerError(null);
        if (noticesRes.success && noticesRes.data) {
          setNotices(noticesRes.data);
        } else if (!noticesRes.success) {
          setServerError(noticesRes.error || "Failed to load institutional notices.");
        }
      } catch (err: unknown) {
        if (!active) return;
        const msg = err instanceof Error ? err.message : "An unexpected server error occurred.";
        setServerError(msg);
      } finally {
        if (active) setIsLoading(false);
      }
    };

    const timer = window.setTimeout(() => { void fetchNotices(); }, searchQuery.trim() ? 250 : 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [activeTab, selectedCategory, selectedPriority, selectedAudience, searchQuery]);

  // Handler for manual refresh or post-mutation reload
  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [metricsRes, noticesRes] = await Promise.all([
        getNoticeMetricsAction(),
        listAdministrativeNoticesAction({
          status: activeTab,
          category: selectedCategory !== "ALL" ? (selectedCategory as NoticeCategory) : undefined,
          priority: selectedPriority !== "ALL" ? (selectedPriority as NoticePriority) : undefined,
          targetAudience: selectedAudience !== "ALL" ? (selectedAudience as NoticeAudience) : undefined,
          search: searchQuery.trim() || undefined,
        }),
      ]);

      if (metricsRes.success && metricsRes.data) {
        setMetrics(metricsRes.data);
      }
      if (noticesRes.success && noticesRes.data) {
        setNotices(noticesRes.data);
      } else if (!noticesRes.success) {
        setServerError(noticesRes.error || "Failed to load institutional notices.");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "An unexpected server error occurred.";
      setServerError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [activeTab, selectedCategory, selectedPriority, selectedAudience, searchQuery]);

  // Temporary notification dismisser
  useEffect(() => {
    if (notification) {
      const timer = setTimeout(() => setNotification(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [notification]);

  // Handler: Delete Draft
  const handleDeleteDraft = async (notice: NoticeDTO) => {
    if (!window.confirm(`Are you sure you want to permanently delete draft "${notice.title}"?`)) {
      return;
    }

    try {
      const res = await deleteNoticeDraftAction(notice.id);
      if (!res.success) {
        setNotification({ type: "error", message: res.error || "Failed to delete notice draft." });
        return;
      }

      setNotification({ type: "success", message: "Notice draft successfully deleted." });
      loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to delete draft.";
      setNotification({ type: "error", message: msg });
    }
  };

  const sortedNotices = useMemo(() => {
    const list = [...notices];
    list.sort((a, b) => {
      if (sortBy === "oldest") {
        const ta = new Date(a.publishedAt || a.updatedAt).getTime();
        const tb = new Date(b.publishedAt || b.updatedAt).getTime();
        return ta - tb;
      }
      if (sortBy === "priority") {
        const pa = PRIORITY_RANK[a.priority] ?? 99;
        const pb = PRIORITY_RANK[b.priority] ?? 99;
        if (pa !== pb) return pa - pb;
        return new Date(b.publishedAt || b.updatedAt).getTime() - new Date(a.publishedAt || a.updatedAt).getTime();
      }
      if (sortBy === "title") {
        return a.title.localeCompare(b.title);
      }
      // newest first
      return new Date(b.publishedAt || b.updatedAt).getTime() - new Date(a.publishedAt || a.updatedAt).getTime();
    });
    return list;
  }, [notices, sortBy]);

  const activeReadingNotice = useMemo(
    () => sortedNotices.find((n) => n.id === selectedNoticeId) || null,
    [sortedNotices, selectedNoticeId]
  );

  const hasActiveFilters =
    selectedCategory !== "ALL" ||
    selectedPriority !== "ALL" ||
    selectedAudience !== "ALL" ||
    searchQuery.trim() !== "" ||
    sortBy !== "newest";

  return (
    <div className="space-y-5">
      {/* Breadcrumb Navigation */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-[13px] text-slate-500">
        <Link href="/" className="hover:text-[#1657D9] flex items-center gap-1 font-medium">
          <Icon name="arrow-left" className="h-3.5 w-3.5" />
          <span>Dashboard</span>
        </Link>
        <span>/</span>
        <span className="text-slate-400">Modules</span>
        <span>/</span>
        <span className="font-semibold text-[#0B1528]">Institutional Communication Centre</span>
      </nav>

      {/* Communication Centre Header */}
      <div className="rounded-2xl rpihm-glass-panel p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] font-bold bg-[#0B1528] text-white">
                <Icon name="document-text" className="h-3.5 w-3.5 text-red-300" />
                <span>Institutional Communication Centre</span>
              </span>
              {selectedYearCode && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-semibold bg-blue-50 text-[#1657D9] border border-blue-200">
                  AY {selectedYearCode}
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold font-serif tracking-tight text-[#0B1528]">
              Notices, Circulars &amp; Official Broadcasts
            </h1>
            <p className="text-[13px] text-slate-600 max-w-2xl leading-relaxed">
              Official circular issuance, sequential reference tracking, corrigenda lineage, and audience acknowledgement compliance.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <GlassSurface className="hidden sm:inline-flex items-center gap-3 px-3.5 py-2 rounded-xl border border-slate-200/80 text-[12px] rpihm-tabular">
              <span className="text-slate-600">
                Published: <strong className="text-[#0B1528]">{metrics.totalPublished}</strong>
              </span>
              <span className="h-3.5 w-px bg-slate-200" />
              <span className="text-slate-600">
                Ack Required: <strong className="text-[#D92534]">{metrics.awaitingAcknowledgement}</strong>
              </span>
            </GlassSurface>

            <TactileButton
              variant="secondary"
              size="md"
              onClick={loadData}
              disabled={isLoading}
            >
              <Icon name="arrow-path" className={`w-4 h-4 mr-1.5 ${isLoading ? "animate-spin" : ""}`} />
              {isLoading ? "Refreshing..." : "Refresh"}
            </TactileButton>

            <TactileButton
              variant="primary"
              size="md"
              id="notices-new-draft-btn"
              onClick={() => {
                setEditingDraft(null);
                setFormModalMode("create");
                setFormModalOpen(true);
              }}
            >
              <Icon name="pencil" className="w-4 h-4 mr-1.5" />
              New Notice Draft
            </TactileButton>
          </div>
        </div>

        {/* Summary Metrics Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setActiveTab("PUBLISHED")}
            className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
              activeTab === "PUBLISHED"
                ? "bg-blue-50/70 border-[#1657D9] shadow-2xs"
                : "bg-slate-50/60 border-slate-200 hover:bg-white hover:border-slate-300"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-bold text-slate-600 uppercase tracking-wider">
                Published
              </span>
              <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700">
                <Icon name="check-circle" className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl font-bold font-serif text-[#0B1528] mt-1.5 rpihm-tabular">
              {metrics.totalPublished}
            </p>
            <p className="text-[12px] text-slate-500 mt-0.5">Active in circulation</p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("DRAFT")}
            className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
              activeTab === "DRAFT"
                ? "bg-blue-50/70 border-[#1657D9] shadow-2xs"
                : "bg-slate-50/60 border-slate-200 hover:bg-white hover:border-slate-300"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-bold text-slate-600 uppercase tracking-wider">
                Drafts
              </span>
              <div className="p-1.5 rounded-lg bg-amber-50 text-amber-700">
                <Icon name="pencil" className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl font-bold font-serif text-[#0B1528] mt-1.5 rpihm-tabular">
              {metrics.totalDrafts}
            </p>
            <p className="text-[12px] text-slate-500 mt-0.5">Awaiting publication</p>
          </button>

          <div className="p-4 rounded-xl border bg-slate-50/60 border-slate-200">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-bold text-slate-600 uppercase tracking-wider">
                Ack Required
              </span>
              <div className="p-1.5 rounded-lg bg-red-50 text-[#D92534]">
                <Icon name="clipboard-check" className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl font-bold font-serif text-[#0B1528] mt-1.5 rpihm-tabular">
              {metrics.awaitingAcknowledgement}
            </p>
            <p className="text-[12px] text-slate-500 mt-0.5">Mandatory sign-off</p>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab("ARCHIVED")}
            className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
              activeTab === "ARCHIVED"
                ? "bg-blue-50/70 border-[#1657D9] shadow-2xs"
                : "bg-slate-50/60 border-slate-200 hover:bg-white hover:border-slate-300"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-bold text-slate-600 uppercase tracking-wider">
                Archived
              </span>
              <div className="p-1.5 rounded-lg bg-slate-200/70 text-slate-700">
                <Icon name="folder" className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl font-bold font-serif text-[#0B1528] mt-1.5 rpihm-tabular">
              {metrics.totalArchived}
            </p>
            <p className="text-[12px] text-slate-500 mt-0.5">Withdrawn archive</p>
          </button>
        </div>
      </div>

      {/* Real-time Notification Banner */}
      {notification && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between text-[13px] animate-in fade-in duration-200 ${
            notification.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-red-50 border-red-200 text-red-900"
          }`}
        >
          <div className="flex items-center gap-2">
            <Icon
              name={notification.type === "success" ? "check-circle" : "shield-alert"}
              className="w-4 h-4 shrink-0"
            />
            <span className="font-medium">{notification.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotification(null)}
            className="text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            <Icon name="x-mark" className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Discovery & Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Status Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto" role="tablist" aria-label="Notice status tabs">
            {(
              [
                { id: "ALL", label: "All Notices" },
                { id: "PUBLISHED", label: `Published (${metrics.totalPublished})` },
                { id: "DRAFT", label: `Drafts (${metrics.totalDrafts})` },
                { id: "ARCHIVED", label: `Archived (${metrics.totalArchived})` },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3.5 py-2 rounded-xl text-[13px] font-semibold transition-all cursor-pointer shrink-0 ${
                    active
                      ? "bg-[#0B1528] text-white shadow-xs"
                      : "bg-slate-100/80 text-slate-700 hover:bg-slate-200/80"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Search Input */}
          <ModuleSearchInput
            id="notices-search-input"
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search notice title, reference, or content..."
            ariaLabel="Search notices"
            className="w-full lg:w-80"
          />
        </div>

        {/* Secondary Filters & Sort */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
          <div>
            <label htmlFor="notices-category-filter" className="block text-[12px] font-semibold text-slate-600 mb-1">
              Category
            </label>
            <select
              id="notices-category-filter"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="rpihm-input-recessed w-full px-3 py-2 min-h-[38px] text-[13px]"
            >
              <option value="ALL">All Categories</option>
              <option value="ADMINISTRATIVE">Administrative</option>
              <option value="ACADEMIC">Academic</option>
              <option value="EXAMINATION">Examination</option>
              <option value="FACILITY">Facility</option>
              <option value="EVENT">Event</option>
            </select>
          </div>

          <div>
            <label htmlFor="notices-priority-filter" className="block text-[12px] font-semibold text-slate-600 mb-1">
              Priority
            </label>
            <select
              id="notices-priority-filter"
              value={selectedPriority}
              onChange={(e) => setSelectedPriority(e.target.value)}
              className="rpihm-input-recessed w-full px-3 py-2 min-h-[38px] text-[13px]"
            >
              <option value="ALL">All Priorities</option>
              <option value="NORMAL">Normal Priority</option>
              <option value="HIGH">High Priority</option>
              <option value="URGENT">Urgent (Alert)</option>
            </select>
          </div>

          <div>
            <label htmlFor="notices-audience-filter" className="block text-[12px] font-semibold text-slate-600 mb-1">
              Audience
            </label>
            <select
              id="notices-audience-filter"
              value={selectedAudience}
              onChange={(e) => setSelectedAudience(e.target.value)}
              className="rpihm-input-recessed w-full px-3 py-2 min-h-[38px] text-[13px]"
            >
              <option value="ALL">All Audiences</option>
              <option value="CAMPUS_WIDE">Campus Wide</option>
              <option value="STUDENTS_ONLY">Students Only</option>
              <option value="FACULTY_ONLY">Faculty Only</option>
              <option value="DEPARTMENT_SCOPED">Department Scoped</option>
              <option value="PROGRAMME_SCOPED">Programme Scoped</option>
            </select>
          </div>

          <div>
            <label htmlFor="notices-sort-select" className="block text-[12px] font-semibold text-slate-600 mb-1">
              Sort By
            </label>
            <select
              id="notices-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="rpihm-input-recessed w-full px-3 py-2 min-h-[38px] text-[13px]"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="priority">Urgency (Urgent First)</option>
              <option value="title">Title (A–Z)</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] pt-1">
          <span className="text-slate-600 rpihm-tabular">
            Showing <strong className="text-[#0B1528]">{sortedNotices.length}</strong> notices
          </span>
          {hasActiveFilters && (
            <TactileButton
              variant="secondary"
              size="sm"
              onClick={() => {
                setSelectedCategory("ALL");
                setSelectedPriority("ALL");
                setSelectedAudience("ALL");
                setSearchQuery("");
                setSortBy("newest");
              }}
            >
              Reset Filters
            </TactileButton>
          )}
        </div>
      </div>

      {/* Main Master–Detail Feed & Reading Workspace */}
      {serverError && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-center text-[14px] text-red-800 font-medium">
          {serverError}
        </div>
      )}

      {isLoading ? (
        <div className="rounded-2xl border border-slate-200 bg-white py-20 text-center space-y-3 shadow-xs">
          <div className="w-8 h-8 border-3 border-[#1657D9]/20 border-t-[#1657D9] rounded-full animate-spin mx-auto"></div>
          <p className="text-[14px] text-slate-500 font-medium">Loading institutional notices register...</p>
        </div>
      ) : sortedNotices.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white py-16 px-4 text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto text-slate-400">
            <Icon name="document-text" className="w-6 h-6" />
          </div>
          <h3 className="font-bold text-[#0B1528] text-[16px]">No notices match your selection</h3>
          <p className="text-[14px] text-slate-500 max-w-md mx-auto">
            No notices or drafts match the current tab and filter criteria. Create a new notice draft to begin.
          </p>
        </div>
      ) : (
        <div className={`grid grid-cols-1 gap-5 ${activeReadingNotice ? "lg:grid-cols-12" : ""}`}>
          {/* Notice Feed Cards (Desktop & Mobile unified — zero compressed tables) */}
          <div className={`space-y-3 ${activeReadingNotice ? "lg:col-span-5" : ""}`}>
            {sortedNotices.map((notice) => {
              const isDraft = notice.status === "DRAFT";
              const isPublished = notice.status === "PUBLISHED";
              const isArchived = notice.status === "ARCHIVED";
              const isUrgent = notice.priority === "URGENT";
              const isSelected = activeReadingNotice?.id === notice.id;

              return (
                <article
                  key={notice.id}
                  className={`rounded-2xl border bg-white p-4 sm:p-5 transition-all shadow-2xs space-y-3 ${
                    isSelected
                      ? "border-[#0B1528] ring-1 ring-[#0B1528]/20 bg-blue-50/20"
                      : isUrgent && isPublished
                      ? "border-red-200 border-l-4 border-l-[#D92534] hover:border-red-300"
                      : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  {/* Top Row: Reference, Status, Priority */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`font-mono text-[12px] font-bold ${
                          notice.noticeNumber ? "text-[#0B1528]" : "text-amber-800"
                        }`}
                      >
                        {notice.noticeNumber || "DRAFT"}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[12px] font-bold uppercase tracking-wider ${
                          isPublished
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            : isDraft
                            ? "bg-amber-50 text-amber-800 border border-amber-200"
                            : isArchived
                            ? "bg-slate-100 text-slate-700 border border-slate-200"
                            : "bg-slate-100 text-slate-600 border border-slate-200"
                        }`}
                      >
                        {notice.status}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[12px] font-bold ${
                          isUrgent
                            ? "bg-red-50 text-[#D92534] border border-red-200"
                            : notice.priority === "HIGH"
                            ? "bg-amber-50 text-amber-800 border border-amber-200"
                            : "bg-slate-50 text-slate-600 border border-slate-200"
                        }`}
                      >
                        {isUrgent && <span className="w-1.5 h-1.5 rounded-full bg-[#D92534]" />}
                        <span>{notice.priority}</span>
                      </span>
                    </div>

                    <span className="text-[12px] text-slate-500 rpihm-tabular">
                      {notice.publishedAt
                        ? new Date(notice.publishedAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
                        : new Date(notice.updatedAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
                    </span>
                  </div>

                  {/* Title & Excerpt */}
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedNoticeId(notice.id);
                      }}
                      className="text-left text-[16px] font-bold font-serif text-[#0B1528] hover:text-[#1657D9] transition-colors leading-snug cursor-pointer"
                    >
                      {notice.title}
                    </button>
                    <p className="text-[14px] text-slate-600 line-clamp-2 leading-relaxed">
                      {notice.content}
                    </p>
                  </div>

                  {/* Metadata Badges */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12px] text-slate-600">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium border border-slate-200">
                      {notice.category}
                    </span>
                    <span className="font-medium text-slate-700">
                      {notice.departmentName
                        ? `Dept: ${notice.departmentName}`
                        : notice.programmeName
                        ? `Prog: ${notice.programmeName}`
                        : notice.targetAudience.replace(/_/g, " ")}
                    </span>
                    <span className="text-slate-500">
                      By {notice.authorNameSnapshot}
                    </span>
                    <span className="text-slate-400 font-mono">v{notice.version}</span>
                  </div>

                  {/* Footer Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                    <div className="flex flex-wrap items-center gap-2">
                      {notice.requiresAcknowledgement ? (
                        <button
                          type="button"
                          onClick={() => {
                            setAckReportNoticeId(notice.id);
                            setAckReportModalOpen(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 text-[#1657D9] border border-blue-200 rounded-lg font-semibold text-[12px] hover:bg-blue-100 transition cursor-pointer"
                        >
                          <Icon name="clipboard-check" className="w-3.5 h-3.5" />
                          <span>Ack Report</span>
                        </button>
                      ) : (
                        <span className="text-[12px] text-slate-500">Information only</span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <TactileButton
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setSelectedNoticeId(notice.id);
                          setDetailNotice(notice);
                          setDetailModalOpen(true);
                        }}
                      >
                        <Icon name="eye" className="w-3.5 h-3.5 mr-1" />
                        Read
                      </TactileButton>

                      {isDraft && (
                        <>
                          <TactileButton
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setEditingDraft(notice);
                              setFormModalMode("edit");
                              setFormModalOpen(true);
                            }}
                          >
                            Edit
                          </TactileButton>
                          <TactileButton
                            variant="primary"
                            size="sm"
                            onClick={() => {
                              setPublishingNotice(notice);
                              setPublishModalOpen(true);
                            }}
                          >
                            Publish
                          </TactileButton>
                          <TactileButton
                            variant="destructive"
                            size="sm"
                            onClick={() => handleDeleteDraft(notice)}
                          >
                            Delete
                          </TactileButton>
                        </>
                      )}

                      {isPublished && notice.isLatest && (
                        <>
                          <TactileButton
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setRevisingNotice(notice);
                              setRevisionModalOpen(true);
                            }}
                          >
                            Revise
                          </TactileButton>
                          <TactileButton
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setArchivingNotice(notice);
                              setArchiveModalOpen(true);
                            }}
                          >
                            Archive
                          </TactileButton>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setHistoryNoticeId(notice.id);
                          setHistoryModalOpen(true);
                        }}
                        className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                        title="Revision History"
                        aria-label={`View revision history for ${notice.title}`}
                      >
                        <Icon name="clock" className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Focused Desktop Reading Pane */}
          {activeReadingNotice && (
            <aside
              aria-label="Selected notice reading pane"
              className="hidden lg:flex lg:col-span-7 flex-col rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden self-start sticky top-4"
            >
              <div className="bg-[#0B1528] px-6 py-4 text-white flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-mono text-[12px] text-blue-200">
                    {activeReadingNotice.noticeNumber || "UNNUMBERED DRAFT"} • v{activeReadingNotice.version}
                  </div>
                  <h2 className="text-[17px] font-bold font-serif truncate mt-0.5">
                    {activeReadingNotice.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedNoticeId(null)}
                  className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
                  aria-label="Close reading pane"
                >
                  <Icon name="x-mark" className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 rounded-xl border border-slate-200 p-4 text-[13px]">
                  <div>
                    <span className="block text-[12px] text-slate-500">Status</span>
                    <strong className="text-[#0B1528]">{activeReadingNotice.status}</strong>
                  </div>
                  <div>
                    <span className="block text-[12px] text-slate-500">Category</span>
                    <strong className="text-[#0B1528]">{activeReadingNotice.category}</strong>
                  </div>
                  <div>
                    <span className="block text-[12px] text-slate-500">Priority</span>
                    <strong className={activeReadingNotice.priority === "URGENT" ? "text-[#D92534]" : "text-[#0B1528]"}>
                      {activeReadingNotice.priority}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[12px] text-slate-500">Audience</span>
                    <strong className="text-[#0B1528]">
                      {activeReadingNotice.targetAudience.replace(/_/g, " ")}
                    </strong>
                  </div>
                </div>

                <div className="text-[15px] text-slate-800 whitespace-pre-wrap leading-relaxed">
                  {activeReadingNotice.content}
                </div>

                <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-[13px]">
                  <div className="text-slate-600">
                    Issued by <strong className="text-[#0B1528]">{activeReadingNotice.authorNameSnapshot}</strong>
                    {activeReadingNotice.authorTitleSnapshot ? ` • ${activeReadingNotice.authorTitleSnapshot}` : ""}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {activeReadingNotice.requiresAcknowledgement && (
                      <TactileButton
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setAckReportNoticeId(activeReadingNotice.id);
                          setAckReportModalOpen(true);
                        }}
                      >
                        Acknowledgement Report
                      </TactileButton>
                    )}
                    <TactileButton
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        setDetailNotice(activeReadingNotice);
                        setDetailModalOpen(true);
                      }}
                    >
                      Open Official Circular View
                    </TactileButton>
                  </div>
                </div>
              </div>
            </aside>
          )}
        </div>
      )}

      {/* Modals Mounting */}
      {formModalOpen && (
        <NoticeFormModal
          key={editingDraft?.id || "create-modal"}
          isOpen={formModalOpen}
          mode={formModalMode}
          initialData={editingDraft}
          audienceOptions={audienceOptions}
          onClose={() => setFormModalOpen(false)}
          onSaved={(savedNotice) => {
            setFormModalOpen(false);
            setNotification({
              type: "success",
              message: `Notice draft "${savedNotice.title}" successfully saved.`,
            });
            loadData();
          }}
        />
      )}

      {publishModalOpen && (
        <PublishConfirmModal
          key={publishingNotice?.id || "publish-modal"}
          isOpen={publishModalOpen}
          notice={publishingNotice}
          onClose={() => setPublishModalOpen(false)}
          onPublished={(publishedNotice) => {
            setPublishModalOpen(false);
            setNotification({
              type: "success",
              message: `Circular published successfully with circular reference ${publishedNotice.noticeNumber}.`,
            });
            loadData();
          }}
        />
      )}

      {revisionModalOpen && (
        <RevisionModal
          key={revisingNotice?.id || "revision-modal"}
          isOpen={revisionModalOpen}
          predecessor={revisingNotice}
          audienceOptions={audienceOptions}
          onClose={() => setRevisionModalOpen(false)}
          onRevisionCreated={(revNotice) => {
            setRevisionModalOpen(false);
            setNotification({
              type: "success",
              message: `Corrigendum revision published with circular reference ${revNotice.noticeNumber}.`,
            });
            loadData();
          }}
        />
      )}

      {archiveModalOpen && (
        <ArchiveConfirmModal
          key={archivingNotice?.id || "archive-modal"}
          isOpen={archiveModalOpen}
          notice={archivingNotice}
          onClose={() => setArchiveModalOpen(false)}
          onArchived={(archived) => {
            setArchiveModalOpen(false);
            setNotification({
              type: "success",
              message: `Notice ${archived.noticeNumber || archived.title} has been archived.`,
            });
            loadData();
          }}
        />
      )}

      {ackReportModalOpen && (
        <AcknowledgementReportModal
          key={ackReportNoticeId || "ack-report-modal"}
          isOpen={ackReportModalOpen}
          noticeId={ackReportNoticeId}
          onClose={() => setAckReportModalOpen(false)}
        />
      )}

      {historyModalOpen && (
        <RevisionHistoryModal
          key={historyNoticeId || "history-modal"}
          isOpen={historyModalOpen}
          noticeId={historyNoticeId}
          onClose={() => setHistoryModalOpen(false)}
          onSelectNotice={(item) => {
            setDetailNotice(item);
            setDetailModalOpen(true);
          }}
        />
      )}

      {detailModalOpen && (
        <NoticeDetailModal
          key={detailNotice?.id || "detail-modal"}
          isOpen={detailModalOpen}
          notice={detailNotice}
          onClose={() => setDetailModalOpen(false)}
          onEditDraft={(notice) => {
            setEditingDraft(notice);
            setFormModalMode("edit");
            setFormModalOpen(true);
          }}
          onPublishDraft={(notice) => {
            setPublishingNotice(notice);
            setPublishModalOpen(true);
          }}
          onRevise={(notice) => {
            setRevisingNotice(notice);
            setRevisionModalOpen(true);
          }}
          onArchive={(notice) => {
            setArchivingNotice(notice);
            setArchiveModalOpen(true);
          }}
          onViewAckReport={(noticeId) => {
            setAckReportNoticeId(noticeId);
            setAckReportModalOpen(true);
          }}
        />
      )}
    </div>
  );
};
