"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type Entity = "STUDENT" | "FACULTY";
type Job = {
  id: string; entityType: Entity; status: string; sourceFileName: string; fileByteLength: number;
  totalRows: number; readyRows: number; rejectedRows: number; processedRows: number; insertedRows: number;
  duplicateRows: number; conflictRows: number; nextRowNumber: number; lastErrorCode: string | null;
  validationRejectedRows: number; validationDuplicateRows: number; validationConflictRows: number;
  skippedRows: number; pendingRows: number;
  createdAt: string; previewFingerprint: string | null; approvedFingerprint: string | null;
  isRequester: boolean;
};
type Issue = { rowNumber: number; status: string; errors: Array<{ field?: string; code?: string; message?: string }> };
type Preview = {
  jobId: string; entityType: Entity; status: string; headers: string[]; sampleRows: Record<string, string>[];
  suggestedMapping: Record<string, string>; ambiguousSuggestedFields: string[]; mapping: Record<string, string> | null;
  counts: { totalRows: number; readyRows: number; rejectedRows: number; duplicateRows: number; conflictRows: number } | null;
  previewFingerprint: string | null; errorOffset: number; issues: Issue[];
};

const FIELDS: Record<Entity, Array<{ key: string; label: string }>> = {
  STUDENT: [
    { key: "prn", label: "PRN" }, { key: "rollNumber", label: "Roll number" }, { key: "fullName", label: "Full name" },
    { key: "email", label: "Email" }, { key: "phone", label: "Phone" }, { key: "dob", label: "Date of birth" },
    { key: "gender", label: "Gender" }, { key: "programmeCode", label: "Programme code" }, { key: "academicYearCode", label: "Academic year code" },
    { key: "semesterNumber", label: "Semester number" }, { key: "divisionName", label: "Division" },
  ],
  FACULTY: [
    { key: "employeeId", label: "Employee ID" }, { key: "fullName", label: "Full name" }, { key: "email", label: "Email" },
    { key: "phone", label: "Phone" }, { key: "departmentCode", label: "Department code" },
    { key: "designation", label: "Designation" }, { key: "category", label: "Category (optional)" },
  ],
};
const REQUIRED: Record<Entity, string[]> = {
  STUDENT: ["prn", "rollNumber", "fullName", "email", "phone", "programmeCode", "academicYearCode", "semesterNumber", "divisionName"],
  FACULTY: ["employeeId", "fullName", "email", "phone", "departmentCode", "designation"],
};
const TEMPLATES: Record<Entity, string> = {
  STUDENT: "prn,rollNumber,fullName,email,phone,dob,gender,programmeCode,academicYearCode,semesterNumber,divisionName\n",
  FACULTY: "employeeId,fullName,email,phone,departmentCode,designation,category\n",
};

function messageFor(code: string) {
  const messages: Record<string, string> = {
    IMPORT_FORBIDDEN: "Your account is not authorized for this import operation.",
    IMPORT_SCOPE_CHANGED: "Your programme or department scope changed. Create a new job and preview.",
    IMPORT_PREVIEW_STALE: "The file or preview changed. Run validation again before approval.",
    IMPORT_NO_READY_ROWS: "No rows passed validation. Fix the CSV and validate a new job before approval.",
    IMPORT_STATE_CONFLICT: "This job changed while you were working. Refresh its status and try again.",
    INVALID_MAPPING: "Some fields are missing or mapped to unsupported CSV columns.",
    FILE_INTEGRITY_FAILED: "The CSV could not be validated. Check its encoding, header and row structure.",
    INDEPENDENT_APPROVAL_REQUIRED: "This job is waiting for approval by a different authorized account.",
  };
  return messages[code] ?? `The request could not be completed (${code}).`;
}

function statusLabel(status: string) {
  if (status === "QUEUED") return "Queued · waiting for worker";
  if (status === "RETRY_WAIT") return "Waiting to retry";
  return status.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function ImportWorkspace({ canStudentImport, canFacultyImport }: { canStudentImport: boolean; canFacultyImport: boolean }) {
  const initialEntity: Entity = canStudentImport ? "STUDENT" : "FACULTY";
  const [entity, setEntity] = useState<Entity>(initialEntity);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [job, setJob] = useState<Job | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [issueOffset, setIssueOffset] = useState(0);
  const [detailsOpen, setDetailsOpen] = useState(false);

  const refreshJobs = useCallback(async () => {
    const response = await fetch("/api/imports", { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "IMPORT_HISTORY_FAILED");
    setJobs(data.jobs as Job[]);
    return data.jobs as Job[];
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => refreshJobs()).catch((cause) => { if (active) setError(messageFor(cause.message)); });
    return () => { active = false; };
  }, [refreshJobs]);
  const selectedJobId = job?.id;
  const selectedJobStatus = job?.status;
  useEffect(() => {
    if (!selectedJobId || !selectedJobStatus || !["QUEUED", "PROCESSING", "RETRY_WAIT", "CANCEL_REQUESTED"].includes(selectedJobStatus)) return;
    const timer = window.setInterval(async () => {
      try {
        const response = await fetch(`/api/imports/${encodeURIComponent(selectedJobId)}`, { cache: "no-store" });
        const data = await response.json();
        if (response.ok) { setJob(data.job as Job); await refreshJobs(); }
      } catch { /* Keep the last persisted state visible; the next refresh can recover. */ }
    }, 5_000);
    return () => window.clearInterval(timer);
  }, [selectedJobId, selectedJobStatus, refreshJobs]);

  const currentFields = useMemo(() => FIELDS[entity], [entity]);
  const loadPreview = useCallback(async (jobId: string, offset = 0) => {
    const response = await fetch(`/api/imports/${encodeURIComponent(jobId)}/preview?offset=${offset}`, { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "PREVIEW_FAILED");
    setPreview(data as Preview);
    setIssueOffset(offset);
    if (offset === 0) setMapping((data.mapping as Record<string, string> | null) ?? data.suggestedMapping ?? {});
  }, []);

  async function selectJob(selected: Job) {
    setBusy(true); setError(""); setNotice(""); setJob(selected); setPreview(null);
    try {
      const response = await fetch(`/api/imports/${encodeURIComponent(selected.id)}`, { cache: "no-store" });
      const data = await response.json(); if (!response.ok) throw new Error(data.error ?? "IMPORT_NOT_FOUND");
      setJob(data.job as Job);
      if (["PREVIEW_READY", "AWAITING_APPROVAL", "APPROVED"].includes(data.job.status)) {
        await loadPreview(selected.id);
      }
    } catch (cause) { setError(messageFor(cause instanceof Error ? cause.message : "IMPORT_REQUEST_FAILED")); }
    finally { setBusy(false); }
  }

  function uploadFile() {
    if (!file) return;
    setBusy(true); setError(""); setNotice(""); setUploadPercent(0);
    const idempotencyKey = crypto.randomUUID();
    void (async () => {
      try {
        const createdResponse = await fetch("/api/imports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ entityType: entity, fileName: file.name, idempotencyKey }) });
        const created = await createdResponse.json();
        if (!createdResponse.ok) throw new Error(created.error ?? "IMPORT_REQUEST_FAILED");
        const createdJob = created.job as Job; setJob(createdJob); setJobs((current) => [createdJob, ...current.filter((item) => item.id !== createdJob.id)]);
        await new Promise<void>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open("POST", `/api/imports/${encodeURIComponent(createdJob.id)}/file`);
          xhr.setRequestHeader("Content-Type", file.type || "text/csv");
          xhr.setRequestHeader("x-import-filename", file.name);
          xhr.upload.onprogress = (event) => { if (event.lengthComputable) setUploadPercent(Math.round((event.loaded / event.total) * 100)); };
          xhr.onload = () => {
            let data: { error?: string } = {};
            try { data = JSON.parse(xhr.responseText) as { error?: string }; } catch { /* handled below */ }
            if (xhr.status >= 200 && xhr.status < 300) resolve(); else reject(new Error(data.error ?? "UPLOAD_FAILED"));
          };
          xhr.onerror = () => reject(new Error("UPLOAD_FAILED"));
          xhr.onabort = () => reject(new Error("UPLOAD_CANCELLED"));
          xhr.send(file);
        });
        const detailResponse = await fetch(`/api/imports/${encodeURIComponent(createdJob.id)}`, { cache: "no-store" });
        const detail = await detailResponse.json(); if (!detailResponse.ok) throw new Error(detail.error ?? "IMPORT_REQUEST_FAILED");
        setJob(detail.job as Job);
        await loadPreview(createdJob.id);
        setNotice("Upload staged and file checks passed. Review the mapping, then validate the complete CSV.");
        await refreshJobs();
      } catch (cause) { setError(messageFor(cause instanceof Error ? cause.message : "UPLOAD_FAILED")); await refreshJobs().catch(() => undefined); }
      finally { setBusy(false); }
    })();
  }

  async function runPreview() {
    if (!job) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/imports/${encodeURIComponent(job.id)}/preview`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mapping }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error ?? "PREVIEW_FAILED");
      setPreview(data as Preview); setIssueOffset(0);
      const statusResponse = await fetch(`/api/imports/${encodeURIComponent(job.id)}`, { cache: "no-store" });
      const statusData = await statusResponse.json(); if (statusResponse.ok) setJob(statusData.job as Job);
      await refreshJobs(); setNotice("Validation is saved to this job. Review row outcomes before requesting approval.");
    } catch (cause) { setError(messageFor(cause instanceof Error ? cause.message : "PREVIEW_FAILED")); }
    finally { setBusy(false); }
  }

  async function action(name: "approve" | "request-approval" | "queue" | "cancel") {
    if (!job) return;
    if (name === "approve" && !window.confirm("Approve this exact preview for import processing? The approval is tied to the current file and mapping.")) return;
    if (name === "queue" && !window.confirm("Queue this approved job? It will wait until a managed worker is available.")) return;
    if (name === "cancel" && !window.confirm("Cancel this import job? Already committed chunks cannot be undone.")) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/imports/${encodeURIComponent(job.id)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: name, ...(name === "approve" ? { previewFingerprint: job.previewFingerprint } : {}) }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error ?? "IMPORT_REQUEST_FAILED");
      setJob(data.job as Job); await refreshJobs();
      setNotice(name === "queue" ? "Job queued. It will remain waiting for a managed worker; this request does not start processing." : name === "request-approval" ? "Independent approval requested. An authorized approver can review this job from history." : "Job state updated from the server.");
    } catch (cause) { setError(messageFor(cause instanceof Error ? cause.message : "IMPORT_REQUEST_FAILED")); }
    finally { setBusy(false); }
  }

  function downloadTemplate() {
    const blob = new Blob([TEMPLATES[entity]], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob); const anchor = document.createElement("a");
    anchor.href = url; anchor.download = `${entity.toLowerCase()}-import-template.csv`; anchor.click(); URL.revokeObjectURL(url);
  }

  function downloadIssuePage() {
    if (!preview?.issues.length) return;
    const rows = [["rowNumber", "status", "field", "code", "message"], ...preview.issues.flatMap((issue) => issue.errors.length ? issue.errors.map((item) => [String(issue.rowNumber), issue.status, item.field ?? "", item.code ?? "", item.message ?? ""]) : [[String(issue.rowNumber), issue.status, "", "", ""]])];
    const csv = rows.map((row) => row.map((value) => `"${value.replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); const anchor = document.createElement("a");
    anchor.href = url; anchor.download = `${entity.toLowerCase()}-import-issues-page-${Math.floor(issueOffset / 100) + 1}.csv`; anchor.click(); URL.revokeObjectURL(url);
  }

  const statusActive = !!job && ["QUEUED", "PROCESSING", "RETRY_WAIT", "CANCEL_REQUESTED"].includes(job.status);
  const processedPercent = job?.totalRows ? Math.min(100, Math.round((job.processedRows / job.totalRows) * 100)) : 0;
  const visibleCounts = preview?.counts ?? (job && job.totalRows > 0 ? { totalRows: job.totalRows, readyRows: job.readyRows, rejectedRows: job.validationRejectedRows, duplicateRows: job.validationDuplicateRows, conflictRows: job.validationConflictRows } : null);

  return (
    <main className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      <header className="mb-7 border-b border-slate-200 pb-6">
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-[#B51F2B]">Institutional data operations</p>
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div><h1 className="text-2xl font-semibold tracking-tight text-[#101D35] sm:text-3xl">Bulk import workspace</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Stage, validate and approve structured records with a reviewable row-level outcome before any destination records are processed.</p></div>
          <a href="#import-history" className="text-sm font-semibold text-[#173A68] underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#B51F2B]">View job history</a>
        </div>
      </header>

      {(error || notice) && <div role={error ? "alert" : "status"} className={`mb-5 rounded-xl border px-4 py-3 text-sm ${error ? "border-rose-200 bg-rose-50 text-rose-900" : "border-emerald-200 bg-emerald-50 text-emerald-900"}`}>{error || notice}</div>}

      <section aria-labelledby="start-import-heading" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3"><div><h2 id="start-import-heading" className="text-lg font-semibold text-[#14223B]">Start an import</h2><p className="mt-1 text-sm text-slate-500">Choose a category, prepare its CSV and stage the file privately.</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">CSV only</span></div>
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(280px,0.72fr)]">
          <div className="space-y-4">
            <fieldset><legend className="mb-2 text-sm font-semibold text-slate-800">Import category</legend><div className="flex flex-wrap gap-2">
              {canStudentImport && <button type="button" onClick={() => { setEntity("STUDENT"); setFile(null); }} aria-pressed={entity === "STUDENT"} className={`rounded-lg border px-4 py-2.5 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B51F2B] ${entity === "STUDENT" ? "border-[#173A68] bg-[#173A68] text-white" : "border-slate-300 bg-white text-slate-700 hover:border-slate-500"}`}>Students</button>}
              {canFacultyImport && <button type="button" onClick={() => { setEntity("FACULTY"); setFile(null); }} aria-pressed={entity === "FACULTY"} className={`rounded-lg border px-4 py-2.5 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B51F2B] ${entity === "FACULTY" ? "border-[#173A68] bg-[#173A68] text-white" : "border-slate-300 bg-white text-slate-700 hover:border-slate-500"}`}>Faculty &amp; staff</button>}
            </div><p className="mt-2 text-xs text-slate-500">Faculty &amp; staff import is restricted to SYSTEM_ADMIN. Student imports use the server’s current academic and programme scope checks.</p></fieldset>
            <div className="flex flex-wrap items-center gap-3"><label htmlFor="csv-file" className="block text-sm font-semibold text-slate-800">CSV file</label><button type="button" onClick={downloadTemplate} className="text-sm font-semibold text-[#173A68] underline underline-offset-4">Download {entity.toLowerCase()} template</button></div>
            <input id="csv-file" type="file" accept=".csv,text/csv" disabled={busy} onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="block w-full rounded-lg border border-slate-300 bg-slate-50 text-sm text-slate-700 file:mr-4 file:border-0 file:bg-[#E9EEF6] file:px-4 file:py-3 file:font-semibold file:text-[#173A68] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#B51F2B]" />
            {file && <p className="text-sm text-slate-600">Selected <strong>{file.name}</strong> · {(file.size / 1024).toFixed(1)} KiB</p>}
            <button type="button" disabled={!file || busy} onClick={uploadFile} className="rounded-lg bg-[#B51F2B] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#991B26] disabled:cursor-not-allowed disabled:opacity-50">{busy && uploadPercent > 0 && uploadPercent < 100 ? `Uploading ${uploadPercent}%` : "Upload and inspect"}</button>
            {busy && uploadPercent > 0 && <div className="h-2 w-full max-w-lg overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-label="CSV upload progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={uploadPercent}><div className="h-full bg-[#B51F2B] transition-[width]" style={{ width: `${uploadPercent}%` }} /></div>}
          </div>
          <aside className="rounded-xl border border-[#DCE4F0] bg-[#F6F8FB] p-4"><h3 className="text-sm font-semibold text-[#14223B]">Required fields</h3><p className="mt-1 text-xs leading-5 text-slate-500">Map every required field before validating. The server resolves relationships and reports conflicts against current records.</p><ul className="mt-3 grid grid-cols-1 gap-2 text-xs text-slate-700 sm:grid-cols-2 lg:grid-cols-1">{currentFields.map((field) => <li key={field.key} className="flex justify-between gap-3 border-b border-slate-200/80 pb-1.5"><span>{field.label}</span><span className={REQUIRED[entity].includes(field.key) ? "font-semibold text-[#9F1C27]" : "text-slate-400"}>{REQUIRED[entity].includes(field.key) ? "Required" : "Optional"}</span></li>)}</ul></aside>
        </div>
      </section>

      {job && <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6" aria-labelledby="job-heading">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-start"><div><p className="text-xs font-bold uppercase tracking-wider text-slate-500">{job.entityType === "STUDENT" ? "Student import" : "Faculty & staff import"}</p><h2 id="job-heading" className="mt-1 break-all text-lg font-semibold text-[#14223B]">{job.sourceFileName}</h2><p className="mt-1 text-xs text-slate-500">Job {job.id} · created {new Date(job.createdAt).toLocaleString()}</p></div><span className="w-fit rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">{statusLabel(job.status)}</span></div>
        {preview?.headers?.length ? <>
          <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(300px,0.85fr)]">
            <div><h3 className="text-sm font-semibold text-slate-900">Column mapping</h3><p className="mt-1 text-xs text-slate-500">Suggestions are not accepted until you run validation. Changing a mapping creates a new fingerprint and clears earlier approval.</p><div className="mt-3 grid gap-3 sm:grid-cols-2">
              {FIELDS[job.entityType].map((field) => <label key={field.key} className="text-xs font-semibold text-slate-700">{field.label}{REQUIRED[job.entityType].includes(field.key) && <span className="ml-1 text-[#B51F2B]">*</span>}<select value={mapping[field.key] ?? ""} onChange={(event) => setMapping((current) => ({ ...current, [field.key]: event.target.value }))} disabled={busy || ["AWAITING_APPROVAL", "APPROVED", "QUEUED", "PROCESSING", "COMPLETED", "COMPLETED_WITH_ERRORS"].includes(job.status)} className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-800 focus:border-[#173A68] focus:outline-none focus:ring-2 focus:ring-[#173A68]/20"><option value="">Select CSV column</option>{preview.headers.map((header) => <option key={header} value={header}>{header}</option>)}</select></label>)}
            </div><button type="button" disabled={busy || ["AWAITING_APPROVAL", "APPROVED", "QUEUED", "PROCESSING", "COMPLETED", "COMPLETED_WITH_ERRORS"].includes(job.status)} onClick={runPreview} className="mt-4 rounded-lg border border-[#173A68] px-4 py-2.5 text-sm font-semibold text-[#173A68] hover:bg-[#F0F4FA] disabled:opacity-50">Validate mapping and all rows</button></div>
            <div><h3 className="text-sm font-semibold text-slate-900">Sample rows</h3><div className="mt-2 max-h-72 overflow-auto rounded-lg border border-slate-200"><table className="min-w-full divide-y divide-slate-200 text-left text-xs"><thead className="sticky top-0 bg-slate-50"><tr>{preview.headers.map((header) => <th scope="col" key={header} className="whitespace-nowrap px-3 py-2 font-semibold text-slate-600">{header}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{preview.sampleRows.map((row, index) => <tr key={index}>{preview.headers.map((header) => <td key={header} className="max-w-56 truncate px-3 py-2 text-slate-700" title={row[header]}>{row[header]}</td>)}</tr>)}</tbody></table></div></div>
          </div>
          {visibleCounts && <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-5">{[["Rows", visibleCounts.totalRows], ["Ready", visibleCounts.readyRows], ["Exact duplicates", visibleCounts.duplicateRows], ["Conflicts", visibleCounts.conflictRows], ["Rejected", visibleCounts.rejectedRows]].map(([label, count]) => <div key={String(label)} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-3"><div className="text-xs text-slate-500">{label}</div><div className="mt-1 text-xl font-semibold text-[#14223B]">{count}</div></div>)}</div>}
          {visibleCounts && visibleCounts.readyRows === 0 && <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">No rows are ready to import. Correct the source CSV and validate it again before approval.</p>}
          {!!preview.issues.length && <div className="mt-5"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold text-slate-900">Validation issues · rows {issueOffset + 1}–{issueOffset + preview.issues.length}</h3><div className="flex gap-3"><button type="button" onClick={downloadIssuePage} className="text-xs font-semibold text-[#173A68] underline">Download this issue page</button><a href={`/api/imports/${encodeURIComponent(job.id)}/errors`} download className="text-xs font-semibold text-[#B51F2B] underline">Download all errors</a></div></div><div className="mt-2 overflow-x-auto rounded-lg border border-slate-200"><table className="min-w-full text-left text-xs"><thead className="bg-slate-50"><tr><th scope="col" className="px-3 py-2">Row</th><th scope="col" className="px-3 py-2">Outcome</th><th scope="col" className="px-3 py-2">Details</th></tr></thead><tbody className="divide-y divide-slate-100">{preview.issues.map((issue) => <tr key={issue.rowNumber}><td className="whitespace-nowrap px-3 py-2">{issue.rowNumber}</td><td className="whitespace-nowrap px-3 py-2">{issue.status.replaceAll("_", " ")}</td><td className="px-3 py-2">{issue.errors.map((item, index) => <p key={`${issue.rowNumber}-${index}`}>{item.field ? `${item.field}: ` : ""}{item.message ?? item.code}</p>)}</td></tr>)}</tbody></table></div><div className="mt-2 flex gap-2"><button type="button" disabled={busy || issueOffset === 0} onClick={() => loadPreview(job.id, Math.max(0, issueOffset - 100)).catch((cause) => setError(messageFor(cause.message)))} className="rounded border border-slate-300 px-3 py-1.5 text-xs disabled:opacity-40">Previous issues</button><button type="button" disabled={busy || preview.issues.length < 100} onClick={() => loadPreview(job.id, issueOffset + 100).catch((cause) => setError(messageFor(cause.message)))} className="rounded border border-slate-300 px-3 py-1.5 text-xs disabled:opacity-40">Next issues</button></div></div>}
          {!preview.counts && <p className="mt-3 text-xs text-slate-500">Run validation to save row outcomes and counts for this job.</p>}
        </> : <p className="mt-5 text-sm text-slate-600">{job.status === "UPLOADING" ? "The upload has not completed." : job.status === "UPLOAD_FAILED" ? `Upload failed: ${job.lastErrorCode ?? "see file validation"}.` : "This job has no available preview."}</p>}

        {preview?.headers?.length && <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          {job.status === "PREVIEW_READY" && job.previewFingerprint && <button type="button" disabled={busy || job.readyRows < 1} onClick={() => action("approve")} className="rounded-lg bg-[#B51F2B] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Approve this preview</button>}
          {job.status === "PREVIEW_READY" && <button type="button" disabled={busy || job.readyRows < 1} onClick={() => action("request-approval")} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 disabled:opacity-50">Request independent approval</button>}
          {job.status === "AWAITING_APPROVAL" && canStudentImport && !job.isRequester && <button type="button" disabled={busy || !job.previewFingerprint || job.readyRows < 1} onClick={() => action("approve")} className="rounded-lg bg-[#B51F2B] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Approve current preview</button>}
          {job.status === "APPROVED" && <button type="button" disabled={busy} onClick={() => action("queue")} className="rounded-lg bg-[#173A68] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Queue approved job</button>}
          {["UPLOADING", "UPLOADED", "UPLOAD_FAILED", "VALIDATING", "PREVIEW_READY", "AWAITING_APPROVAL", "APPROVED", "QUEUED", "PROCESSING", "RETRY_WAIT"].includes(job.status) && <button type="button" disabled={busy} onClick={() => action("cancel")} className="rounded-lg border border-rose-200 px-4 py-2.5 text-sm font-semibold text-rose-800 hover:bg-rose-50 disabled:opacity-50">Cancel job</button>}
        </div>}
        {job.totalRows > 0 && <div className="mt-4" aria-live="polite"><div className="flex justify-between text-xs text-slate-600"><span>Execution progress</span><span>{job.processedRows} processed · {job.pendingRows} pending of {job.totalRows} rows</span></div><div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full bg-[#173A68]" style={{ width: `${processedPercent}%` }} /></div><p className="mt-2 text-xs text-slate-600">Validated ready {job.readyRows} · validation rejected {job.validationRejectedRows} · inserted {job.insertedRows} · skipped duplicates {job.skippedRows} · execution rejected {job.rejectedRows} · conflicts {job.conflictRows}</p></div>}
        {statusActive && <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900" role="status">{job.status === "QUEUED" ? "Queued and waiting for a managed worker. No processing starts from this page." : job.status === "PROCESSING" ? "A worker has reported PROCESSING. Counts refresh from persisted job state." : `Persisted state: ${statusLabel(job.status)}.`}</p>}
        {job.lastErrorCode && <p className="mt-3 text-sm text-rose-800">Last safe error code: <code>{job.lastErrorCode}</code></p>}
        <button type="button" aria-expanded={detailsOpen} onClick={() => setDetailsOpen(!detailsOpen)} className="mt-3 text-xs font-semibold text-slate-600 underline">{detailsOpen ? "Hide" : "Show"} job details</button>
        {detailsOpen && <dl className="mt-2 grid gap-2 rounded-lg bg-slate-50 p-3 text-xs sm:grid-cols-2"><div><dt className="text-slate-500">Status</dt><dd>{statusLabel(job.status)}</dd></div><div><dt className="text-slate-500">File size</dt><dd>{job.fileByteLength.toLocaleString()} bytes</dd></div><div><dt className="text-slate-500">Validated rows</dt><dd>{job.readyRows.toLocaleString()}</dd></div><div><dt className="text-slate-500">Next source row</dt><dd>{job.nextRowNumber.toLocaleString()}</dd></div></dl>}
      </section>}

      <section id="import-history" className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6" aria-labelledby="history-heading"><div className="flex items-center justify-between gap-3"><div><h2 id="history-heading" className="text-lg font-semibold text-[#14223B]">Import job history</h2><p className="mt-1 text-sm text-slate-500">Only jobs returned by server-side authorization appear here.</p></div><button type="button" disabled={busy} onClick={() => refreshJobs().catch((cause) => setError(messageFor(cause.message)))} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700">Refresh</button></div>
        {jobs.length ? <div className="mt-4 overflow-x-auto"><table className="min-w-full text-left text-sm"><thead className="border-y border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th scope="col" className="px-3 py-3">File / category</th><th scope="col" className="px-3 py-3">Status</th><th scope="col" className="px-3 py-3">Rows</th><th scope="col" className="px-3 py-3">Updated</th><th scope="col" className="px-3 py-3"><span className="sr-only">Action</span></th></tr></thead><tbody className="divide-y divide-slate-100">{jobs.map((item) => <tr key={item.id} className={job?.id === item.id ? "bg-blue-50/50" : ""}><td className="px-3 py-3"><div className="font-medium text-slate-900">{item.sourceFileName}</div><div className="mt-1 text-xs text-slate-500">{item.entityType === "STUDENT" ? "Student" : "Faculty & staff"}</div></td><td className="whitespace-nowrap px-3 py-3 text-xs font-medium">{statusLabel(item.status)}</td><td className="whitespace-nowrap px-3 py-3 text-xs text-slate-600">{item.processedRows}/{item.totalRows}</td><td className="whitespace-nowrap px-3 py-3 text-xs text-slate-500">{new Date(item.createdAt).toLocaleString()}</td><td className="px-3 py-3 text-right"><button type="button" disabled={busy} onClick={() => selectJob(item)} className="font-semibold text-[#173A68] underline underline-offset-4">Open</button></td></tr>)}</tbody></table></div> : <div className="mt-4 rounded-lg border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500">No authorized import jobs yet. Uploading a CSV will create the first job.</div>}
      </section>
    </main>
  );
}
