"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/common/Icon";
import {
  convertAdmissionToStudentAction,
  getAdmissionsFormOptionsAction,
  listAdmissionsAction,
  registerAdmissionProspectAction,
  transitionAdmissionStageAction,
  updateAdmissionVerificationAction,
} from "@/lib/actions/admissions";
import type { AdmissionStage } from "@/lib/utils/admissionsFunnel";

interface AdmissionItem {
  id: string;
  applicationNumber: string;
  stage: string;
  programmeId: string;
  programmeCode: string;
  programmeName: string;
  academicYearId: string;
  academicYearName: string;
  documentsVerified: boolean;
  followUpAt: string | Date | null;
  decisionNotes: string | null;
  convertedEnrolmentId: string | null;
  applicant: {
    id: string;
    fullName: string;
    normalizedEmail: string | null;
    normalizedPhone: string | null;
    sourceChannel: string;
    convertedStudentId: string | null;
  };
}

interface ProgrammeOption {
  id: string;
  code: string;
  name: string;
  semesters: Array<{
    id: string;
    semesterNumber: number;
    divisions: Array<{ id: string; name: string }>;
  }>;
}

const NEXT_STAGE_MAP: Partial<Record<AdmissionStage, AdmissionStage[]>> = {
  ENQUIRY: ["CONTACTED", "APPLICATION_STARTED", "WITHDRAWN"],
  CONTACTED: ["APPLICATION_STARTED", "SUBMITTED", "WITHDRAWN"],
  APPLICATION_STARTED: ["SUBMITTED", "WITHDRAWN"],
  SUBMITTED: ["UNDER_REVIEW", "WITHDRAWN"],
  UNDER_REVIEW: ["DECISION_PENDING", "OFFERED", "REJECTED", "WITHDRAWN"],
  DECISION_PENDING: ["OFFERED", "REJECTED", "WITHDRAWN"],
  OFFERED: ["WITHDRAWN"],
};

export const AdmissionsFunnelPanel: React.FC = () => {
  const [applications, setApplications] = useState<AdmissionItem[]>([]);
  const [programmes, setProgrammes] = useState<ProgrammeOption[]>([]);
  const [academicYears, setAcademicYears] = useState<Array<{ id: string; name: string; isCurrent: boolean }>>([]);
  const [stageFilter, setStageFilter] = useState<string>("ALL");
  const [query, setQuery] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Register Prospect form
  const [showRegister, setShowRegister] = useState<boolean>(false);
  const [fullName, setFullName] = useState<string>("");
  const [email, setEmail] = useState<string>("");
  const [phone, setPhone] = useState<string>("");
  const [programmeId, setProgrammeId] = useState<string>("");
  const [academicYearId, setAcademicYearId] = useState<string>("");
  const [sourceChannel, setSourceChannel] = useState<string>("WALK_IN");
  const [notes, setNotes] = useState<string>("");

  // Conversion modal/inline panel
  const [convertTarget, setConvertTarget] = useState<AdmissionItem | null>(null);
  const [convertSemesterId, setConvertSemesterId] = useState<string>("");
  const [convertDivisionId, setConvertDivisionId] = useState<string>("");
  const [convertDob, setConvertDob] = useState<string>("2007-06-15");

  const loadData = useCallback(async () => {
    try {
      const [listRes, optRes] = await Promise.all([
        listAdmissionsAction({ stage: stageFilter, query }),
        getAdmissionsFormOptionsAction(),
      ]);
      if (!listRes.success) {
        setError(listRes.error);
        setApplications([]);
      } else {
        setError(null);
        setApplications(listRes.data);
      }
      if (optRes.success) {
        setProgrammes(optRes.data.programmes);
        setAcademicYears(optRes.data.academicYears);
        if (!programmeId && optRes.data.programmes[0]) {
          setProgrammeId(optRes.data.programmes[0].id);
        }
        if (!academicYearId) {
          const cur =
            optRes.data.academicYears.find((y) => y.isCurrent) ?? optRes.data.academicYears[0];
          if (cur) setAcademicYearId(cur.id);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [stageFilter, query, programmeId, academicYearId]);

  useEffect(() => {
    let active = true;
    Promise.all([
      listAdmissionsAction({ stage: stageFilter, query }),
      getAdmissionsFormOptionsAction(),
    ])
      .then(([listRes, optRes]) => {
        if (!active) return;
        if (!listRes.success) {
          setError(listRes.error);
          setApplications([]);
        } else {
          setError(null);
          setApplications(listRes.data);
        }
        if (optRes.success) {
          setProgrammes(optRes.data.programmes);
          setAcademicYears(optRes.data.academicYears);
          if (!programmeId && optRes.data.programmes[0]) {
            setProgrammeId(optRes.data.programmes[0].id);
          }
          if (!academicYearId) {
            const cur =
              optRes.data.academicYears.find((y) => y.isCurrent) ?? optRes.data.academicYears[0];
            if (cur) setAcademicYearId(cur.id);
          }
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [stageFilter, query, programmeId, academicYearId]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await registerAdmissionProspectAction({
        fullName,
        email,
        phone,
        sourceChannel,
        programmeId,
        academicYearId,
        notes,
      });
      if (!res.success) {
        setError(res.error);
        return;
      }
      setFullName("");
      setEmail("");
      setPhone("");
      setNotes("");
      setShowRegister(false);
      setNotice(`Registered prospect ${res.data.application.applicationNumber}.`);
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  const handleStage = async (applicationId: string, toStage: AdmissionStage) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await transitionAdmissionStageAction({ applicationId, toStage });
      if (!res.success) {
        setError(res.error);
        return;
      }
      setNotice(`Moved application to ${toStage}.`);
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  const handleToggleDocs = async (item: AdmissionItem) => {
    setBusy(true);
    setError(null);
    try {
      const res = await updateAdmissionVerificationAction({
        applicationId: item.id,
        documentsVerified: !item.documentsVerified,
      });
      if (!res.success) {
        setError(res.error);
        return;
      }
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  const openConvert = (item: AdmissionItem) => {
    setConvertTarget(item);
    const prog = programmes.find((p) => p.id === item.programmeId);
    const sem1 = prog?.semesters[0];
    setConvertSemesterId(sem1?.id ?? "");
    setConvertDivisionId(sem1?.divisions[0]?.id ?? "");
  };

  const handleConvert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!convertTarget) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await convertAdmissionToStudentAction({
        applicationId: convertTarget.id,
        semesterId: convertSemesterId,
        divisionId: convertDivisionId,
        dobIso: convertDob,
      });
      if (!res.success) {
        setError(res.error);
        return;
      }
      setNotice(`Converted to Student ${res.data.student.rollNumber} (Enrolment active; no auto-invoice created).`);
      setConvertTarget(null);
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  const convertProgramme = convertTarget
    ? programmes.find((p) => p.id === convertTarget.programmeId)
    : undefined;
  const convertSemesters = convertProgramme?.semesters ?? [];
  const convertDivisions =
    convertSemesters.find((s) => s.id === convertSemesterId)?.divisions ?? [];

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 font-serif">
              Admissions Funnel
            </h2>
            <p className="text-xs text-slate-600">
              Track enquiries, document verification, and controlled Student/Enrolment conversion without duplicate records or auto-invoicing.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, ADM#, email, phone..."
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
            <select
              aria-label="Filter stage"
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="ALL">All Stages</option>
              <option value="ENQUIRY">Enquiry</option>
              <option value="CONTACTED">Contacted</option>
              <option value="APPLICATION_STARTED">Application Started</option>
              <option value="SUBMITTED">Submitted</option>
              <option value="UNDER_REVIEW">Under Review</option>
              <option value="DECISION_PENDING">Decision Pending</option>
              <option value="OFFERED">Offered</option>
              <option value="REJECTED">Rejected</option>
              <option value="WITHDRAWN">Withdrawn</option>
            </select>
            <button
              type="button"
              onClick={() => setShowRegister((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2447] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#173566] cursor-pointer"
            >
              <Icon name="plus" className="h-3.5 w-3.5" />
              {showRegister ? "Close" : "New Prospect"}
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            {error}
          </div>
        )}
        {notice && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
            {notice}
          </div>
        )}

        {showRegister && (
          <form onSubmit={handleRegister} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Phone</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Programme (3 Active)</label>
                <select
                  required
                  value={programmeId}
                  onChange={(e) => setProgrammeId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  {programmes.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Academic Year</label>
                <select
                  required
                  value={academicYearId}
                  onChange={(e) => setAcademicYearId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  {academicYears.map((y) => (
                    <option key={y.id} value={y.id}>
                      {y.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Source Channel</label>
                <select
                  value={sourceChannel}
                  onChange={(e) => setSourceChannel(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="WALK_IN">Walk-In</option>
                  <option value="WEBSITE">Website</option>
                  <option value="REFERRAL">Referral</option>
                  <option value="EVENT">Campus Event</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Counsellor Notes</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-[#D92534] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#B81E2B] cursor-pointer"
              >
                {busy ? "Saving..." : "Register Prospect"}
              </button>
            </div>
          </form>
        )}

        {convertTarget && (
          <form onSubmit={handleConvert} className="rounded-xl border border-emerald-300 bg-emerald-50/70 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-emerald-950">
                Convert {convertTarget.applicant.fullName} ({convertTarget.applicationNumber}) to Student &amp; Enrolment
              </h3>
              <button
                type="button"
                onClick={() => setConvertTarget(null)}
                className="text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Semester</label>
                <select
                  required
                  value={convertSemesterId}
                  onChange={(e) => {
                    const semId = e.target.value;
                    setConvertSemesterId(semId);
                    const sem = convertSemesters.find((s) => s.id === semId);
                    setConvertDivisionId(sem?.divisions[0]?.id ?? "");
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  {convertSemesters.map((s) => (
                    <option key={s.id} value={s.id}>
                      Semester {s.semesterNumber}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Division</label>
                <select
                  required
                  value={convertDivisionId}
                  onChange={(e) => setConvertDivisionId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  {convertDivisions.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Date of Birth</label>
                <input
                  type="date"
                  required
                  value={convertDob}
                  onChange={(e) => setConvertDob(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-emerald-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
              >
                Confirm Student &amp; Enrolment Conversion
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <p className="text-xs text-slate-500 py-6 text-center">Loading admissions pipeline...</p>
        ) : applications.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
            No admissions applications recorded yet. Click &ldquo;New Prospect&rdquo; to register an enquiry.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-600 uppercase tracking-wider text-[11px] font-semibold border-y border-slate-200">
                  <th className="py-2.5 px-3">App #</th>
                  <th className="py-2.5 px-3">Applicant</th>
                  <th className="py-2.5 px-3">Programme</th>
                  <th className="py-2.5 px-3">Stage</th>
                  <th className="py-2.5 px-3">Documents</th>
                  <th className="py-2.5 px-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {applications.map((item) => {
                  const nextStages = NEXT_STAGE_MAP[item.stage as AdmissionStage] ?? [];
                  const isConverted = Boolean(item.convertedEnrolmentId);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3 font-mono font-semibold text-[#0F2447]">
                        {item.applicationNumber}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{item.applicant.fullName}</div>
                        <div className="text-[11px] text-slate-500">
                          {item.applicant.normalizedEmail || item.applicant.normalizedPhone || "No contact"}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-semibold text-slate-800">{item.programmeCode}</span>
                        <div className="text-[11px] text-slate-500">{item.academicYearName}</div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-800">
                          {item.stage.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <button
                          type="button"
                          disabled={busy || isConverted}
                          onClick={() => handleToggleDocs(item)}
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer ${
                            item.documentsVerified
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                              : "border-amber-200 bg-amber-50 text-amber-800"
                          }`}
                        >
                          {item.documentsVerified ? "Verified" : "Pending"}
                        </button>
                      </td>
                      <td className="py-3 px-3">
                        {isConverted ? (
                          <span className="text-[11px] font-semibold text-emerald-700">
                            Converted to Student
                          </span>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {nextStages.length > 0 && (
                              <select
                                aria-label={`Move stage for ${item.applicationNumber}`}
                                defaultValue=""
                                disabled={busy}
                                onChange={(e) => {
                                  if (e.target.value) {
                                    handleStage(item.id, e.target.value as AdmissionStage);
                                  }
                                }}
                                className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                              >
                                <option value="">Move Stage...</option>
                                {nextStages.map((s) => (
                                  <option key={s} value={s}>
                                    {s.replace(/_/g, " ")}
                                  </option>
                                ))}
                              </select>
                            )}
                            {item.stage === "OFFERED" && item.documentsVerified && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => openConvert(item)}
                                className="rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                              >
                                Convert
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
