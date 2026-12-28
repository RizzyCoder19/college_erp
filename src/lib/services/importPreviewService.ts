import { createHash } from "node:crypto";
import prisma from "@/lib/db";
import { resolveImportAuthority, type ImportEntityType } from "@/lib/services/importAuthorizationService";
import { beginImportValidation, findImportJob, markImportUploadFailed, persistImportPreview, type ImportPreviewCounts, type ImportPreviewOutcomeInput } from "@/lib/services/importJobLifecycle";
import { importFileLimits, openAuthorizedStagedImportFile } from "@/lib/services/privateImportFileStaging";

const VALIDATOR_VERSION = "g19.5-preview-v1";
const SAMPLE_SIZE = 10;
const ERROR_PAGE_SIZE = 100;
type RawRecord = string[];
type PreviewIssue = { field: string; code: string; message: string };
type Candidate = { rowNumber: number; values: Record<string, string>; identity: string[]; issues: PreviewIssue[]; relationshipsValid: boolean };

export class ImportPreviewError extends Error {
  constructor(readonly code: "INVALID_MAPPING" | "FILE_INTEGRITY_FAILED" | "IMPORT_STATE_CONFLICT" | "IMPORT_NOT_FOUND", readonly details?: unknown) { super(code); this.name = "ImportPreviewError"; }
}

async function readCsv(stream: NodeJS.ReadableStream, maxRows: number, onRecord: (record: RawRecord, recordNumber: number) => void, onHeader: (headers: string[]) => void = () => {}) {
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const hash = createHash("sha256");
  let headers: string[] | null = null;
  let field = ""; let fields: string[] = []; let quoted = false; let afterQuote = false; let pendingCr = false;
  let recordNo = 0; let byteCount = 0; let firstText = true;
  const finishField = () => { fields.push(field); field = ""; if (fields.length > 256) throw new ImportPreviewError("FILE_INTEGRITY_FAILED"); };
  const finishRecord = () => {
    finishField();
    if (fields.length === 1 && fields[0] === "") { fields = []; return; }
    if (headers === null) {
      const normalized = fields.map((x) => x.trim().normalize("NFKC").toLocaleLowerCase("en-US"));
      if (normalized.some((x) => !x) || new Set(normalized).size !== normalized.length) throw new ImportPreviewError("FILE_INTEGRITY_FAILED");
      headers = fields.map((x) => x.trim());
      onHeader(headers);
    } else {
      recordNo++;
      if (recordNo > maxRows) throw new ImportPreviewError("FILE_INTEGRITY_FAILED");
      if (fields.length !== headers.length) throw new ImportPreviewError("FILE_INTEGRITY_FAILED");
      onRecord(fields, recordNo);
    }
    fields = [];
  };
  const feed = (text: string) => {
    if (firstText) { firstText = false; if (text.charCodeAt(0) === 0xfeff) text = text.slice(1); }
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (pendingCr) { pendingCr = false; if (ch === "\n") continue; }
      if (quoted) { if (ch === '"') { quoted = false; afterQuote = true; } else { field += ch; if (field.length > 65_536) throw new ImportPreviewError("FILE_INTEGRITY_FAILED"); } continue; }
      if (afterQuote) {
        if (ch === '"') { field += '"'; quoted = true; afterQuote = false; }
        else if (ch === ",") { finishField(); afterQuote = false; }
        else if (ch === "\n" || ch === "\r") { finishRecord(); afterQuote = false; if (ch === "\r") pendingCr = true; }
        else throw new ImportPreviewError("FILE_INTEGRITY_FAILED");
        continue;
      }
      if (ch === '"') { if (field) throw new ImportPreviewError("FILE_INTEGRITY_FAILED"); quoted = true; }
      else if (ch === ",") finishField();
      else if (ch === "\n" || ch === "\r") { finishRecord(); if (ch === "\r") pendingCr = true; }
      else { field += ch; if (field.length > 65_536) throw new ImportPreviewError("FILE_INTEGRITY_FAILED"); }
    }
  };
  try {
    for await (const value of stream as AsyncIterable<Buffer>) {
      const chunk = Buffer.isBuffer(value) ? value : Buffer.from(value as unknown as Uint8Array);
      byteCount += chunk.length; hash.update(chunk);
      feed(decoder.decode(chunk, { stream: true }));
    }
    feed(decoder.decode());
  } catch (error) {
    if (error instanceof ImportPreviewError) throw error;
    throw new ImportPreviewError("FILE_INTEGRITY_FAILED");
  }
  if (quoted) throw new ImportPreviewError("FILE_INTEGRITY_FAILED");
  if (field.length || fields.length || afterQuote) finishRecord();
  if (!headers || recordNo === 0) throw new ImportPreviewError("FILE_INTEGRITY_FAILED");
  return { headers, dataRows: recordNo, byteCount, sha256: hash.digest("hex") };
}

function normalizedHeader(value: string) { return value.trim().normalize("NFKC").toLocaleLowerCase("en-US").replace(/[^a-z0-9]/g, ""); }
const aliases: Record<ImportEntityType, Record<string, string[]>> = {
  STUDENT: {
    prn: ["prn", "permanentregistrationnumber", "registrationnumber"], rollNumber: ["rollnumber", "rollno", "roll"], fullName: ["fullname", "name", "studentname"], email: ["email", "emailaddress"], phone: ["phone", "mobile", "phonenumber"], dob: ["dob", "dateofbirth", "birthdate"], gender: ["gender", "sex"], programmeCode: ["programme", "program", "programmecode", "programcode"], academicYearCode: ["academicyear", "academicyearcode", "year"], semesterNumber: ["semester", "semesternumber", "sem"], divisionName: ["division", "divisionname", "class"],
  },
  FACULTY: {
    employeeId: ["employeeid", "employee number", "staffid", "staffcode"], fullName: ["fullname", "name", "facultyname", "staffname"], email: ["email", "emailaddress"], phone: ["phone", "mobile", "phonenumber"], departmentCode: ["department", "departmentcode", "dept"], designation: ["designation", "title", "position"], category: ["category", "staffcategory"],
  },
};
const required: Record<ImportEntityType, string[]> = {
  STUDENT: ["prn", "rollNumber", "fullName", "email", "phone", "programmeCode", "academicYearCode", "semesterNumber", "divisionName"],
  FACULTY: ["employeeId", "fullName", "email", "phone", "departmentCode", "designation"],
};
function autoMapping(entity: ImportEntityType, headers: string[]) {
  const mapping: Record<string, string> = {}; const ambiguous: string[] = [];
  for (const [field, options] of Object.entries(aliases[entity])) {
    const normalizedAliases = options.map(normalizedHeader);
    const matches = headers.filter((h) => normalizedAliases.includes(normalizedHeader(h)));
    if (matches.length === 1) mapping[field] = matches[0];
    else if (matches.length > 1) ambiguous.push(field);
  }
  return { mapping, ambiguous };
}
function validateMapping(entity: ImportEntityType, headers: string[], mapping: unknown) {
  if (!mapping || typeof mapping !== "object" || Array.isArray(mapping)) throw new ImportPreviewError("INVALID_MAPPING", [{ field: "mapping", message: "Choose a column mapping object." }]);
  const object = mapping as Record<string, unknown>;
  const supported = Object.keys(aliases[entity]);
  const issues: PreviewIssue[] = [];
  for (const key of Object.keys(object)) if (!supported.includes(key)) issues.push({ field: key, code: "UNKNOWN_FIELD", message: `Field '${key}' is not supported for ${entity.toLowerCase()} imports.` });
  const used = new Set<string>(); const clean: Record<string, string> = {};
  for (const [key, raw] of Object.entries(object)) {
    if (!supported.includes(key)) continue;
    if (typeof raw !== "string" || !headers.includes(raw)) { issues.push({ field: key, code: "UNKNOWN_COLUMN", message: `Select an existing CSV column for '${key}'.` }); continue; }
    if (used.has(raw)) issues.push({ field: key, code: "CONFLICTING_MAPPING", message: `CSV column '${raw}' is assigned to more than one field.` });
    else { used.add(raw); clean[key] = raw; }
  }
  for (const field of required[entity]) if (!clean[field]) issues.push({ field, code: "REQUIRED_MAPPING", message: `A CSV column must be mapped to '${field}'.` });
  if (issues.length) throw new ImportPreviewError("INVALID_MAPPING", issues);
  return clean;
}
function emailValid(value: string) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value); }
function phoneValid(value: string) { return /^\+?[0-9][0-9\s().-]{5,22}$/.test(value); }
function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
function readMapped(row: RawRecord, headers: string[], mapping: Record<string, string>, field: string) { const header = mapping[field]; return header ? (row[headers.indexOf(header)] ?? "").trim() : ""; }
function safeOutcome(rowNumber: number, issues: PreviewIssue[], status?: ImportPreviewOutcomeInput["status"]): ImportPreviewOutcomeInput {
  const chosen = issues.slice(0, 8);
  const finalStatus = status ?? (chosen.length ? "REJECTED" : "VALIDATED");
  return { rowNumber, status: finalStatus, errorCode: chosen[0]?.code ?? null, fieldPath: chosen[0]?.field ?? null, safeMessage: chosen.length ? JSON.stringify(chosen) : null };
}

async function loadParsed(actorId: string, jobId: string, collectAllRows = false) {
  const { job, stream } = await openAuthorizedStagedImportFile(actorId, jobId);
  const limits = importFileLimits();
  const data: RawRecord[] = []; let capturedHeaders: string[] = [];
  let parsed: Awaited<ReturnType<typeof readCsv>>;
  try {
    parsed = await readCsv(stream, limits.maxRows, (record) => { if (collectAllRows || data.length < SAMPLE_SIZE) data.push(record); }, (values) => { capturedHeaders = values; });
    if (parsed.byteCount !== job.fileByteLength || parsed.sha256 !== job.fileSha256) throw new ImportPreviewError("FILE_INTEGRITY_FAILED");
  } catch (error) {
    await markImportUploadFailed(actorId, job.id, "FILE_INTEGRITY_FAILED").catch(() => undefined);
    if (error instanceof ImportPreviewError) throw error;
    throw new ImportPreviewError("FILE_INTEGRITY_FAILED");
  }
  if (!capturedHeaders.length) throw new ImportPreviewError("FILE_INTEGRITY_FAILED");
  return { job, headers: capturedHeaders, dataRows: parsed.dataRows, rows: data };
}

export async function getImportPreview(actorId: string, jobId: string, errorOffset = 0) {
  if (!Number.isSafeInteger(errorOffset) || errorOffset < 0 || errorOffset > 1_000_000) throw new ImportPreviewError("INVALID_MAPPING");
  const { job, headers, rows } = await loadParsed(actorId, jobId);
  const automatic = autoMapping(job.entityType as ImportEntityType, headers);
  const reviewable = ["PREVIEW_READY", "AWAITING_APPROVAL", "APPROVED"].includes(job.status);
  const outcomes = reviewable ? await prisma.$queryRaw<Array<{ rowNumber: number; status: string; errorCode: string | null; fieldPath: string | null; safeMessage: string | null }>>`SELECT "rowNumber","status","errorCode","fieldPath","safeMessage" FROM "ImportRowOutcome" WHERE "jobId"=${job.id} AND "status" IN ('REJECTED','CONFLICT','DUPLICATE_SKIPPED') ORDER BY "rowNumber" LIMIT ${ERROR_PAGE_SIZE} OFFSET ${errorOffset}` : [];
  return { jobId: job.id, entityType: job.entityType, status: job.status, headers, sampleRows: rows.slice(0, SAMPLE_SIZE).map((cells) => Object.fromEntries(headers.map((h, i) => [h, cells[i] ?? ""]))), suggestedMapping: automatic.mapping, ambiguousSuggestedFields: automatic.ambiguous, mapping: job.mappingJson ? JSON.parse(job.mappingJson) : null, counts: reviewable ? { totalRows: job.totalRows, readyRows: job.readyRows, rejectedRows: job.validationRejectedRows, duplicateRows: job.validationDuplicateRows, conflictRows: job.validationConflictRows } : null, previewFingerprint: job.previewFingerprint, errorOffset, issues: outcomes.map((x) => ({ rowNumber: x.rowNumber, status: x.status, errors: x.safeMessage ? JSON.parse(x.safeMessage) : [] })) };
}

export async function validateImportMapping(actorId: string, jobId: string, suppliedMapping: unknown) {
  const loaded = await loadParsed(actorId, jobId, true);
  const entity = loaded.job.entityType as ImportEntityType;
  const mapping = validateMapping(entity, loaded.headers, suppliedMapping);
  const authority = await resolveImportAuthority(actorId, entity);
  const [programmes, years, semesters, divisions, departments] = await Promise.all([
    entity === "STUDENT" ? prisma.programme.findMany({ select: { id: true, code: true } }) : Promise.resolve([]),
    entity === "STUDENT" ? prisma.academicYear.findMany({ select: { id: true, code: true } }) : Promise.resolve([]),
    entity === "STUDENT" ? prisma.semester.findMany({ select: { id: true, programmeId: true, semesterNumber: true } }) : Promise.resolve([]),
    entity === "STUDENT" ? prisma.division.findMany({ select: { id: true, semesterId: true, name: true } }) : Promise.resolve([]),
    entity === "FACULTY" ? prisma.department.findMany({ select: { id: true, code: true } }) : Promise.resolve([]),
  ]);
  const programmeByCode = new Map(programmes.map((x) => [x.code.trim().toUpperCase(), x]));
  const yearByCode = new Map(years.map((x) => [x.code.trim().toUpperCase(), x]));
  const semByKey = new Map(semesters.map((x) => [`${x.programmeId}:${x.semesterNumber}`, x]));
  const divByKey = new Map(divisions.map((x) => [`${x.semesterId}:${x.name.trim().toLowerCase()}`, x]));
  const departmentByCode = new Map(departments.map((x) => [x.code.trim().toUpperCase(), x]));
  const seen = new Map<string, string>(); const candidates: Candidate[] = [];
  let recordNum = 0;
  for (const row of loaded.rows) {
    recordNum++;
    const values: Record<string, string> = {};
    for (const key of Object.keys(aliases[entity])) values[key] = readMapped(row, loaded.headers, mapping, key);
    if (values.email) values.email = values.email.toLowerCase();
    if (entity === "STUDENT") { values.programmeCode = values.programmeCode.toUpperCase(); values.gender = values.gender.toUpperCase(); }
    if (entity === "FACULTY") { values.departmentCode = values.departmentCode.toUpperCase(); values.category = values.category.toUpperCase(); }
    const issues: PreviewIssue[] = [];
    for (const key of required[entity]) if (!values[key]) issues.push({ field: key, code: "REQUIRED", message: `${key} is required.` });
    if (values.email && !emailValid(values.email)) issues.push({ field: "email", code: "INVALID_EMAIL", message: "Enter an email address in a valid format." });
    if (values.phone && !phoneValid(values.phone)) issues.push({ field: "phone", code: "INVALID_PHONE", message: "Enter a phone number using digits and common separators." });
    if (entity === "STUDENT") {
      if (values.dob && !validDate(values.dob)) issues.push({ field: "dob", code: "INVALID_DATE", message: "Enter date of birth as a valid YYYY-MM-DD date." });
      if (values.semesterNumber && (!/^\d+$/.test(values.semesterNumber) || Number(values.semesterNumber) < 1 || Number(values.semesterNumber) > 10)) issues.push({ field: "semesterNumber", code: "INVALID_SEMESTER", message: "Semester must be an integer from 1 to 10." });
      const p = programmeByCode.get(values.programmeCode); const y = yearByCode.get(values.academicYearCode.toUpperCase());
      const sem = p && semByKey.get(`${p.id}:${Number(values.semesterNumber)}`); const div = sem && divByKey.get(`${sem.id}:${values.divisionName.toLowerCase()}`);
      if (values.programmeCode && !p) issues.push({ field: "programmeCode", code: "UNKNOWN_PROGRAMME", message: "Programme code was not found." });
      else if (p && !authority.scope.unrestricted && !authority.scope.programmeIds.includes(p.id)) issues.push({ field: "programmeCode", code: "OUT_OF_SCOPE", message: "Programme is outside your current authorized import scope." });
      if (values.academicYearCode && !y) issues.push({ field: "academicYearCode", code: "UNKNOWN_ACADEMIC_YEAR", message: "Academic year code was not found." });
      if (values.semesterNumber && p && !sem) issues.push({ field: "semesterNumber", code: "UNKNOWN_SEMESTER", message: "Semester does not belong to the selected programme." });
      if (values.divisionName && sem && !div) issues.push({ field: "divisionName", code: "UNKNOWN_DIVISION", message: "Division does not belong to the selected programme and semester." });
    } else if (values.departmentCode && !departmentByCode.has(values.departmentCode)) issues.push({ field: "departmentCode", code: "UNKNOWN_DEPARTMENT", message: "Department code was not found." });
    const identity = entity === "STUDENT" ? [values.prn, values.rollNumber, values.email] : [values.employeeId, values.email];
    const identityKeys = entity === "STUDENT" ? ["prn", "rollNumber", "email"] : ["employeeId", "email"];
    for (let i = 0; i < identity.length; i++) if (identity[i]) {
      const prior = seen.get(`${identityKeys[i]}:${identity[i].toLowerCase()}`);
      if (prior) issues.push({ field: identityKeys[i], code: prior === JSON.stringify(values) ? "EXACT_DUPLICATE_IN_FILE" : "DUPLICATE_IDENTIFIER_IN_FILE", message: prior === JSON.stringify(values) ? "This row exactly duplicates an earlier row in the file." : "This identifier appears on another, non-identical row in the file." });
    }
    for (let i = 0; i < identity.length; i++) if (identity[i]) seen.set(`${identityKeys[i]}:${identity[i].toLowerCase()}`, JSON.stringify(values));
    candidates.push({ rowNumber: recordNum, values, identity, issues, relationshipsValid: !issues.some((x) => ["UNKNOWN_PROGRAMME", "UNKNOWN_ACADEMIC_YEAR", "UNKNOWN_SEMESTER", "UNKNOWN_DIVISION", "UNKNOWN_DEPARTMENT", "OUT_OF_SCOPE"].includes(x.code)) });
  }
  const validCandidates = candidates.filter((x) => !x.issues.length);
  const existingByKey = new Map<string, { id: string; identity: string[] }>();
  for (let offset = 0; offset < validCandidates.length; offset += 400) {
    const batch = validCandidates.slice(offset, offset + 400);
    const idValues = entity === "STUDENT" ? { prn: batch.map((x) => x.values.prn), roll: batch.map((x) => x.values.rollNumber), email: batch.map((x) => x.values.email) } : { employee: batch.map((x) => x.values.employeeId), email: batch.map((x) => x.values.email) };
    if (entity === "STUDENT") {
      const found = await prisma.student.findMany({ where: { OR: [{ prn: { in: idValues.prn } }, { rollNumber: { in: idValues.roll } }, { email: { in: idValues.email } }] }, select: { id: true, prn: true, rollNumber: true, email: true } });
      for (const row of found) {
        const foundRow = { id: row.id, identity: [row.prn.toLowerCase(), row.rollNumber.toLowerCase(), row.email.toLowerCase()] };
        existingByKey.set(`prn:${foundRow.identity[0]}`, foundRow); existingByKey.set(`rollNumber:${foundRow.identity[1]}`, foundRow); existingByKey.set(`email:${foundRow.identity[2]}`, foundRow);
      }
    } else {
      const found = await prisma.staff.findMany({ where: { OR: [{ employeeId: { in: idValues.employee } }, { email: { in: idValues.email } }] }, select: { id: true, employeeId: true, email: true } });
      for (const row of found) {
        const foundRow = { id: row.id, identity: [row.employeeId.toLowerCase(), row.email.toLowerCase()] };
        existingByKey.set(`employeeId:${foundRow.identity[0]}`, foundRow); existingByKey.set(`email:${foundRow.identity[1]}`, foundRow);
      }
    }
  }
  const outcomes: ImportPreviewOutcomeInput[] = [];
  for (const candidate of candidates) {
    const values = candidate.values;
    let conflict = false; let exact = false;
    if (!candidate.issues.length) {
      const ids = entity === "STUDENT" ? [values.prn.toLowerCase(), values.rollNumber.toLowerCase(), values.email.toLowerCase()] : [values.employeeId.toLowerCase(), values.email.toLowerCase()];
      const keys = entity === "STUDENT" ? [`prn:${ids[0]}`, `rollNumber:${ids[1]}`, `email:${ids[2]}`] : [`employeeId:${ids[0]}`, `email:${ids[1]}`];
      const matches = new Map<string, { id: string; identity: string[] }>();
      for (const key of keys) { const match = existingByKey.get(key); if (match) matches.set(match.id, match); }
      if (matches.size) {
        const one = matches.size === 1 ? [...matches.values()][0] : null;
        exact = Boolean(one && one.identity.length === ids.length && one.identity.every((v, i) => v === ids[i]));
        conflict = !exact;
      }
    }
    const fileExact = candidate.issues.length > 0 && candidate.issues.every((x) => x.code === "EXACT_DUPLICATE_IN_FILE");
    const fileConflict = candidate.issues.some((x) => x.code === "DUPLICATE_IDENTIFIER_IN_FILE");
    if (fileExact) outcomes.push(safeOutcome(candidate.rowNumber, [{ field: entity === "STUDENT" ? "prn" : "employeeId", code: "EXACT_DUPLICATE_IN_FILE", message: "This row exactly duplicates an earlier row in the file and will be skipped." }], "DUPLICATE_SKIPPED"));
    else if (fileConflict) outcomes.push(safeOutcome(candidate.rowNumber, candidate.issues, "CONFLICT"));
    else if (exact) outcomes.push(safeOutcome(candidate.rowNumber, [{ field: entity === "STUDENT" ? "prn" : "employeeId", code: "EXACT_EXISTING_DUPLICATE", message: "An identical record already exists; the row can be skipped safely." }], "DUPLICATE_SKIPPED"));
    else if (conflict) outcomes.push(safeOutcome(candidate.rowNumber, [{ field: entity === "STUDENT" ? "prn" : "employeeId", code: "EXISTING_RECORD_CONFLICT", message: "One or more identifiers match an existing record, but the full identity does not match." }], "CONFLICT"));
    else outcomes.push(safeOutcome(candidate.rowNumber, candidate.issues, candidate.issues.length ? "REJECTED" : "VALIDATED"));
  }
  const counts: ImportPreviewCounts = { totalRows: outcomes.length, readyRows: outcomes.filter((x) => x.status === "VALIDATED").length, rejectedRows: outcomes.filter((x) => x.status === "REJECTED").length, duplicateRows: outcomes.filter((x) => x.status === "DUPLICATE_SKIPPED").length, conflictRows: outcomes.filter((x) => x.status === "CONFLICT").length };
  const prior = await findImportJob(jobId);
  if (prior.status !== "UPLOADED" && prior.status !== "PREVIEW_READY") throw new ImportPreviewError("IMPORT_STATE_CONFLICT");
  await beginImportValidation(actorId, jobId);
  const saved = await persistImportPreview({ actorId, jobId, mappingJson: JSON.stringify(mapping), validatorVersion: VALIDATOR_VERSION, counts, outcomes });
  const issues = outcomes.filter((x) => x.status !== "VALIDATED").slice(0, ERROR_PAGE_SIZE).map((x) => ({ rowNumber: x.rowNumber, status: x.status, errors: x.safeMessage ? JSON.parse(x.safeMessage) : [] }));
  const automatic = autoMapping(entity, loaded.headers);
  return {
    jobId: saved.id,
    status: saved.status,
    entityType: entity,
    headers: loaded.headers,
    sampleRows: loaded.rows.slice(0, SAMPLE_SIZE).map((cells) => Object.fromEntries(loaded.headers.map((header, index) => [header, cells[index] ?? ""]))),
    suggestedMapping: automatic.mapping,
    ambiguousSuggestedFields: automatic.ambiguous,
    counts,
    previewFingerprint: saved.previewFingerprint,
    mapping,
    errorOffset: 0,
    issues,
    issuesReturned: issues.length,
    issuesTruncated: outcomes.filter((x) => x.status !== "VALIDATED").length > issues.length,
  };
}
