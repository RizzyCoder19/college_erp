"use client";

import React, { useState, useEffect, useTransition, useCallback } from "react";
import {
  getGovernanceWorkspaceAction,
  updateCouncilConfigAction,
  addCouncilMemberAction,
  scheduleGovernanceMeetingAction,
  addGovernanceAgendaItemAction,
  recordMeetingAttendanceAndMinutesAction,
  recordGovernanceDecisionAction,
  GovernanceCouncilDTO,
  GovernanceMeetingDTO,
  GovernanceDecisionDTO,
  GovernanceAuditLogDTO,
  CouncilRole,
  DecisionOutcome,
  VotingRule,
} from "@/lib/actions/governance";
import { listAcademicPoliciesAction, AcademicPolicyDTO } from "@/lib/actions/policies";

interface AcademicCouncilGovernancePanelProps {
  userRole: string;
}

type SubTab = "OVERVIEW" | "MEETINGS" | "RESOLUTIONS" | "CHARTER" | "AUDITS";

export function AcademicCouncilGovernancePanel({ userRole }: AcademicCouncilGovernancePanelProps) {
  const isPrincipal = userRole === "SYSTEM_ADMIN";
  const canConvene = userRole === "SYSTEM_ADMIN" || userRole === "ACADEMIC_ADMIN";

  const [subTab, setSubTab] = useState<SubTab>("OVERVIEW");
  const [councils, setCouncils] = useState<GovernanceCouncilDTO[]>([]);
  const [meetings, setMeetings] = useState<GovernanceMeetingDTO[]>([]);
  const [decisions, setDecisions] = useState<GovernanceDecisionDTO[]>([]);
  const [audits, setAudits] = useState<GovernanceAuditLogDTO[]>([]);
  const [policies, setPolicies] = useState<AcademicPolicyDTO[]>([]);

  const [selectedMeeting, setSelectedMeeting] = useState<GovernanceMeetingDTO | null>(null);
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Schedule meeting state
  const [mtgCode, setMtgCode] = useState("AC-MTG-2026-01");
  const [mtgTitle, setMtgTitle] = useState("");
  const [mtgDate, setMtgDate] = useState("");
  const [mtgLocation, setMtgLocation] = useState("Principal Boardroom");

  // Add agenda item state
  const [agendaTitle, setAgendaTitle] = useState("");
  const [agendaPaperRef, setAgendaPaperRef] = useState("");
  const [agendaPolicyId, setAgendaPolicyId] = useState("");

  // Minutes state
  const [minutesText, setMinutesText] = useState("");

  // Decision form state
  const [resNumber, setResNumber] = useState("AC-RES-2026-001");
  const [resTitle, setResTitle] = useState("");
  const [resSummary, setResSummary] = useState("");
  const [resOutcome, setResOutcome] = useState<DecisionOutcome>("APPROVED");
  const [resEffectiveDate, setResEffectiveDate] = useState("");
  const [resPolicyId, setResPolicyId] = useState("");
  const [resAgendaItemId, setResAgendaItemId] = useState("");

  // Member appointment state (Principal only)
  const [memName, setMemName] = useState("");
  const [memDesignation, setMemDesignation] = useState("");
  const [memRole, setMemRole] = useState<CouncilRole>("MEMBER");
  const [memCanVote, setMemCanVote] = useState(true);
  const [memNotes, setMemNotes] = useState("");

  // Charter config state (Principal only)
  const [charterQuorum, setCharterQuorum] = useState<string>("");
  const [charterVotingRule, setCharterVotingRule] = useState<VotingRule>("UNCONFIGURED");
  const [charterAllowPrincipal, setCharterAllowPrincipal] = useState(false);
  const [charterVerified, setCharterVerified] = useState(false);
  const [charterNotes, setCharterNotes] = useState("");

  const loadWorkspace = useCallback(() => {
    startTransition(async () => {
      const [govRes, polRes] = await Promise.all([
        getGovernanceWorkspaceAction(),
        listAcademicPoliciesAction(),
      ]);

      if (govRes.success && govRes.data) {
        setCouncils(govRes.data.councils);
        setMeetings(govRes.data.meetings);
        setDecisions(govRes.data.decisions);
        setAudits(govRes.data.audits);

        if (govRes.data.councils.length > 0) {
          const c = govRes.data.councils[0];
          setCharterQuorum(c.quorumRequired !== null ? String(c.quorumRequired) : "");
          setCharterVotingRule(c.votingRule);
          setCharterAllowPrincipal(c.allowPrincipalRatification);
          setCharterVerified(c.isVerifiedCharter);
        }
        if (selectedMeeting) {
          const refreshed = govRes.data.meetings.find((m) => m.id === selectedMeeting.id);
          if (refreshed) {
            setSelectedMeeting(refreshed);
            setMinutesText(refreshed.minutesSummary || "");
          }
        }
      } else {
        setFeedback({ type: "error", text: govRes.error || "Failed to load governance workspace." });
      }

      if (polRes.success && polRes.data) {
        setPolicies(polRes.data);
      }
    });
  }, [selectedMeeting]);

  useEffect(() => {
    loadWorkspace();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const primaryCouncil = councils[0] ?? null;
  const pendingApprovalPolicies = policies.filter(
    (p) => p.status === "SUBMITTED" || p.status === "UNDER_REVIEW" || p.status === "DECISION_RECORDED"
  );

  function handleScheduleMeeting(e: React.FormEvent) {
    e.preventDefault();
    if (!primaryCouncil) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await scheduleGovernanceMeetingAction({
        councilId: primaryCouncil.id,
        meetingCode: mtgCode,
        title: mtgTitle,
        scheduledAt: mtgDate || new Date().toISOString(),
        location: mtgLocation,
      });
      if (res.success) {
        setFeedback({ type: "success", text: `Scheduled meeting ${mtgCode}.` });
        setMtgTitle("");
        loadWorkspace();
      } else {
        setFeedback({ type: "error", text: res.error || "Failed to schedule meeting." });
      }
    });
  }

  function handleAddAgenda(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedMeeting) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await addGovernanceAgendaItemAction({
        meetingId: selectedMeeting.id,
        title: agendaTitle,
        paperReference: agendaPaperRef,
        policyId: agendaPolicyId || null,
      });
      if (res.success) {
        setFeedback({ type: "success", text: "Agenda item added and linked policy moved to UNDER_REVIEW." });
        setAgendaTitle("");
        setAgendaPaperRef("");
        setAgendaPolicyId("");
        loadWorkspace();
      } else {
        setFeedback({ type: "error", text: res.error || "Failed to add agenda item." });
      }
    });
  }

  function handleSaveMinutes() {
    if (!selectedMeeting) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await recordMeetingAttendanceAndMinutesAction({
        meetingId: selectedMeeting.id,
        attendances: (primaryCouncil?.members || []).map((m) => ({
          memberId: m.id,
          status: "PRESENT",
        })),
        minutesSummary: minutesText,
        status: "MINUTES_RECORDED",
      });
      if (res.success) {
        setFeedback({ type: "success", text: `Minutes and attendance recorded for ${selectedMeeting.meetingCode}.` });
        loadWorkspace();
      } else {
        setFeedback({ type: "error", text: res.error || "Failed to record minutes." });
      }
    });
  }

  function handleRecordDecision(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedMeeting) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await recordGovernanceDecisionAction({
        meetingId: selectedMeeting.id,
        agendaItemId: resAgendaItemId || null,
        policyId: resPolicyId || null,
        resolutionNumber: resNumber,
        title: resTitle,
        decisionSummary: resSummary,
        outcome: resOutcome,
        effectiveDate: resEffectiveDate || null,
      });
      if (res.success && res.data) {
        setFeedback({
          type: "success",
          text: `Recorded immutable Resolution ${res.data.resolutionNumber} (${res.data.outcome}).`,
        });
        setResTitle("");
        setResSummary("");
        loadWorkspace();
      } else {
        setFeedback({ type: "error", text: res.error || "Failed to record decision." });
      }
    });
  }

  function handleAppointMember(e: React.FormEvent) {
    e.preventDefault();
    if (!primaryCouncil) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await addCouncilMemberAction({
        councilId: primaryCouncil.id,
        memberName: memName,
        designation: memDesignation,
        councilRole: memRole,
        canVote: memCanVote,
        justification: memNotes,
      });
      if (res.success) {
        setFeedback({ type: "success", text: `Appointed ${memName} (${memRole}) to ${primaryCouncil.code}.` });
        setMemName("");
        setMemDesignation("");
        setMemNotes("");
        loadWorkspace();
      } else {
        setFeedback({ type: "error", text: res.error || "Failed to appoint member." });
      }
    });
  }

  function handleUpdateCharter(e: React.FormEvent) {
    e.preventDefault();
    if (!primaryCouncil) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await updateCouncilConfigAction(primaryCouncil.id, {
        quorumRequired: charterQuorum ? Number(charterQuorum) : null,
        votingRule: charterVotingRule,
        allowPrincipalRatification: charterAllowPrincipal,
        isVerifiedCharter: charterVerified,
        justification: charterNotes,
      });
      if (res.success) {
        setFeedback({ type: "success", text: "Updated council charter configuration." });
        setCharterNotes("");
        loadWorkspace();
      } else {
        setFeedback({ type: "error", text: res.error || "Failed to update council charter." });
      }
    });
  }

  return (
    <div className="space-y-6">
      {/* Charter Verification Notice */}
      <div
        className={`rounded-xl border p-4 text-xs flex flex-col md:flex-row md:items-center justify-between gap-3 ${
          primaryCouncil?.isVerifiedCharter
            ? "bg-emerald-50 border-emerald-200 text-emerald-900"
            : "bg-amber-50 border-amber-300 text-amber-950"
        }`}
      >
        <div className="space-y-1">
          <div className="font-bold uppercase tracking-wider flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                primaryCouncil?.isVerifiedCharter ? "bg-emerald-600" : "bg-[#D92534]"
              }`}
            />
            {primaryCouncil?.isVerifiedCharter
              ? `${primaryCouncil.name} — Verified Institutional Charter`
              : "ACADEMIC COUNCIL PROTOTYPE — AWAITING INSTITUTIONAL CHARTER VERIFICATION"}
          </div>
          <p className="text-slate-700 leading-relaxed">
            Council composition, quorum, voting rules, and statutory powers are configurable and explicitly marked as
            unverified until genuine RPIHM governing documents are supplied and ratified.
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-[#D92534]"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1.5 bg-white p-1.5 rounded-xl border border-slate-200 shadow-2xs">
        {(
          [
            ["OVERVIEW", isPrincipal ? "Principal Decision Queue" : "HOD Governance Overview"],
            ["MEETINGS", `Meetings & Agenda (${meetings.length})`],
            ["RESOLUTIONS", `Resolution Register (${decisions.length})`],
            ["CHARTER", "Council Charter & Members"],
            ["AUDITS", `Governance Audit Trail (${audits.length})`],
          ] as Array<[SubTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setSubTab(id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-all ${
              subTab === id
                ? "bg-[#071322] text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* 1. OVERVIEW */}
      {subTab === "OVERVIEW" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-[#0B192C]">
              {isPrincipal ? "Policy Approval & Review Queue" : "Submitted & Under-Review Proposals"}
            </h3>
            {pendingApprovalPolicies.length === 0 ? (
              <p className="text-xs text-slate-500">
                No policies are currently awaiting council review or decision.
              </p>
            ) : (
              <div className="space-y-2">
                {pendingApprovalPolicies.map((p) => (
                  <div key={p.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50 text-xs">
                    <div className="flex items-center justify-between font-semibold text-slate-900">
                      <span>
                        {p.code} v{p.version} — {p.title}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-blue-50 text-[#1657D9] text-[10px] font-bold">
                        {p.status}
                      </span>
                    </div>
                    {p.resolutionReference && (
                      <p className="text-emerald-700 mt-1 font-mono">
                        Linked Resolution: {p.resolutionReference}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-[#0B192C]">Recent Council Resolutions</h3>
            {decisions.length === 0 ? (
              <p className="text-xs text-slate-500">No formal resolutions have been recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {decisions.slice(0, 5).map((d) => (
                  <div key={d.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50 text-xs">
                    <div className="flex items-center justify-between font-semibold text-slate-900">
                      <span className="font-mono">{d.resolutionNumber}</span>
                      <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-800 text-[10px] font-bold">
                        {d.outcome}
                      </span>
                    </div>
                    <div className="text-slate-700 mt-1 font-medium">{d.title}</div>
                    <div className="text-slate-500 mt-0.5">
                      Meeting {d.meetingCode} • {new Date(d.decisionDate).toLocaleDateString("en-IN")}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. MEETINGS & AGENDA */}
      {subTab === "MEETINGS" && (
        <div className="space-y-6">
          {canConvene && (
            <form
              onSubmit={handleScheduleMeeting}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3 text-xs"
            >
              <h3 className="font-bold text-[#0B192C]">Schedule Academic Council Meeting</h3>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <input
                  required
                  value={mtgCode}
                  onChange={(e) => setMtgCode(e.target.value)}
                  placeholder="Meeting Code (e.g. AC-MTG-2026-01)"
                  className="px-3 py-2 rounded-lg border border-slate-200 font-mono"
                />
                <input
                  required
                  value={mtgTitle}
                  onChange={(e) => setMtgTitle(e.target.value)}
                  placeholder="Meeting Title"
                  className="px-3 py-2 rounded-lg border border-slate-200 sm:col-span-2"
                />
                <input
                  type="datetime-local"
                  value={mtgDate}
                  onChange={(e) => setMtgDate(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div className="flex items-center gap-3">
                <input
                  value={mtgLocation}
                  onChange={(e) => setMtgLocation(e.target.value)}
                  placeholder="Venue / Location"
                  className="px-3 py-2 rounded-lg border border-slate-200 flex-1"
                />
                <button
                  type="submit"
                  disabled={isPending}
                  className="px-4 py-2 rounded-lg bg-[#1657D9] text-white font-semibold hover:bg-[#1248B8]"
                >
                  Schedule Meeting
                </button>
              </div>
            </form>
          )}

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600 uppercase">
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Meeting Title &amp; Venue</th>
                  <th className="py-3 px-4">Scheduled</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {meetings.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      No council meetings scheduled yet.
                    </td>
                  </tr>
                ) : (
                  meetings.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono font-bold text-[#0B192C]">{m.meetingCode}</td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{m.title}</div>
                        <div className="text-slate-500">{m.location || "TBD"}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        {new Date(m.scheduledAt).toLocaleString("en-IN")}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 font-bold text-[11px]">
                          {m.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => {
                            setSelectedMeeting(m);
                            setMinutesText(m.minutesSummary || "");
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#071322] text-white font-semibold"
                        >
                          Open Dossier
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {selectedMeeting && (
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-6 text-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <span className="font-mono font-bold text-[#1657D9]">{selectedMeeting.meetingCode}</span>
                  <h4 className="text-base font-bold text-[#0B192C]">{selectedMeeting.title}</h4>
                </div>
                <button
                  onClick={() => setSelectedMeeting(null)}
                  className="text-slate-500 hover:text-slate-800 font-semibold"
                >
                  Close
                </button>
              </div>

              {/* Agenda Items */}
              <div className="space-y-3">
                <h5 className="font-bold uppercase tracking-wider text-slate-600">
                  Agenda Papers &amp; Policy Proposals ({selectedMeeting.agendaItems.length})
                </h5>
                {selectedMeeting.agendaItems.map((ag) => (
                  <div key={ag.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50 flex justify-between">
                    <div>
                      <div className="font-semibold text-slate-900">
                        #{ag.itemOrder}. {ag.title}
                      </div>
                      {ag.paperReference && (
                        <div className="text-slate-500">Paper Ref: {ag.paperReference}</div>
                      )}
                      {ag.policyCode && (
                        <div className="text-[#1657D9] font-mono mt-0.5">
                          Policy: {ag.policyCode} v{ag.policyVersion} ({ag.policyStatus})
                        </div>
                      )}
                    </div>
                    <span className="px-2 py-0.5 h-fit rounded bg-white border border-slate-200 font-bold">
                      {ag.status}
                    </span>
                  </div>
                ))}

                {canConvene && (
                  <form onSubmit={handleAddAgenda} className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2">
                    <input
                      required
                      value={agendaTitle}
                      onChange={(e) => setAgendaTitle(e.target.value)}
                      placeholder="New Agenda Item Title"
                      className="px-3 py-2 rounded-lg border border-slate-200"
                    />
                    <input
                      value={agendaPaperRef}
                      onChange={(e) => setAgendaPaperRef(e.target.value)}
                      placeholder="Agenda Paper Ref (optional)"
                      className="px-3 py-2 rounded-lg border border-slate-200"
                    />
                    <select
                      value={agendaPolicyId}
                      onChange={(e) => setAgendaPolicyId(e.target.value)}
                      className="px-3 py-2 rounded-lg border border-slate-200 bg-white"
                    >
                      <option value="">No Linked Policy</option>
                      {policies.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code} v{p.version} ({p.status})
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      disabled={isPending}
                      className="px-3 py-2 rounded-lg bg-[#071322] text-white font-semibold"
                    >
                      Add Agenda Item
                    </button>
                  </form>
                )}
              </div>

              {/* Minutes */}
              {canConvene && (
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <h5 className="font-bold uppercase tracking-wider text-slate-600">Minutes Summary</h5>
                  <textarea
                    rows={2}
                    value={minutesText}
                    onChange={(e) => setMinutesText(e.target.value)}
                    placeholder="Record meeting deliberations and attendance summary..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                  <button
                    onClick={handleSaveMinutes}
                    disabled={isPending}
                    className="px-4 py-2 rounded-lg bg-[#1657D9] text-white font-semibold"
                  >
                    Record Attendance &amp; Minutes
                  </button>
                </div>
              )}

              {/* Record Formal Decision */}
              {canConvene && (
                <form onSubmit={handleRecordDecision} className="space-y-3 pt-4 border-t border-slate-100">
                  <h5 className="font-bold uppercase tracking-wider text-slate-700">
                    Record Immutable Council Decision &amp; Resolution
                  </h5>
                  {!primaryCouncil?.isVerifiedCharter && (
                    <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                      <strong>Charter Unverified:</strong> Formal resolutions cannot be recorded while{" "}
                      <code>isVerifiedCharter = false</code>. Use{" "}
                      <strong>Provisional</strong> policy profiles for demo simulations until institutional charter
                      documents are verified.
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      required
                      value={resNumber}
                      onChange={(e) => setResNumber(e.target.value)}
                      placeholder="Resolution # (e.g. AC-RES-2026-001)"
                      className="px-3 py-2 rounded-lg border border-slate-200 font-mono"
                    />
                    <input
                      required
                      value={resTitle}
                      onChange={(e) => setResTitle(e.target.value)}
                      placeholder="Resolution Title"
                      className="px-3 py-2 rounded-lg border border-slate-200 sm:col-span-2"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <select
                      value={resOutcome}
                      onChange={(e) => setResOutcome(e.target.value as DecisionOutcome)}
                      className="px-3 py-2 rounded-lg border border-slate-200 bg-white"
                    >
                      <option value="APPROVED">APPROVED</option>
                      <option value="REJECTED">REJECTED</option>
                      <option value="DEFERRED">DEFERRED</option>
                      <option value="REVISED_AND_RESUBMIT">REVISED_AND_RESUBMIT</option>
                    </select>
                    <select
                      value={resPolicyId}
                      onChange={(e) => setResPolicyId(e.target.value)}
                      className="px-3 py-2 rounded-lg border border-slate-200 bg-white"
                    >
                      <option value="">Link Policy (optional)</option>
                      {policies.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code} v{p.version}
                        </option>
                      ))}
                    </select>
                    <select
                      value={resAgendaItemId}
                      onChange={(e) => setResAgendaItemId(e.target.value)}
                      className="px-3 py-2 rounded-lg border border-slate-200 bg-white"
                    >
                      <option value="">Link Agenda Item (optional)</option>
                      {selectedMeeting.agendaItems.map((ag) => (
                        <option key={ag.id} value={ag.id}>
                          #{ag.itemOrder} {ag.title}
                        </option>
                      ))}
                    </select>
                    <input
                      type="date"
                      value={resEffectiveDate}
                      onChange={(e) => setResEffectiveDate(e.target.value)}
                      className="px-3 py-2 rounded-lg border border-slate-200"
                    />
                  </div>
                  <textarea
                    required
                    rows={2}
                    value={resSummary}
                    onChange={(e) => setResSummary(e.target.value)}
                    placeholder="Formal decision text & rationale (min 5 characters)..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                  <button
                    type="submit"
                    disabled={isPending || !primaryCouncil?.isVerifiedCharter}
                    className="px-4 py-2 rounded-lg bg-emerald-700 text-white font-semibold hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Record Locked Resolution
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      )}

      {/* 3. RESOLUTION REGISTER */}
      {subTab === "RESOLUTIONS" && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600 uppercase">
                <th className="py-3 px-4">Resolution #</th>
                <th className="py-3 px-4">Title &amp; Summary</th>
                <th className="py-3 px-4">Linked Policy</th>
                <th className="py-3 px-4">Outcome</th>
                <th className="py-3 px-4">Integrity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {decisions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    No governance decisions recorded yet.
                  </td>
                </tr>
              ) : (
                decisions.map((d) => (
                  <tr key={d.id}>
                    <td className="py-3 px-4 font-mono font-bold text-[#0B192C]">
                      {d.resolutionNumber}
                      <div className="text-[10px] text-slate-500 font-normal">{d.meetingCode}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{d.title}</div>
                      <div className="text-slate-600">{d.decisionSummary}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700">
                      {d.policyCode ? `${d.policyCode} v${d.policyVersion}` : "—"}
                    </td>
                    <td className="py-3 px-4 font-bold">{d.outcome}</td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold text-[10px]">
                        {d.isLocked ? "DB-LOCKED" : "OPEN"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* 4. COUNCIL CHARTER & MEMBERS */}
      {subTab === "CHARTER" && primaryCouncil && (
        <div className="space-y-6 text-xs">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-[#0B192C]">
              {primaryCouncil.name} ({primaryCouncil.code})
            </h3>
            <p className="text-slate-600">{primaryCouncil.description}</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-slate-500">Quorum Requirement</div>
                <div className="font-bold text-slate-900 mt-0.5">
                  {primaryCouncil.quorumRequired ?? "Unconfigured (Awaiting Charter)"}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-slate-500">Voting Rule</div>
                <div className="font-bold text-slate-900 mt-0.5">{primaryCouncil.votingRule}</div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-slate-500">Charter Verification</div>
                <div className="font-bold text-slate-900 mt-0.5">
                  {primaryCouncil.isVerifiedCharter ? "Verified Institutional Charter" : "Awaiting Verification"}
                </div>
              </div>
            </div>

            {isPrincipal && (
              <form onSubmit={handleUpdateCharter} className="pt-3 border-t border-slate-100 space-y-3">
                <h4 className="font-bold text-slate-700 uppercase">Principal Charter Configuration</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="number"
                    min={1}
                    value={charterQuorum}
                    onChange={(e) => setCharterQuorum(e.target.value)}
                    placeholder="Quorum Count"
                    className="px-3 py-2 rounded-lg border border-slate-200"
                  />
                  <select
                    value={charterVotingRule}
                    onChange={(e) => setCharterVotingRule(e.target.value as VotingRule)}
                    className="px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="UNCONFIGURED">UNCONFIGURED</option>
                    <option value="MAJORITY">MAJORITY</option>
                    <option value="CONSENSUS">CONSENSUS</option>
                  </select>
                  <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200">
                    <input
                      type="checkbox"
                      checked={charterVerified}
                      onChange={(e) => setCharterVerified(e.target.checked)}
                    />
                    <span>Charter Verified by Governing Body</span>
                  </label>
                </div>
                <input
                  required
                  value={charterNotes}
                  onChange={(e) => setCharterNotes(e.target.value)}
                  placeholder="Justification / Governing Document Reference (min 5 chars)..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
                <button
                  type="submit"
                  disabled={isPending}
                  className="px-4 py-2 rounded-lg bg-[#071322] text-white font-semibold"
                >
                  Save Charter Settings
                </button>
              </form>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
            <h4 className="text-sm font-bold text-[#0B192C]">
              Configured Council Members ({primaryCouncil.members.length})
            </h4>
            {primaryCouncil.members.length === 0 ? (
              <p className="text-slate-500">No members appointed yet.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {primaryCouncil.members.map((m) => (
                  <div key={m.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="font-bold text-slate-900">{m.memberName}</div>
                    <div className="text-slate-600">
                      {m.designation} • <span className="font-semibold text-[#1657D9]">{m.councilRole}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {isPrincipal && (
              <form onSubmit={handleAppointMember} className="pt-3 border-t border-slate-100 space-y-2">
                <h5 className="font-bold text-slate-700 uppercase">Appoint Council Member</h5>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    required
                    value={memName}
                    onChange={(e) => setMemName(e.target.value)}
                    placeholder="Member Full Name"
                    className="px-3 py-2 rounded-lg border border-slate-200"
                  />
                  <input
                    required
                    value={memDesignation}
                    onChange={(e) => setMemDesignation(e.target.value)}
                    placeholder="Designation"
                    className="px-3 py-2 rounded-lg border border-slate-200"
                  />
                  <select
                    value={memRole}
                    onChange={(e) => setMemRole(e.target.value as CouncilRole)}
                    className="px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="CHAIRPERSON">CHAIRPERSON</option>
                    <option value="SECRETARY">SECRETARY</option>
                    <option value="MEMBER">MEMBER</option>
                    <option value="EX_OFFICIO">EX_OFFICIO</option>
                    <option value="INVITEE">INVITEE</option>
                  </select>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={memCanVote}
                      onChange={(e) => setMemCanVote(e.target.checked)}
                    />
                    <span>Voting Member</span>
                  </label>
                  <input
                    required
                    value={memNotes}
                    onChange={(e) => setMemNotes(e.target.value)}
                    placeholder="Appointment justification (min 5 chars)..."
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-200"
                  />
                  <button
                    type="submit"
                    disabled={isPending}
                    className="px-4 py-2 rounded-lg bg-[#1657D9] text-white font-semibold"
                  >
                    Appoint Member
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* 5. GOVERNANCE AUDIT TRAIL */}
      {subTab === "AUDITS" && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3 text-xs">
          <h3 className="text-sm font-bold text-[#0B192C]">
            Append-Only Governance Audit Trail (Database Trigger Protected)
          </h3>
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {audits.map((a) => (
              <div key={a.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                <div className="flex items-center justify-between font-semibold text-slate-900">
                  <span>
                    [{a.entityType}] {a.action}
                    {a.resolutionReference ? ` • ${a.resolutionReference}` : ""}
                  </span>
                  <span className="font-mono text-slate-500">
                    {new Date(a.createdAt).toLocaleString("en-IN")}
                  </span>
                </div>
                <p className="text-slate-600 mt-1">{a.justification}</p>
                <p className="text-slate-400 mt-0.5">
                  Actor: {a.actorName} ({a.actorRole})
                  {a.meetingCode ? ` • Meeting: ${a.meetingCode}` : ""}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
