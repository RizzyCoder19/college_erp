"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { Icon } from "@/components/common/Icon";
import { IdentityPhoto } from "@/components/common/IdentityPhoto";
import { useAcademicYear } from "@/components/layout/AcademicYearContext";
import { getFacultyDossierAction } from "@/lib/actions/faculty";
import { getCurrentUserAction } from "@/lib/actions/auth";
import { hasPermission } from "@/lib/auth/roles";
import {
  getStaffProfilePhotoStateAction,
  uploadStaffProfilePhotoAction,
  verifyStaffProfilePhotoAction,
} from "@/lib/actions/profilePhotos";
import type { FacultyDossierData } from "@/lib/dal/facultyRepository";
import type { ProfilePhotoStateDTO } from "@/lib/dal/profilePhotoRepository";

interface FacultyDossierViewProps {
  staffId: string;
}

type FacultyTab = "overview" | "assignments" | "timetable" | "documents" | "photo";

const DAY_ORDER = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];

export const FacultyDossierView: React.FC<FacultyDossierViewProps> = ({ staffId }) => {
  const { selectedYearCode, currentYear } = useAcademicYear();
  const [activeTab, setActiveTab] = useState<FacultyTab>("overview");
  const [dossier, setDossier] = useState<FacultyDossierData | null>(null);
  const [photoState, setPhotoState] = useState<ProfilePhotoStateDTO | null>(null);
  const [canManagePhotos, setCanManagePhotos] = useState(false);
  const [canUploadOwnPhoto, setCanUploadOwnPhoto] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoReviewBusy, setPhotoReviewBusy] = useState(false);
  const [photoRejectReason, setPhotoRejectReason] = useState("");
  const [photoMessage, setPhotoMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const tab = new URLSearchParams(window.location.search).get("tab") as FacultyTab | null;
      if (tab && ["overview", "assignments", "timetable", "documents", "photo"].includes(tab)) {
        setActiveTab(tab);
      }
    }
  }, []);

  const loadDossier = useCallback(async () => {
    setIsLoading(true);
    setErrorCode(null);
    setErrorMessage(null);
    try {
      const [dosRes, userRes] = await Promise.all([
        getFacultyDossierAction(staffId, selectedYearCode || undefined),
        getCurrentUserAction(),
      ]);

      if (userRes.success && userRes.data) {
        const u = userRes.data;
        const adminCanWrite = hasPermission(u.role, "WRITE_FACULTY");
        setCanManagePhotos(adminCanWrite);
        setCanUploadOwnPhoto(
          adminCanWrite || (u.role === "FACULTY_MEMBER" && Boolean(u.staffId) && u.staffId === staffId)
        );
      }

      if (!dosRes.success || !dosRes.data) {
        setErrorCode(dosRes.code || "LOAD_ERROR");
        setErrorMessage(dosRes.error || "Unable to retrieve faculty profile.");
        setDossier(null);
        setPhotoState(null);
      } else {
        setDossier(dosRes.data);
        getStaffProfilePhotoStateAction(dosRes.data.staff.id)
          .then((pRes) => {
            if (pRes.success && pRes.data) setPhotoState(pRes.data);
          })
          .catch(() => {});
      }
    } catch (err) {
      setErrorCode("NETWORK_ERROR");
      setErrorMessage(err instanceof Error ? err.message : "Network error loading faculty dossier.");
    } finally {
      setIsLoading(false);
    }
  }, [staffId, selectedYearCode]);

  useEffect(() => {
    loadDossier();
  }, [loadDossier]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !dossier) return;
    setPhotoUploading(true);
    setPhotoMessage(null);
    try {
      const fd = new FormData();
      fd.set("file", file);
      const res = await uploadStaffProfilePhotoAction(dossier.staff.id, fd);
      if (res.success) {
        setPhotoMessage({ type: "success", text: "Photograph uploaded and placed in Pending Review." });
        const st = await getStaffProfilePhotoStateAction(dossier.staff.id);
        if (st.success && st.data) setPhotoState(st.data);
      } else {
        setPhotoMessage({ type: "error", text: res.error || "Unable to upload photograph." });
      }
    } catch {
      setPhotoMessage({ type: "error", text: "Network error uploading photograph." });
    } finally {
      setPhotoUploading(false);
    }
  };

  const handlePhotoDecision = async (decision: "VERIFIED" | "REJECTED") => {
    if (!dossier || !photoState?.latestPhotoId) return;
    if (decision === "REJECTED" && photoRejectReason.trim().length < 3) {
      setPhotoMessage({ type: "error", text: "Please provide a brief rejection reason (at least 3 characters)." });
      return;
    }
    setPhotoReviewBusy(true);
    setPhotoMessage(null);
    try {
      const res = await verifyStaffProfilePhotoAction(
        photoState.latestPhotoId,
        decision,
        decision === "REJECTED" ? photoRejectReason.trim() : undefined
      );
      if (res.success) {
        setPhotoRejectReason("");
        setPhotoMessage({
          type: "success",
          text: decision === "VERIFIED" ? "Photograph verified as official profile photo." : "Photograph rejected.",
        });
        const st = await getStaffProfilePhotoStateAction(dossier.staff.id);
        if (st.success && st.data) setPhotoState(st.data);
      } else {
        setPhotoMessage({ type: "error", text: res.error || "Unable to record verification decision." });
      }
    } catch {
      setPhotoMessage({ type: "error", text: "Network error updating photograph status." });
    } finally {
      setPhotoReviewBusy(false);
    }
  };

  const switchTab = (tab: FacultyTab) => {
    setActiveTab(tab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", tab);
      window.history.replaceState(null, "", url.pathname + url.search);
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center rounded-2xl border border-slate-200 bg-white p-8 text-xs text-slate-500 shadow-xs">
        <span className="flex items-center space-x-2">
          <span className="h-2 w-2 rounded-full bg-[#0F2447] animate-pulse" />
          <span className="font-medium text-slate-600">Loading Faculty Dossier...</span>
        </span>
      </div>
    );
  }

  if (errorCode || !dossier) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-xs space-y-3">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-[#D92534]">
          <Icon name="exclamation-triangle" className="h-6 w-6" />
        </div>
        <h2 className="text-base font-bold text-slate-900">
          {errorCode === "FORBIDDEN" ? "Access Denied" : errorCode === "NOT_FOUND" ? "Faculty Record Not Found" : "Unable to Load Faculty Dossier"}
        </h2>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          {errorMessage || "The requested faculty profile could not be retrieved."}
        </p>
        <div className="pt-2">
          <Link
            href="/modules/faculty"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Icon name="arrow-left" className="h-3.5 w-3.5" />
            <span>Back to Faculty Directory</span>
          </Link>
        </div>
      </div>
    );
  }

  const { staff, teachingAssignments, timetableEntries, workloadSummary, viewingAcademicYear } = dossier;
  const sortedTimetable = [...timetableEntries].sort((a, b) => {
    const da = DAY_ORDER.indexOf(a.dayOfWeek);
    const db = DAY_ORDER.indexOf(b.dayOfWeek);
    if (da !== db) return da - db;
    return a.startTime.localeCompare(b.startTime);
  });

  const tabs: Array<{ id: FacultyTab; label: string; count?: number }> = [
    { id: "overview", label: "Overview" },
    { id: "assignments", label: "Teaching Assignments", count: teachingAssignments.length },
    { id: "timetable", label: "Timetable & Workload", count: timetableEntries.length },
    { id: "documents", label: "Documents" },
    { id: "photo", label: "Photo & Verification" },
  ];

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center space-x-2 text-xs text-slate-500">
          <Link href="/modules/faculty" className="font-medium hover:text-[#0F2447] transition-colors">
            Faculty Directory
          </Link>
          <span>/</span>
          <span className="font-mono text-slate-400">{staff.employeeId}</span>
          <span>/</span>
          <span className="font-bold text-slate-900 truncate max-w-[200px] sm:max-w-none">{staff.fullName}</span>
        </div>
        <Link
          href="/modules/faculty"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
        >
          <Icon name="arrow-left" className="h-3.5 w-3.5" />
          <span>Back to Directory</span>
        </Link>
      </div>

      {/* Identity Header Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-start sm:items-center gap-4">
            <IdentityPhoto
              fullName={staff.fullName}
              identityKind="faculty"
              identityId={staff.id}
              photoUrl={photoState?.verifiedPhotoUrl ?? null}
              status={photoState?.status ?? "NONE"}
              size="xl"
              showStatusPill={Boolean(photoState && photoState.status !== "NONE")}
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  {staff.fullName}
                </h1>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                    staff.status === "ACTIVE"
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-amber-50 text-amber-700 border-amber-200"
                  }`}
                >
                  {staff.status.replace("_", " ")}
                </span>
                {viewingAcademicYear && (
                  <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                    Viewing AY {viewingAcademicYear.code}
                    {currentYear?.code === viewingAcademicYear.code ? " (Current)" : " (Historical)"}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs font-medium text-slate-700">
                {staff.designation} • {staff.department.name} ({staff.department.code})
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => navigator.clipboard?.writeText(staff.employeeId)}
                  title="Click to copy Employee ID"
                  aria-label={`Copy Employee ID ${staff.employeeId}`}
                  className="rounded-md border border-blue-200 bg-blue-50 px-2.5 py-0.5 font-mono font-semibold text-[#0F2447] hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 transition-colors cursor-pointer"
                >
                  ID: {staff.employeeId}
                </button>
                <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-600">
                  {staff.category}
                </span>
                {staff.employmentType && (
                  <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-slate-600">
                    {staff.employmentType}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start md:self-center">
            <button
              type="button"
              onClick={loadDossier}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <Icon name="arrow-path" className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      </div>

      {/* Summary Metrics (strictly real DB counts for selected viewing year) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Assignments ({viewingAcademicYear?.code ?? "All"})
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{workloadSummary.assignmentsInScope}</div>
          <div className="text-[11px] text-slate-500">
            {workloadSummary.legacyUnmappedAssignmentsCount > 0
              ? `${workloadSummary.legacyUnmappedAssignmentsCount} unmapped legacy`
              : "Active year scope"}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Assigned Hours / Wk</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{workloadSummary.prescribedWeeklyHours}</div>
          <div className="text-[11px] text-slate-500">From teaching assignments</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Scheduled Hours / Wk</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{workloadSummary.scheduledTimetableHours}</div>
          <div className="text-[11px] text-slate-500">From timetable matrix</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Recorded Sessions</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{workloadSummary.recordedAttendanceSessionsCount}</div>
          <div className="text-[11px] text-slate-500">Non-cancelled attendance</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => switchTab(t.id)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === t.id
                ? "bg-[#0F2447] text-white shadow-xs"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <span>{t.label}</span>
            {typeof t.count === "number" && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  activeTab === t.id ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
                }`}
              >
                {t.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === "overview" && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#0F2447]">Institutional Identity</h2>
            <dl className="space-y-2 text-xs">
              <div><dt className="text-slate-400">Full Name</dt><dd className="font-semibold text-slate-900">{staff.fullName}</dd></div>
              <div><dt className="text-slate-400">Employee ID</dt><dd className="font-mono font-semibold text-slate-900">{staff.employeeId}</dd></div>
              <div><dt className="text-slate-400">Designation</dt><dd className="font-medium text-slate-800">{staff.designation}</dd></div>
              <div><dt className="text-slate-400">Department</dt><dd className="font-medium text-slate-800">{staff.department.name}</dd></div>
              <div><dt className="text-slate-400">Date of Joining</dt><dd className="font-medium text-slate-800">{new Date(staff.dateOfJoining).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</dd></div>
            </dl>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#0F2447]">Contact & Office</h2>
            <dl className="space-y-2 text-xs">
              <div><dt className="text-slate-400">Institutional Email</dt><dd className="font-medium text-slate-900 break-all">{staff.email}</dd></div>
              <div><dt className="text-slate-400">Phone</dt><dd className="font-mono font-medium text-slate-800">{staff.phone}</dd></div>
              <div><dt className="text-slate-400">Office Location</dt><dd className="font-medium text-slate-800">{staff.officeLocation || "Not recorded"}</dd></div>
              <div>
                <dt className="text-slate-400">Portal Account</dt>
                <dd className="font-medium text-slate-800">
                  {staff.hasLoginAccount ? `Linked (${staff.accountActive ? "Active" : "Inactive"})` : "Not provisioned"}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#0F2447]">Recorded Credentials</h2>
            <dl className="space-y-2 text-xs">
              <div><dt className="text-slate-400">Qualification</dt><dd className="font-medium text-slate-800">{staff.qualification || "Not recorded"}</dd></div>
              <div><dt className="text-slate-400">Specialization</dt><dd className="font-medium text-slate-800">{staff.specialization || "Not recorded"}</dd></div>
              <div><dt className="text-slate-400">Employment Type</dt><dd className="font-medium text-slate-800">{staff.employmentType || "Not recorded"}</dd></div>
              <div><dt className="text-slate-400">Target Workload</dt><dd className="font-medium text-slate-800">{staff.workloadHours !== null ? `${staff.workloadHours} hrs/wk` : "Not recorded"}</dd></div>
            </dl>
          </div>
        </div>
      )}

      {activeTab === "assignments" && (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Multi-Year Teaching Assignments</h2>
              <p className="text-[11px] text-slate-500">
                Displays full assignment history across academic years. Legacy rows without an assigned year are labelled honestly.
              </p>
            </div>
          </div>
          {teachingAssignments.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No teaching assignments recorded for this faculty member.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Academic Year</th>
                    <th className="py-3 px-4">Subject</th>
                    <th className="py-3 px-4">Programme / Sem</th>
                    <th className="py-3 px-4">Division</th>
                    <th className="py-3 px-4 text-right">Weekly Hrs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {teachingAssignments.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 whitespace-nowrap">
                        {a.isLegacyUnmapped ? (
                          <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                            Unmapped legacy
                          </span>
                        ) : (
                          <span className="font-mono font-semibold text-slate-800">
                            {a.academicYear?.code}
                            {a.academicYear?.isCurrent ? " (Current)" : ""}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{a.subject.title}</div>
                        <div className="font-mono text-[10px] text-slate-400">{a.subject.code} • {a.subject.subjectType}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-800">{a.programme.code}</div>
                        <div className="text-[11px] text-slate-400">Semester {a.semesterNumber}</div>
                      </td>
                      <td className="py-3 px-4">{a.divisionName || "Cohort-Wide"}</td>
                      <td className="py-3 px-4 text-right font-mono font-semibold">{a.weeklyHours}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === "timetable" && (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
          <div className="border-b border-slate-100 px-5 py-3.5">
            <h2 className="text-sm font-bold text-slate-900">
              Timetable & Workload ({viewingAcademicYear ? `AY ${viewingAcademicYear.code}` : "All Years"})
            </h2>
            <p className="text-[11px] text-slate-500">
              Scheduled slots shown here are filtered to the selected academic year. Missing entries indicate no scheduled timetable slots for that year, not zero actual teaching activity.
            </p>
          </div>
          {sortedTimetable.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No timetable entries recorded for this faculty member in the selected academic year.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Day</th>
                    <th className="py-3 px-4">Time</th>
                    <th className="py-3 px-4">Subject</th>
                    <th className="py-3 px-4">Cohort</th>
                    <th className="py-3 px-4">Room</th>
                    <th className="py-3 px-4 text-right">Hrs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {sortedTimetable.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-semibold text-slate-900">{t.dayOfWeek}</td>
                      <td className="py-3 px-4 font-mono">{t.startTime} – {t.endTime}</td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{t.subjectTitle}</div>
                        <div className="font-mono text-[10px] text-slate-400">{t.subjectCode}</div>
                      </td>
                      <td className="py-3 px-4">{t.programmeCode} S{t.semesterNumber} • {t.divisionName || "Cohort-Wide"}</td>
                      <td className="py-3 px-4">{t.room || "—"}</td>
                      <td className="py-3 px-4 text-right font-mono">{t.durationHours}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === "documents" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs space-y-2">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500">
            <Icon name="document-text" className="h-5 w-5" />
          </div>
          <h2 className="text-sm font-bold text-slate-900">Faculty HR Document Vault Not Yet Implemented</h2>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Only verified faculty <strong>profile photographs</strong> are currently supported in CampusOS (under the <em>Photo &amp; Verification</em> tab). General staff document storage (contracts, certificates, IDs) is not yet part of the database schema.
          </p>
        </div>
      )}

      {activeTab === "photo" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <IdentityPhoto
                fullName={staff.fullName}
                photoUrl={photoState?.verifiedPhotoUrl ?? null}
                status={photoState?.status ?? "NONE"}
                size="xl"
                showStatusPill
              />
              <div className="space-y-1 text-xs">
                <h2 className="text-sm font-bold text-slate-900">Official Profile Photograph</h2>
                <p className="text-slate-500">
                  Accepts JPEG or PNG up to 2 MB. Uploaded photos remain <strong>Pending Review</strong> until verified by an authorized administrator.
                </p>
                <p className="text-[11px] text-slate-400">
                  Current status: <strong className="text-slate-700">{photoState?.status ?? "NONE"}</strong>
                  {photoState?.version ? ` • Version ${photoState.version}` : ""}
                </p>
              </div>
            </div>
            {canUploadOwnPhoto && (
              <label className="inline-flex items-center justify-center rounded-xl bg-[#0F2447] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1a3461] cursor-pointer shrink-0">
                <span>{photoUploading ? "Uploading..." : photoState?.status === "VERIFIED" ? "Replace Photo" : "Upload Photo"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                  className="sr-only"
                  disabled={photoUploading}
                  onChange={handlePhotoUpload}
                />
              </label>
            )}
          </div>

          {photoMessage && (
            <div
              className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                photoMessage.type === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-rose-200 bg-rose-50 text-rose-800"
              }`}
            >
              {photoMessage.text}
            </div>
          )}

          {canManagePhotos && photoState?.status === "PENDING_VERIFICATION" && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              <div>
                <div className="font-bold">Pending Administrator Verification (v{photoState.version})</div>
                <div className="text-[11px] text-amber-800">
                  Verify to make this the official photograph, or reject with a reason.
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={photoRejectReason}
                  onChange={(e) => setPhotoRejectReason(e.target.value)}
                  placeholder="Rejection reason (if rejecting)"
                  className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-[11px] text-slate-800"
                />
                <button
                  type="button"
                  disabled={photoReviewBusy}
                  onClick={() => handlePhotoDecision("VERIFIED")}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  Verify Photo
                </button>
                <button
                  type="button"
                  disabled={photoReviewBusy}
                  onClick={() => handlePhotoDecision("REJECTED")}
                  className="rounded-lg bg-rose-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                >
                  Reject
                </button>
              </div>
            </div>
          )}

          {photoState?.status === "REJECTED" && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
              <span className="font-bold">Latest photograph rejected:</span>{" "}
              {photoState.rejectionReason || "No reason recorded."}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
