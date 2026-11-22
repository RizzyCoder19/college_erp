"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import { Icon } from "@/components/common/Icon";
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

export const NoticesView: React.FC = () => {
  // Navigation & Filter State
  const [activeTab, setActiveTab] = useState<ActiveTab>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [selectedPriority, setSelectedPriority] = useState<string>("ALL");
  const [selectedAudience, setSelectedAudience] = useState<string>("ALL");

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

  // Fetch notices & metrics from server on filter change
  useEffect(() => {
    let active = true;
    const fetchNotices = async () => {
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

        if (!active) return;
        if (metricsRes.success && metricsRes.data) {
          setMetrics(metricsRes.data);
        }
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

    void fetchNotices();
    return () => {
      active = false;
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

  return (
    <div className="space-y-6">
      {/* Breadcrumb Navigation */}
      <nav aria-label="Breadcrumb" className="flex items-center space-x-2 text-xs text-slate-500">
        <Link href="/" className="hover:text-[#1657D9] flex items-center space-x-1 font-medium">
          <Icon name="arrow-left" className="h-3.5 w-3.5" />
          <span>Dashboard</span>
        </Link>
        <span>/</span>
        <span className="text-slate-400">Modules</span>
        <span>/</span>
        <span className="font-bold text-slate-900">Notices & Broadcasts</span>
      </nav>

      {/* Module Banner Header */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 shadow-xs group bg-[#071322]">
        <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
          <Image
            src="/images/campus-illuminated-sign.png"
            alt="R. P. Institute of Hospitality & Management Campus Signage"
            fill
            sizes="100vw"
            className="object-cover object-right opacity-80 transition-transform duration-700 ease-out group-hover:scale-108"
            priority
          />
          <div className="absolute inset-0 bg-gradient-to-r from-white via-white/95 to-white/70 z-10 backdrop-blur-[1.5px]"></div>
        </div>

        <div className="relative z-10 p-6 sm:p-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start space-x-4">
              <div className="p-3.5 rounded-2xl bg-blue-50 text-[#1657D9] border border-blue-100 shrink-0">
                <Icon name="document-text" className="h-8 w-8" />
              </div>
              <div>
                <div className="flex items-center space-x-2">
                  <h1 className="text-xl sm:text-2xl font-bold font-serif text-[#0B1528] tracking-tight">
                    Institutional Notices & Broadcasts
                  </h1>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-[#1657D9] border border-blue-200">
                    Live Operational Workspace
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600 max-w-2xl leading-relaxed">
                  Official circular issuance, atomic sequential numbering, corrigenda lineage management,
                  and verifiable recipient acknowledgement compliance.
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-3 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setEditingDraft(null);
                  setFormModalMode("create");
                  setFormModalOpen(true);
                }}
                className="px-4 py-2.5 bg-[#1657D9] text-white rounded-xl text-xs font-semibold hover:bg-blue-700 transition-all shadow-sm flex items-center space-x-2 cursor-pointer"
              >
                <Icon name="pencil" className="w-4 h-4" />
                <span>+ New Notice Draft</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Real-time Notification Banner */}
      {notification && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between text-xs animate-in fade-in duration-200 ${
            notification.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          <div className="flex items-center space-x-2">
            <Icon
              name={notification.type === "success" ? "check-circle" : "shield-alert"}
              className="w-4 h-4 shrink-0"
            />
            <span className="font-medium">{notification.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotification(null)}
            className="text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <Icon name="x-mark" className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {/* Total Published */}
        <div
          onClick={() => setActiveTab("PUBLISHED")}
          className={`p-4 rounded-xl border transition-all cursor-pointer ${
            activeTab === "PUBLISHED"
              ? "bg-blue-50/80 border-[#1657D9] shadow-xs"
              : "bg-white border-slate-200 hover:border-slate-300"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Active Circulars
            </span>
            <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600">
              <Icon name="check-circle" className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold font-serif text-slate-900 mt-2">
            {metrics.totalPublished}
          </p>
          <p className="text-[10px] text-slate-400 mt-0.5">Published & active in circulation</p>
        </div>

        {/* Drafts */}
        <div
          onClick={() => setActiveTab("DRAFT")}
          className={`p-4 rounded-xl border transition-all cursor-pointer ${
            activeTab === "DRAFT"
              ? "bg-blue-50/80 border-[#1657D9] shadow-xs"
              : "bg-white border-slate-200 hover:border-slate-300"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Drafts in Preparation
            </span>
            <div className="p-1.5 rounded-lg bg-amber-50 text-amber-600">
              <Icon name="pencil" className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold font-serif text-slate-900 mt-2">
            {metrics.totalDrafts}
          </p>
          <p className="text-[10px] text-slate-400 mt-0.5">Awaiting publication & sequence</p>
        </div>

        {/* Awaiting Acknowledgement */}
        <div className="p-4 rounded-xl border bg-white border-slate-200">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Acknowledgement Audits
            </span>
            <div className="p-1.5 rounded-lg bg-blue-50 text-[#1657D9]">
              <Icon name="clipboard-check" className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold font-serif text-slate-900 mt-2">
            {metrics.awaitingAcknowledgement}
          </p>
          <p className="text-[10px] text-slate-400 mt-0.5">Mandatory sign-off circulars</p>
        </div>

        {/* Total Archived */}
        <div
          onClick={() => setActiveTab("ARCHIVED")}
          className={`p-4 rounded-xl border transition-all cursor-pointer ${
            activeTab === "ARCHIVED"
              ? "bg-blue-50/80 border-[#1657D9] shadow-xs"
              : "bg-white border-slate-200 hover:border-slate-300"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Archived Ledger
            </span>
            <div className="p-1.5 rounded-lg bg-slate-100 text-slate-600">
              <Icon name="folder" className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold font-serif text-slate-900 mt-2">
            {metrics.totalArchived}
          </p>
          <p className="text-[10px] text-slate-400 mt-0.5">Withdrawn statutory archive</p>
        </div>
      </div>

      {/* Main Workspace Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {/* Tabs & Search Filter Header */}
        <div className="p-5 border-b border-slate-200 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* Filter Tabs */}
            <div className="flex items-center space-x-1 bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setActiveTab("ALL")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeTab === "ALL"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                All Notices
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("PUBLISHED")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeTab === "PUBLISHED"
                    ? "bg-white text-emerald-800 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Published ({metrics.totalPublished})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("DRAFT")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeTab === "DRAFT"
                    ? "bg-white text-amber-800 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Drafts ({metrics.totalDrafts})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("ARCHIVED")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeTab === "ARCHIVED"
                    ? "bg-white text-slate-800 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Archived ({metrics.totalArchived})
              </button>
            </div>

            {/* Search Input */}
            <div className="relative w-full sm:w-72">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search circulars, subjects, numbers..."
                className="w-full pl-8 pr-3 py-2 border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1657D9]"
              />
              <Icon
                name="search"
                className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2"
              />
            </div>
          </div>

          {/* Secondary Filters Strip */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {/* Category Filter */}
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-[#1657D9]"
            >
              <option value="ALL">All Categories</option>
              <option value="ADMINISTRATIVE">Administrative</option>
              <option value="ACADEMIC">Academic</option>
              <option value="EXAMINATION">Examination</option>
              <option value="FACILITY">Facility</option>
              <option value="EVENT">Event</option>
            </select>

            {/* Priority Filter */}
            <select
              value={selectedPriority}
              onChange={(e) => setSelectedPriority(e.target.value)}
              className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-[#1657D9]"
            >
              <option value="ALL">All Priorities</option>
              <option value="NORMAL">Normal Priority</option>
              <option value="HIGH">High Priority</option>
              <option value="URGENT">Urgent (Red Alert)</option>
            </select>

            {/* Audience Filter */}
            <select
              value={selectedAudience}
              onChange={(e) => setSelectedAudience(e.target.value)}
              className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-[#1657D9]"
            >
              <option value="ALL">All Audiences</option>
              <option value="CAMPUS_WIDE">Campus Wide</option>
              <option value="STUDENTS_ONLY">Students Only</option>
              <option value="FACULTY_ONLY">Faculty Only</option>
              <option value="DEPARTMENT_SCOPED">Department Scoped</option>
              <option value="PROGRAMME_SCOPED">Programme Scoped</option>
            </select>

            {(selectedCategory !== "ALL" || selectedPriority !== "ALL" || selectedAudience !== "ALL" || searchQuery) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory("ALL");
                  setSelectedPriority("ALL");
                  setSelectedAudience("ALL");
                  setSearchQuery("");
                }}
                className="text-xs text-[#1657D9] hover:underline font-medium cursor-pointer"
              >
                Reset Filters
              </button>
            )}

            <div className="ml-auto flex items-center space-x-2">
              <button
                type="button"
                onClick={loadData}
                disabled={isLoading}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 transition cursor-pointer"
                title="Refresh Register"
              >
                <Icon name="arrow-path" className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>
        </div>

        {/* Notices Register Table */}
        <div className="overflow-x-auto">
          {serverError && (
            <div className="p-6 text-center text-xs text-red-600 bg-red-50/50">
              <p className="font-semibold">{serverError}</p>
            </div>
          )}

          {isLoading ? (
            <div className="py-20 text-center space-y-3">
              <div className="w-8 h-8 border-3 border-[#1657D9]/20 border-t-[#1657D9] rounded-full animate-spin mx-auto"></div>
              <p className="text-xs text-slate-500 font-medium">Loading institutional notices register...</p>
            </div>
          ) : notices.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto text-slate-400">
                <Icon name="document-text" className="w-6 h-6" />
              </div>
              <h3 className="font-bold text-slate-700 text-sm">No notices match your selection</h3>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                No active notices or drafts match the current tab and filter criteria. You can create a new notice draft above.
              </p>
            </div>
          ) : (
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50/70 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3">Circular Ref / Status</th>
                  <th className="px-5 py-3">Subject & Notice Overview</th>
                  <th className="px-5 py-3">Classification</th>
                  <th className="px-5 py-3">Audience Scope</th>
                  <th className="px-5 py-3">Compliance & Dates</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {notices.map((notice) => {
                  const isDraft = notice.status === "DRAFT";
                  const isPublished = notice.status === "PUBLISHED";
                  const isArchived = notice.status === "ARCHIVED";
                  const isUrgent = notice.priority === "URGENT";

                  return (
                    <tr
                      key={notice.id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        isUrgent && isPublished ? "bg-red-50/20" : ""
                      }`}
                    >
                      {/* Notice Number & Version */}
                      <td className="px-5 py-4 align-top whitespace-nowrap">
                        <div className="space-y-1">
                          <span
                            className={`font-mono text-xs font-bold block ${
                              notice.noticeNumber ? "text-slate-900" : "text-amber-800"
                            }`}
                          >
                            {notice.noticeNumber || "[DRAFT NOTICE]"}
                          </span>
                          <div className="flex items-center space-x-1.5">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                                isPublished
                                  ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                  : isDraft
                                  ? "bg-amber-50 text-amber-800 border border-amber-200"
                                  : isArchived
                                  ? "bg-slate-100 text-slate-700 border border-slate-200"
                                  : "bg-gray-100 text-gray-600 border border-gray-200"
                              }`}
                            >
                              {notice.status}
                            </span>
                            <span className="text-[10px] font-medium text-slate-400">
                              v{notice.version}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Subject & Content excerpt */}
                      <td className="px-5 py-4 align-top max-w-md">
                        <div className="space-y-1">
                          <button
                            type="button"
                            onClick={() => {
                              setDetailNotice(notice);
                              setDetailModalOpen(true);
                            }}
                            className="text-left font-bold text-slate-900 hover:text-[#1657D9] transition-colors line-clamp-1 cursor-pointer"
                          >
                            {notice.title}
                          </button>
                          <p className="text-slate-500 text-[11px] line-clamp-2 leading-relaxed">
                            {notice.content}
                          </p>
                          <div className="text-[10px] text-slate-400 pt-0.5">
                            Author: {notice.authorNameSnapshot}
                            {notice.authorTitleSnapshot ? ` • ${notice.authorTitleSnapshot}` : ""}
                          </div>
                        </div>
                      </td>

                      {/* Classification (Category & Priority) */}
                      <td className="px-5 py-4 align-top whitespace-nowrap">
                        <div className="space-y-1.5">
                          <span className="inline-block px-2 py-0.5 bg-slate-100 text-slate-700 rounded text-[10px] font-medium border border-slate-200">
                            {notice.category}
                          </span>
                          <div>
                            <span
                              className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                                isUrgent
                                  ? "bg-red-50 text-[#D92534] border border-red-200 animate-pulse"
                                  : notice.priority === "HIGH"
                                  ? "bg-amber-50 text-amber-800 border border-amber-200"
                                  : "bg-slate-50 text-slate-600 border border-slate-200"
                              }`}
                            >
                              {isUrgent && <span className="w-1.5 h-1.5 rounded-full bg-[#D92534]"></span>}
                              <span>{notice.priority}</span>
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Target Audience */}
                      <td className="px-5 py-4 align-top">
                        <div className="space-y-1">
                          <span className="font-medium text-slate-800 text-[11px] block">
                            {notice.targetAudience.replace("_", " ")}
                          </span>
                          {notice.departmentName && (
                            <span className="text-[10px] text-slate-500 block">
                              Dept: {notice.departmentName}
                            </span>
                          )}
                          {notice.programmeName && (
                            <span className="text-[10px] text-slate-500 block">
                              Prog: {notice.programmeName}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Compliance & Dates */}
                      <td className="px-5 py-4 align-top whitespace-nowrap">
                        <div className="space-y-1.5 text-[11px]">
                          <div className="text-slate-600">
                            {notice.publishedAt
                              ? `Published: ${new Date(notice.publishedAt).toLocaleDateString()}`
                              : `Updated: ${new Date(notice.updatedAt).toLocaleDateString()}`}
                          </div>

                          {notice.requiresAcknowledgement ? (
                            <button
                              type="button"
                              onClick={() => {
                                setAckReportNoticeId(notice.id);
                                setAckReportModalOpen(true);
                              }}
                              className="inline-flex items-center space-x-1 px-2 py-0.5 bg-blue-50 text-[#1657D9] rounded-md font-semibold text-[10px] hover:bg-blue-100 transition cursor-pointer"
                              title="Click to view full cohort acknowledgement audit report"
                            >
                              <Icon name="clipboard-check" className="w-3.5 h-3.5" />
                              <span>Ack Required</span>
                            </button>
                          ) : (
                            <span className="text-slate-400 text-[10px]">Information Only</span>
                          )}
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="px-5 py-4 align-top text-right whitespace-nowrap">
                        <div className="flex items-center justify-end space-x-2">
                          <button
                            type="button"
                            onClick={() => {
                              setDetailNotice(notice);
                              setDetailModalOpen(true);
                            }}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition cursor-pointer"
                            title="View Full Notice"
                          >
                            <Icon name="eye" className="w-4 h-4" />
                          </button>

                          {isDraft && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingDraft(notice);
                                  setFormModalMode("edit");
                                  setFormModalOpen(true);
                                }}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-blue-50 hover:text-[#1657D9] transition cursor-pointer"
                                title="Edit Draft"
                              >
                                <Icon name="pencil" className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setPublishingNotice(notice);
                                  setPublishModalOpen(true);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold text-[11px] hover:bg-emerald-700 transition shadow-2xs cursor-pointer"
                                title="Publish Circular"
                              >
                                Publish
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteDraft(notice)}
                                className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 transition cursor-pointer"
                                title="Delete Draft"
                              >
                                <Icon name="trash" className="w-4 h-4" />
                              </button>
                            </>
                          )}

                          {isPublished && notice.isLatest && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setRevisingNotice(notice);
                                  setRevisionModalOpen(true);
                                }}
                                className="p-1.5 rounded-lg border border-amber-200 text-amber-700 hover:bg-amber-50 transition cursor-pointer"
                                title="Issue Corrigendum Revision"
                              >
                                <Icon name="document-duplicate" className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setArchivingNotice(notice);
                                  setArchiveModalOpen(true);
                                }}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                                title="Archive Circular"
                              >
                                <Icon name="folder" className="w-4 h-4" />
                              </button>
                            </>
                          )}

                          {/* Revision History Link */}
                          <button
                            type="button"
                            onClick={() => {
                              setHistoryNoticeId(notice.id);
                              setHistoryModalOpen(true);
                            }}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                            title="View Revision History Lineage"
                          >
                            <Icon name="clock" className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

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
