"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/common/Icon";
import { useAcademicYear } from "@/components/layout/AcademicYearContext";
import {
  getFacilitiesOverviewAction,
  createCampusResourceAction,
  createResourceBookingAction,
  decideResourceBookingAction,
  createMaintenanceRecordAction,
  updateMaintenanceStatusAction,
} from "@/lib/actions/facilities";
import type { FacilitiesOverviewDTO } from "@/lib/dal/facilitiesRepository";

type TabKey = "RESOURCES" | "BOOKINGS" | "MAINTENANCE";

const BADGE: Record<string, string> = {
  AVAILABLE: "bg-emerald-50 text-emerald-700 border-emerald-200",
  MAINTENANCE: "bg-amber-50 text-amber-700 border-amber-200",
  RETIRED: "bg-slate-100 text-slate-500 border-slate-200",
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
  APPROVED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  REJECTED: "bg-rose-50 text-rose-700 border-rose-200",
  CANCELLED: "bg-slate-100 text-slate-500 border-slate-200",
  OPEN: "bg-rose-50 text-rose-700 border-rose-200",
  IN_PROGRESS: "bg-amber-50 text-amber-700 border-amber-200",
  RESOLVED: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

export const FacilitiesView: React.FC = () => {
  const { selectedYearCode } = useAcademicYear();
  const [tab, setTab] = useState<TabKey>("RESOURCES");
  const [data, setData] = useState<FacilitiesOverviewDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  // Forms
  const [showResForm, setShowResForm] = useState(false);
  const [resCode, setResCode] = useState("");
  const [resName, setResName] = useState("");
  const [resCat, setResCat] = useState("CLASSROOM");
  const [resLoc, setResLoc] = useState("");
  const [resCap, setResCap] = useState("");

  const [showBookForm, setShowBookForm] = useState(false);
  const [bookResId, setBookResId] = useState("");
  const [bookPurpose, setBookPurpose] = useState("");
  const [bookStart, setBookStart] = useState("");
  const [bookEnd, setBookEnd] = useState("");

  const [showMaintForm, setShowMaintForm] = useState(false);
  const [maintResId, setMaintResId] = useState("");
  const [maintTitle, setMaintTitle] = useState("");
  const [maintDesc, setMaintDesc] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await getFacilitiesOverviewAction();
    if (res.success && res.data) {
      setData(res.data);
      const firstId = res.data.resources[0]?.id || "";
      if (!bookResId && firstId) setBookResId(firstId);
      if (!maintResId && firstId) setMaintResId(firstId);
    } else {
      setError(res.error || "Unable to load facilities records.");
    }
    setLoading(false);
  }, [bookResId, maintResId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleAddResource = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    const res = await createCampusResourceAction({
      code: resCode,
      name: resName,
      category: resCat,
      location: resLoc,
      capacity: resCap.trim() ? Number(resCap) : null,
    });
    if (res.success) {
      setResCode("");
      setResName("");
      setResLoc("");
      setResCap("");
      setShowResForm(false);
      setFeedback(`Resource '${res.data?.code}' added.`);
      await loadData();
    } else {
      setError(res.error || "Failed to add resource.");
    }
  };

  const handleAddBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    const res = await createResourceBookingAction({
      resourceId: bookResId,
      purpose: bookPurpose,
      startTimeIso: new Date(bookStart).toISOString(),
      endTimeIso: new Date(bookEnd).toISOString(),
      academicYearCode: selectedYearCode || undefined,
    });
    if (res.success) {
      setBookPurpose("");
      setBookStart("");
      setBookEnd("");
      setShowBookForm(false);
      setFeedback("Booking request submitted as PENDING approval.");
      await loadData();
    } else {
      setError(res.error || "Failed to submit booking request.");
    }
  };

  const handleDecision = async (bookingId: string, decision: "APPROVED" | "REJECTED") => {
    setError(null);
    setFeedback(null);
    const res = await decideResourceBookingAction({ bookingId, decision });
    if (res.success) {
      setFeedback(`Booking ${decision.toLowerCase()}.`);
      await loadData();
    } else {
      setError(res.error || "Failed to update booking.");
    }
  };

  const handleAddMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    const res = await createMaintenanceRecordAction({
      resourceId: maintResId,
      title: maintTitle,
      description: maintDesc,
    });
    if (res.success) {
      setMaintTitle("");
      setMaintDesc("");
      setShowMaintForm(false);
      setFeedback("Maintenance ticket logged.");
      await loadData();
    } else {
      setError(res.error || "Failed to log maintenance.");
    }
  };

  const handleMaintStatus = async (maintenanceId: string, status: "OPEN" | "IN_PROGRESS" | "RESOLVED") => {
    setError(null);
    setFeedback(null);
    const res = await updateMaintenanceStatusAction({ maintenanceId, status });
    if (res.success) {
      setFeedback(`Maintenance status updated to ${status}.`);
      await loadData();
    } else {
      setError(res.error || "Failed to update maintenance status.");
    }
  };

  const q = search.trim().toLowerCase();

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center space-x-2 text-xs text-slate-500">
        <Link href="/" className="hover:text-[#1657D9] flex items-center space-x-1 font-medium">
          <Icon name="arrow-left" className="h-3.5 w-3.5" />
          <span>Dashboard</span>
        </Link>
        <span>/</span>
        <span className="font-bold text-slate-900">Labs &amp; Facilities</span>
      </nav>

      {/* Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-2xl bg-[#0F2447] text-white shrink-0">
            <Icon name="building-storefront" className="h-7 w-7" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-extrabold text-slate-900 font-serif">
                Labs &amp; Facilities Management
              </h1>
              <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-800">
                Configurable Inventory
              </span>
            </div>
            <p className="text-sm text-slate-600 mt-1 max-w-2xl">
              Maintain configurable campus rooms, kitchens, and labs with conflict-checked booking approvals and maintenance tracking. No real campus capacities or schedules are assumed.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setTab("BOOKINGS");
              setShowBookForm(true);
            }}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            + Request Booking
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("RESOURCES");
              setShowResForm(true);
            }}
            className="rounded-xl bg-[#0F2447] px-4 py-2 text-xs font-semibold text-white hover:bg-[#163360] cursor-pointer"
          >
            + Add Resource
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          {error}
        </div>
      )}
      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          {feedback}
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Total Resources", value: data?.counts.resources ?? 0, sub: `${data?.counts.available ?? 0} available` },
          { label: "Pending Bookings", value: data?.counts.pendingBookings ?? 0, sub: "Awaiting approval" },
          { label: "Approved Bookings", value: data?.counts.approvedBookings ?? 0, sub: "Conflict-checked slots" },
          { label: "Open Maintenance", value: data?.counts.openMaintenance ?? 0, sub: "Unresolved records" },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{kpi.label}</div>
            <div className="mt-2 text-2xl font-extrabold text-[#0F172A]">{loading ? "—" : kpi.value}</div>
            <div className="mt-1 text-xs text-slate-500">{kpi.sub}</div>
          </div>
        ))}
      </div>

      {/* Main Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex flex-wrap gap-2">
            {(["RESOURCES", "BOOKINGS", "MAINTENANCE"] as TabKey[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                  tab === k ? "bg-[#0F2447] text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {k === "RESOURCES"
                  ? `Inventory (${data?.resources.length ?? 0})`
                  : k === "BOOKINGS"
                  ? `Bookings (${data?.bookings.length ?? 0})`
                  : `Maintenance (${data?.maintenances.length ?? 0})`}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            {tab === "MAINTENANCE" && (
              <button
                type="button"
                onClick={() => setShowMaintForm((v) => !v)}
                className="rounded-lg bg-[#D92534] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                + Log Issue
              </button>
            )}
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter records..."
              aria-label="Filter facilities"
              className="w-full sm:w-56 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs focus:border-[#0F2447] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* Forms */}
        {showResForm && tab === "RESOURCES" && (
          <form onSubmit={handleAddResource} className="rounded-xl border border-slate-200 bg-slate-50 p-4 grid grid-cols-1 sm:grid-cols-5 gap-3">
            <input required value={resCode} onChange={(e) => setResCode(e.target.value)} placeholder="Code (e.g. LAB-01) *" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" />
            <input required value={resName} onChange={(e) => setResName(e.target.value)} placeholder="Resource name *" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" />
            <select value={resCat} onChange={(e) => setResCat(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs">
              {["CLASSROOM", "KITCHEN_LAB", "TRAINING_RESTAURANT", "COMPUTER_LAB", "AUDITORIUM", "MEETING_ROOM", "OTHER"].map((c) => (
                <option key={c} value={c}>{c.replace(/_/g, " ")}</option>
              ))}
            </select>
            <input value={resLoc} onChange={(e) => setResLoc(e.target.value)} placeholder="Location / Floor" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" />
            <input type="number" min="0" value={resCap} onChange={(e) => setResCap(e.target.value)} placeholder="Capacity (opt.)" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" />
            <div className="sm:col-span-5 flex justify-end gap-2">
              <button type="button" onClick={() => setShowResForm(false)} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer">Cancel</button>
              <button type="submit" className="rounded-lg bg-[#0F2447] px-4 py-2 text-xs font-semibold text-white cursor-pointer">Save Resource</button>
            </div>
          </form>
        )}

        {showBookForm && tab === "BOOKINGS" && (
          <form onSubmit={handleAddBooking} className="rounded-xl border border-slate-200 bg-slate-50 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select required value={bookResId} onChange={(e) => setBookResId(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs">
              <option value="">Select Resource *</option>
              {data?.resources.map((r) => (
                <option key={r.id} value={r.id}>{r.code} — {r.name}</option>
              ))}
            </select>
            <input required value={bookPurpose} onChange={(e) => setBookPurpose(e.target.value)} placeholder="Booking purpose *" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" />
            <input required type="datetime-local" value={bookStart} onChange={(e) => setBookStart(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" />
            <input required type="datetime-local" value={bookEnd} onChange={(e) => setBookEnd(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" />
            <div className="sm:col-span-4 flex justify-end gap-2">
              <button type="button" onClick={() => setShowBookForm(false)} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer">Cancel</button>
              <button type="submit" className="rounded-lg bg-[#0F2447] px-4 py-2 text-xs font-semibold text-white cursor-pointer">Submit Request</button>
            </div>
          </form>
        )}

        {showMaintForm && tab === "MAINTENANCE" && (
          <form onSubmit={handleAddMaintenance} className="rounded-xl border border-slate-200 bg-slate-50 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select required value={maintResId} onChange={(e) => setMaintResId(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs">
              <option value="">Select Resource *</option>
              {data?.resources.map((r) => (
                <option key={r.id} value={r.id}>{r.code} — {r.name}</option>
              ))}
            </select>
            <input required value={maintTitle} onChange={(e) => setMaintTitle(e.target.value)} placeholder="Issue title *" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" />
            <input value={maintDesc} onChange={(e) => setMaintDesc(e.target.value)} placeholder="Description (optional)" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" />
            <div className="sm:col-span-3 flex justify-end gap-2">
              <button type="button" onClick={() => setShowMaintForm(false)} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer">Cancel</button>
              <button type="submit" className="rounded-lg bg-[#D92534] px-4 py-2 text-xs font-semibold text-white cursor-pointer">Log Maintenance</button>
            </div>
          </form>
        )}

        {loading ? (
          <div className="py-12 text-center text-xs text-slate-500">Loading facilities records...</div>
        ) : tab === "RESOURCES" ? (
          (data?.resources.filter((r) => !q || r.code.toLowerCase().includes(q) || r.name.toLowerCase().includes(q) || r.category.toLowerCase().includes(q)) ?? []).length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">No campus resources configured yet. Click &ldquo;+ Add Resource&rdquo; to begin.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 uppercase text-[11px] font-semibold border-y border-slate-200">
                    <th className="py-2.5 px-3">Code</th>
                    <th className="py-2.5 px-3">Resource Name</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3">Location / Capacity</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data?.resources
                    .filter((r) => !q || r.code.toLowerCase().includes(q) || r.name.toLowerCase().includes(q) || r.category.toLowerCase().includes(q))
                    .map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-3 font-mono font-bold text-[#0F2447]">{r.code}</td>
                        <td className="py-3 px-3 font-semibold text-slate-900">{r.name}</td>
                        <td className="py-3 px-3 text-slate-600">{r.category.replace(/_/g, " ")}</td>
                        <td className="py-3 px-3 text-slate-600">{r.location || "—"}{r.capacity !== null ? ` • Cap: ${r.capacity}` : ""}</td>
                        <td className="py-3 px-3">
                          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${BADGE[r.status] || BADGE.AVAILABLE}`}>
                            {r.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )
        ) : tab === "BOOKINGS" ? (
          (data?.bookings.filter((b) => !q || b.resourceName.toLowerCase().includes(q) || b.purpose.toLowerCase().includes(q)) ?? []).length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">No facility booking requests yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 uppercase text-[11px] font-semibold border-y border-slate-200">
                    <th className="py-2.5 px-3">Resource</th>
                    <th className="py-2.5 px-3">Purpose / Requester</th>
                    <th className="py-2.5 px-3">Window</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data?.bookings
                    .filter((b) => !q || b.resourceName.toLowerCase().includes(q) || b.purpose.toLowerCase().includes(q))
                    .map((b) => (
                      <tr key={b.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-3 font-semibold text-slate-900">{b.resourceCode} — {b.resourceName}</td>
                        <td className="py-3 px-3">
                          <div className="font-medium text-slate-800">{b.purpose}</div>
                          <div className="text-slate-500">{b.requestedByName}</div>
                        </td>
                        <td className="py-3 px-3 text-slate-600 whitespace-nowrap">
                          {new Date(b.startTime).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })} →{" "}
                          {new Date(b.endTime).toLocaleTimeString("en-IN", { timeStyle: "short" })}
                        </td>
                        <td className="py-3 px-3">
                          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${BADGE[b.status] || BADGE.PENDING}`}>
                            {b.status}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          {b.status === "PENDING" ? (
                            <div className="flex gap-1.5">
                              <button type="button" onClick={() => void handleDecision(b.id, "APPROVED")} className="rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer">Approve</button>
                              <button type="button" onClick={() => void handleDecision(b.id, "REJECTED")} className="rounded bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer">Reject</button>
                            </div>
                          ) : (
                            <span className="text-slate-400">{b.approvedByName ? `By ${b.approvedByName}` : "—"}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )
        ) : (data?.maintenances.filter((m) => !q || m.title.toLowerCase().includes(q) || m.resourceName.toLowerCase().includes(q)) ?? []).length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">No maintenance records logged yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-600 uppercase text-[11px] font-semibold border-y border-slate-200">
                  <th className="py-2.5 px-3">Resource</th>
                  <th className="py-2.5 px-3">Issue</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Update</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data?.maintenances
                  .filter((m) => !q || m.title.toLowerCase().includes(q) || m.resourceName.toLowerCase().includes(q))
                  .map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3 font-semibold text-slate-900">{m.resourceCode} — {m.resourceName}</td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-slate-800">{m.title}</div>
                        <div className="text-slate-500">{m.description || "Reported by " + m.reportedByName}</div>
                      </td>
                      <td className="py-3 px-3">
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${BADGE[m.status] || BADGE.OPEN}`}>
                          {m.status}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <select
                          value={m.status}
                          onChange={(e) => void handleMaintStatus(m.id, e.target.value as "OPEN" | "IN_PROGRESS" | "RESOLVED")}
                          className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                          aria-label={`Update maintenance status for ${m.title}`}
                        >
                          <option value="OPEN">OPEN</option>
                          <option value="IN_PROGRESS">IN PROGRESS</option>
                          <option value="RESOLVED">RESOLVED</option>
                        </select>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
