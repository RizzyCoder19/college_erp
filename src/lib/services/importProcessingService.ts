import { createHash, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/db";
import { resolveImportAuthority, type ImportEntityType } from "@/lib/services/importAuthorizationService";
import { calculateImportPreviewFingerprint, findImportJob, finishImportCancellation, type ImportJobRecord } from "@/lib/services/importJobLifecycle";
import { ImportWorkerOwnership, ImportWorkerOwnershipError, type ImportChunkRowOutcome, type ImportWorkerLease } from "@/lib/services/importWorkerOwnership";
import { importFileLimits, openStagedImportFileForWorker } from "@/lib/services/privateImportFileStaging";

type CsvRecord = string[];
type MappedRow = { rowNumber: number; values: Record<string, string> };
type Candidate = MappedRow & { outcome: ImportChunkRowOutcome; id?: string; relationship?: { academicYearId: string; programmeId: string; semesterId: string; divisionId: string; departmentId: string; divisionName?: string; academicYearCode?: string }; dob?: Date };

export class ImportProcessingError extends Error {
  constructor(readonly code: "IMPORT_NOT_READY" | "FILE_INTEGRITY_FAILED" | "PREVIEW_INVALID" | "CANCELLED", detail: string = code) { super(detail); this.name = "ImportProcessingError"; }
}

const STUDENT_FIELDS = ["prn", "rollNumber", "fullName", "email", "phone", "dob", "gender", "programmeCode", "academicYearCode", "semesterNumber", "divisionName"];
const STUDENT_REQUIRED = ["prn", "rollNumber", "fullName", "email", "phone", "programmeCode", "academicYearCode", "semesterNumber", "divisionName"];
const FACULTY_FIELDS = ["employeeId", "fullName", "email", "phone", "departmentCode", "designation", "category"];
const FACULTY_REQUIRED = ["employeeId", "fullName", "email", "phone", "departmentCode", "designation"];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[0-9][0-9\s().-]{5,22}$/;

function safeMessage(field: string, code: string, message: string): ImportChunkRowOutcome {
  return { rowNumber: 0, status: "REJECTED", errorCode: code, fieldPath: field, safeMessage: message };
}

/** Streaming CSV record reader with field/column/row bounds matching the staging contract. */
async function* csvRecords(stream: NodeJS.ReadableStream, maxRows: number): AsyncGenerator<CsvRecord> {
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let field = ""; let fields: string[] = []; let quoted = false; let afterQuote = false; let pendingCr = false; let firstText = true; let rowCount = 0; let headerSeen = false;
  const ready: CsvRecord[] = [];
  const finishField = () => { fields.push(field); field = ""; if (fields.length > 256) throw new ImportProcessingError("FILE_INTEGRITY_FAILED"); };
  const finishRecord = () => {
    finishField();
    if (fields.length === 1 && fields[0] === "") { fields = []; return; }
    if (!headerSeen) { headerSeen = true; ready.push(fields); fields = []; return; }
    rowCount++;
    if (rowCount > maxRows) throw new ImportProcessingError("FILE_INTEGRITY_FAILED");
    ready.push(fields); fields = [];
  };
  const feed = (text: string) => {
    if (firstText) { firstText = false; if (text.charCodeAt(0) === 0xfeff) text = text.slice(1); }
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (pendingCr) { pendingCr = false; if (ch === "\n") continue; }
      if (quoted) { if (ch === '"') { quoted = false; afterQuote = true; } else { field += ch; if (field.length > 65_536) throw new ImportProcessingError("FILE_INTEGRITY_FAILED"); } continue; }
      if (afterQuote) {
        if (ch === '"') { field += '"'; quoted = true; afterQuote = false; }
        else if (ch === ",") { finishField(); afterQuote = false; }
        else if (ch === "\n" || ch === "\r") { finishRecord(); afterQuote = false; if (ch === "\r") pendingCr = true; }
        else throw new ImportProcessingError("FILE_INTEGRITY_FAILED");
        continue;
      }
      if (ch === '"') { if (field) throw new ImportProcessingError("FILE_INTEGRITY_FAILED"); quoted = true; }
      else if (ch === ",") finishField();
      else if (ch === "\n" || ch === "\r") { finishRecord(); if (ch === "\r") pendingCr = true; }
      else { field += ch; if (field.length > 65_536) throw new ImportProcessingError("FILE_INTEGRITY_FAILED"); }
    }
  };
  try {
    for await (const chunk of stream as AsyncIterable<Buffer>) {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as unknown as Uint8Array);
      feed(decoder.decode(bytes, { stream: true }));
      while (ready.length) yield ready.shift()!;
    }
    feed(decoder.decode());
    if (quoted) throw new ImportProcessingError("FILE_INTEGRITY_FAILED");
    if (field.length || fields.length || afterQuote) finishRecord();
    while (ready.length) yield ready.shift()!;
  } catch (error) {
    if (error instanceof ImportProcessingError) throw error;
    throw new ImportProcessingError("FILE_INTEGRITY_FAILED");
  }
}

function cleanMapping(job: ImportJobRecord, headers?: string[]): { mapping: Record<string, string>; entity: ImportEntityType } {
  if (!job.mappingJson || (job.entityType !== "STUDENT" && job.entityType !== "FACULTY")) throw new ImportProcessingError("PREVIEW_INVALID");
  let parsed: unknown;
  try { parsed = JSON.parse(job.mappingJson); } catch { throw new ImportProcessingError("PREVIEW_INVALID"); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new ImportProcessingError("PREVIEW_INVALID");
  const mapping = parsed as Record<string, unknown>;
  const entity = job.entityType as ImportEntityType;
  const allowed = entity === "STUDENT" ? STUDENT_FIELDS : FACULTY_FIELDS;
  const required = entity === "STUDENT" ? STUDENT_REQUIRED : FACULTY_REQUIRED;
  const selected = new Set<string>();
  for (const [field, header] of Object.entries(mapping)) {
    if (!allowed.includes(field) || typeof header !== "string" || (headers && !headers.includes(header)) || selected.has(header)) throw new ImportProcessingError("PREVIEW_INVALID");
    selected.add(header);
  }
  for (const field of required) if (typeof mapping[field] !== "string") throw new ImportProcessingError("PREVIEW_INVALID");
  return { mapping: mapping as Record<string, string>, entity };
}

async function verifyFile(jobId: string) {
  const { job, stream } = await openStagedImportFileForWorker(jobId);
  const hash = createHash("sha256"); let bytes = 0;
  try { for await (const chunk of stream) { const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array); bytes += buffer.length; hash.update(buffer); } }
  catch { throw new ImportProcessingError("FILE_INTEGRITY_FAILED"); }
  if (bytes !== job.fileByteLength || hash.digest("hex") !== job.fileSha256) throw new ImportProcessingError("FILE_INTEGRITY_FAILED", `initial file hash/length mismatch (${bytes}/${job.fileByteLength})`);
  return job;
}

async function resolveRows(entity: ImportEntityType, rows: Candidate[], job: ImportJobRecord): Promise<Candidate[]> {
  const candidates = rows.filter((row) => row.outcome.status === "VALIDATED");
  if (!candidates.length) return rows;
  if (entity === "STUDENT") {
    const codes = (field: string) => [...new Set(candidates.map((row) => row.values[field]?.trim().toUpperCase()).filter(Boolean))];
    const programmeCodes = codes("programmeCode"); const yearCodes = codes("academicYearCode");
    const [programmes, years] = await Promise.all([
      prisma.programme.findMany({ where: { code: { in: programmeCodes } }, select: { id: true, code: true } }),
      prisma.academicYear.findMany({ where: { code: { in: yearCodes } }, select: { id: true, code: true } }),
    ]);
    const programmeByCode = new Map(programmes.map((row) => [row.code.toUpperCase(), row]));
    const yearByCode = new Map(years.map((row) => [row.code.toUpperCase(), row]));
    const authority = await resolveImportAuthority(job.requestedByUserId, "STUDENT");
    const semesterNumbers = [...new Set(candidates.map((row) => Number(row.values.semesterNumber)))].filter(Number.isSafeInteger);
    const semesters = programmes.length ? await prisma.semester.findMany({ where: { programmeId: { in: programmes.map((row) => row.id) }, semesterNumber: { in: semesterNumbers } }, select: { id: true, programmeId: true, semesterNumber: true } }) : [];
    const semesterByKey = new Map(semesters.map((row) => [`${row.programmeId}:${row.semesterNumber}`, row]));
    const divisions = semesters.length ? await prisma.division.findMany({ where: { semesterId: { in: semesters.map((row) => row.id) } }, select: { id: true, semesterId: true, name: true } }) : [];
    const divisionByKey = new Map(divisions.map((row) => [`${row.semesterId}:${row.name.trim().toLowerCase()}`, row]));
    for (const row of candidates) {
      const v = row.values; const p = programmeByCode.get((v.programmeCode ?? "").toUpperCase()); const y = yearByCode.get((v.academicYearCode ?? "").toUpperCase());
      const semNumber = Number(v.semesterNumber); const sem = p ? semesterByKey.get(`${p.id}:${semNumber}`) : undefined; const div = sem ? divisionByKey.get(`${sem.id}:${(v.divisionName ?? "").trim().toLowerCase()}`) : undefined;
      const email = v.email ?? ""; const phone = v.phone ?? ""; const dobText = v.dob || "2005-01-01";
      const date = new Date(`${dobText}T00:00:00.000Z`);
      let error: ImportChunkRowOutcome | undefined;
      for (const field of STUDENT_REQUIRED) if (!v[field]?.trim()) { error = safeMessage(field, "REQUIRED", `Required field '${field}' is missing.`); break; }
      if (!error && !EMAIL.test(email)) error = safeMessage("email", "INVALID_EMAIL", "Email address is invalid.");
      if (!error && !PHONE.test(phone)) error = safeMessage("phone", "INVALID_PHONE", "Phone number is invalid.");
      if (!error && (v.dob && (!/^\d{4}-\d{2}-\d{2}$/.test(dobText) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== dobText))) error = safeMessage("dob", "INVALID_DATE", "Date of birth is invalid.");
      if (!error && (!Number.isInteger(semNumber) || semNumber < 1 || semNumber > 10)) error = safeMessage("semesterNumber", "INVALID_SEMESTER", "Semester number is invalid.");
      if (!error && !p) error = safeMessage("programmeCode", "UNKNOWN_PROGRAMME", "Programme could not be resolved.");
      if (!error && p && !authority.scope.unrestricted && !authority.scope.programmeIds.includes(p.id)) error = safeMessage("programmeCode", "OUT_OF_SCOPE", "Programme is outside the current authorized scope.");
      if (!error && !y) error = safeMessage("academicYearCode", "UNKNOWN_ACADEMIC_YEAR", "Academic year could not be resolved.");
      if (!error && p && !sem) error = safeMessage("semesterNumber", "UNKNOWN_SEMESTER", "Semester does not belong to the selected programme.");
      if (!error && sem && !div) error = safeMessage("divisionName", "UNKNOWN_DIVISION", "Division does not belong to the selected semester.");
      if (error) row.outcome = { ...error, rowNumber: row.rowNumber };
      else { row.dob = date; row.relationship = { academicYearId: y!.id, programmeId: p!.id, semesterId: sem!.id, divisionId: div!.id, departmentId: "", divisionName: div!.name, academicYearCode: y!.code }; }
    }
    const insertable = candidates.filter((row) => row.outcome.status === "VALIDATED" && row.relationship);
    if (insertable.length) {
      const prns = [...new Set(insertable.map((row) => row.values.prn.toLowerCase()))]; const rolls = [...new Set(insertable.map((row) => row.values.rollNumber.toLowerCase()))]; const emails = [...new Set(insertable.map((row) => row.values.email.toLowerCase()))];
      const existing = await prisma.$queryRaw<Array<{ id: string; prn: string; rollNumber: string; email: string }>>`SELECT "id","prn","rollNumber","email" FROM "Student" WHERE lower("prn") IN (${Prisma.join(prns)}) OR lower("rollNumber") IN (${Prisma.join(rolls)}) OR lower("email") IN (${Prisma.join(emails)})`;
      applyIdentityResults(insertable, existing.map((row) => ({ id: row.id, fields: [row.prn, row.rollNumber, row.email] })), ["prn", "rollNumber", "email"], "STUDENT");
    }
  } else {
    const departmentCodes = [...new Set(candidates.map((row) => row.values.departmentCode?.trim().toUpperCase()).filter(Boolean))];
    const departments = await prisma.department.findMany({ where: { code: { in: departmentCodes } }, select: { id: true, code: true } });
    const departmentByCode = new Map(departments.map((row) => [row.code.toUpperCase(), row.id]));
    for (const row of candidates) {
      const v = row.values;
      let error: ImportChunkRowOutcome | undefined;
      for (const field of FACULTY_REQUIRED) if (!v[field]?.trim()) { error = safeMessage(field, "REQUIRED", `Required field '${field}' is missing.`); break; }
      if (!error && !EMAIL.test(v.email ?? "")) error = safeMessage("email", "INVALID_EMAIL", "Email address is invalid.");
      if (!error && !PHONE.test(v.phone ?? "")) error = safeMessage("phone", "INVALID_PHONE", "Phone number is invalid.");
      const departmentId = departmentByCode.get((v.departmentCode ?? "").toUpperCase());
      if (!error && !departmentId) error = safeMessage("departmentCode", "UNKNOWN_DEPARTMENT", "Department could not be resolved.");
      if (error) row.outcome = { ...error, rowNumber: row.rowNumber };
      else row.relationship = { academicYearId: "", programmeId: "", semesterId: "", divisionId: "", departmentId: departmentId! };
    }
    const insertable = candidates.filter((row) => row.outcome.status === "VALIDATED" && row.relationship);
    if (insertable.length) {
      const employees = [...new Set(insertable.map((row) => row.values.employeeId.toLowerCase()))]; const emails = [...new Set(insertable.map((row) => row.values.email.toLowerCase()))];
      const existing = await prisma.$queryRaw<Array<{ id: string; employeeId: string; email: string }>>`SELECT "id","employeeId","email" FROM "Staff" WHERE lower("employeeId") IN (${Prisma.join(employees)}) OR lower("email") IN (${Prisma.join(emails)})`;
      applyIdentityResults(insertable, existing.map((row) => ({ id: row.id, fields: [row.employeeId, row.email] })), ["employeeId", "email"], "FACULTY");
    }
  }
  return rows;
}

function applyIdentityResults(rows: Candidate[], existing: Array<{ id: string; fields: string[] }>, keys: string[], entity: ImportEntityType) {
  const byKey = new Map<string, { id: string; fields: string[] }>();
  existing.forEach((record) => record.fields.forEach((value, index) => byKey.set(`${keys[index]}:${value.toLowerCase()}`, record)));
  for (const row of rows) {
    if (row.outcome.status !== "VALIDATED") continue;
    const identity = keys.map((key) => (row.values[key] ?? "").toLowerCase());
    const matches = new Map<string, { id: string; fields: string[] }>();
    keys.forEach((key, index) => { const match = byKey.get(`${key}:${identity[index]}`); if (match) matches.set(match.id, match); });
    if (!matches.size) { row.id = randomUUID(); continue; }
    const match = matches.size === 1 ? [...matches.values()][0] : null;
    if (match && match.fields.length === identity.length && match.fields.every((value, index) => value.toLowerCase() === identity[index])) {
      row.outcome = { rowNumber: row.rowNumber, status: "DUPLICATE_SKIPPED", errorCode: "EXACT_EXISTING_DUPLICATE", fieldPath: keys[0], safeMessage: "An identical record already exists; the row was skipped.", targetEntityType: entity, targetEntityId: match.id };
    } else {
      row.outcome = { rowNumber: row.rowNumber, status: "CONFLICT", errorCode: "EXISTING_RECORD_CONFLICT", fieldPath: keys[0], safeMessage: "One or more identifiers match a different existing record; no record was changed.", targetEntityType: entity, targetEntityId: match?.id ?? null };
    }
  }
}

async function outcomeByRow(jobId: string, first: number, last: number) {
  const values = await prisma.$queryRaw<Array<{ rowNumber: number; status: string; errorCode: string | null; fieldPath: string | null; safeMessage: string | null; targetEntityType: string | null; targetEntityId: string | null }>>`SELECT "rowNumber","status","errorCode","fieldPath","safeMessage","targetEntityType","targetEntityId" FROM "ImportRowOutcome" WHERE "jobId"=${jobId} AND "rowNumber">=${first} AND "rowNumber"<=${last} ORDER BY "rowNumber"`;
  return new Map(values.map((row) => [row.rowNumber, row]));
}

async function processChunk(worker: ImportWorkerOwnership, lease: ImportWorkerLease, entity: ImportEntityType, jobId: string, rows: MappedRow[]) {
  const prior = await outcomeByRow(jobId, rows[0].rowNumber, rows[rows.length - 1].rowNumber);
  if (prior.size !== rows.length) throw new ImportProcessingError("PREVIEW_INVALID");
  const candidates: Candidate[] = rows.map((row) => {
    const stored = prior.get(row.rowNumber)!;
    return { ...row, outcome: { rowNumber: row.rowNumber, status: stored.status as ImportChunkRowOutcome["status"], errorCode: stored.errorCode, fieldPath: stored.fieldPath, safeMessage: stored.safeMessage, targetEntityType: stored.targetEntityType, targetEntityId: stored.targetEntityId } };
  });
  await resolveRows(entity, candidates, await findImportJob(jobId));
  for (const row of candidates) if (row.outcome.status === "VALIDATED") row.outcome = { rowNumber: row.rowNumber, status: "COMMITTED", targetEntityType: entity, targetEntityId: row.id! };
  const outcomes = candidates.map((row) => row.outcome);
  const writes = candidates.filter((row) => row.outcome.status === "COMMITTED");
  const last = rows[rows.length - 1].rowNumber;
  await worker.commitChunk({
    lease, chunkNumber: Math.floor((rows[0].rowNumber - 1) / (await findImportJob(jobId)).chunkSize) + 1,
    firstRowNumber: rows[0].rowNumber, lastRowNumber: last, outcomes,
    applyDestinationWrites: async (tx) => {
      const outcomeIndexByRow = new Map(outcomes.map((o, idx) => [o.rowNumber, idx]));
      let acceptedWrites = writes;
      if (entity === "STUDENT" && writes.length > 0) {
        const divIds = [...new Set(writes.map((w) => w.relationship!.divisionId))];
        const yearIds = [...new Set(writes.map((w) => w.relationship!.academicYearId))];
        const [divisionRows, enrolledRows] = await Promise.all([
          tx.division.findMany({ where: { id: { in: divIds } }, select: { id: true, maxCapacity: true } }),
          tx.$queryRaw<Array<{ divisionId: string; academicYearId: string; cnt: number | bigint }>>`
            SELECT "divisionId","academicYearId",COUNT(*) AS "cnt"
            FROM "Enrolment"
            WHERE "status"='ENROLLED'
              AND "divisionId" IN (${Prisma.join(divIds)})
              AND "academicYearId" IN (${Prisma.join(yearIds)})
            GROUP BY "divisionId","academicYearId"
          `,
        ]);
        const maxCapByDiv = new Map(divisionRows.map((d) => [d.id, d.maxCapacity]));
        const countByPair = new Map(
          enrolledRows.map((r) => [`${r.divisionId}:${r.academicYearId}`, Number(r.cnt)])
        );
        acceptedWrites = [];
        for (const row of writes) {
          const rel = row.relationship!;
          const pairKey = `${rel.divisionId}:${rel.academicYearId}`;
          const maxCap = maxCapByDiv.get(rel.divisionId) ?? 0;
          const current = countByPair.get(pairKey) ?? 0;
          if (current < maxCap) {
            countByPair.set(pairKey, current + 1);
            acceptedWrites.push(row);
          } else {
            const idx = outcomeIndexByRow.get(row.rowNumber);
            if (idx !== undefined) {
              outcomes[idx] = {
                rowNumber: row.rowNumber,
                status: "REJECTED",
                errorCode: "DIVISION_CAPACITY_EXCEEDED",
                fieldPath: "divisionName",
                safeMessage: `Division '${rel.divisionName ?? ""}' has reached its maximum capacity of ${maxCap} for academic year ${rel.academicYearCode ?? ""}.`,
                targetEntityType: null,
                targetEntityId: null,
              };
            }
          }
        }
      }
      for (let offset = 0; offset < acceptedWrites.length; offset += 40) {
        const batch = acceptedWrites.slice(offset, offset + 40);
        if (entity === "STUDENT") {
          const students = batch.map((row) => { const v = row.values; const now = new Date(); return Prisma.sql`(${row.id},${v.rollNumber},${v.prn},${v.fullName},${v.email.toLowerCase()},${v.phone},${row.dob},${v.gender ? v.gender.toUpperCase() : null},'ACTIVE',${now},${now})`; });
          await tx.$executeRaw(Prisma.sql`INSERT INTO "Student" ("id","rollNumber","prn","fullName","email","phone","dob","gender","status","createdAt","updatedAt") VALUES ${Prisma.join(students)}`);
          const enrolments = batch.map((row) => { const relation = row.relationship!; const now = new Date(); return Prisma.sql`(${randomUUID()},${row.id},${relation.academicYearId},${relation.programmeId},${relation.semesterId},${relation.divisionId},'ENROLLED',${now},${now})`; });
          await tx.$executeRaw(Prisma.sql`INSERT INTO "Enrolment" ("id","studentId","academicYearId","programmeId","semesterId","divisionId","status","enrolledAt","updatedAt") VALUES ${Prisma.join(enrolments)}`);
        } else {
          const staff = batch.map((row) => { const v = row.values; const now = new Date(); return Prisma.sql`(${row.id},${v.employeeId},${v.fullName},${v.email.toLowerCase()},${v.phone},${v.designation},${v.category?.trim().toUpperCase() || "TEACHING"},${row.relationship!.departmentId},${now},'ACTIVE',${now},${now})`; });
          await tx.$executeRaw(Prisma.sql`INSERT INTO "Staff" ("id","employeeId","fullName","email","phone","designation","category","departmentId","dateOfJoining","status","createdAt","updatedAt") VALUES ${Prisma.join(staff)}`);
        }
      }
      return outcomes;
    },
  });
}

async function* dataRows(stream: NodeJS.ReadableStream, maxRows: number, expected: { byteLength: number; sha256: string }) {
  let headers: string[] | null = null; let rowNumber = 0; let bytes = 0; const hash = createHash("sha256");
  const tapped = (async function* () {
    for await (const value of stream as AsyncIterable<Buffer>) {
      const chunk = Buffer.isBuffer(value) ? value : Buffer.from(value as unknown as Uint8Array);
      bytes += chunk.length; hash.update(chunk); yield chunk;
    }
  })();
  for await (const record of csvRecords(tapped as unknown as NodeJS.ReadableStream, maxRows)) {
    if (!headers) {
      headers = record.map((value) => value.trim());
      const normalized = headers.map((value) => value.normalize("NFKC").toLowerCase());
      if (normalized.some((value) => !value) || new Set(normalized).size !== normalized.length) throw new ImportProcessingError("FILE_INTEGRITY_FAILED");
      yield { header: headers, row: null as MappedRow | null };
      continue;
    }
    if (record.length !== headers.length) throw new ImportProcessingError("FILE_INTEGRITY_FAILED");
    rowNumber++;
    yield { header: headers, row: { rowNumber, values: Object.fromEntries(headers.map((key, index) => [key, record[index].trim()])) } as MappedRow };
  }
  if (!headers || rowNumber === 0 || bytes !== expected.byteLength || hash.digest("hex") !== expected.sha256) throw new ImportProcessingError("FILE_INTEGRITY_FAILED", `parsed file mismatch: headers=${Boolean(headers)} rows=${rowNumber}/${maxRows} bytes=${bytes}/${expected.byteLength}`);
}

export interface ImportProcessingResult { jobId: string; status: string; processedRows: number; insertedRows: number; duplicateRows: number; rejectedRows: number; conflictRows: number; nextRowNumber: number; }

/** One bounded invocation. A future supervisor may invoke this again after retryAfter or lease expiry. */
export async function processApprovedImportJob(jobId: string, options: { retryDelayMs?: number; shouldStop?: () => boolean; maxChunksPerInvocation?: number } = {}): Promise<ImportProcessingResult> {
  const initial = await findImportJob(jobId);
  if (!["QUEUED", "RETRY_WAIT", "PROCESSING"].includes(initial.status) || initial.readyRows < 1) throw new ImportProcessingError("IMPORT_NOT_READY");
  if (options.maxChunksPerInvocation !== undefined && (!Number.isSafeInteger(options.maxChunksPerInvocation) || options.maxChunksPerInvocation < 1 || options.maxChunksPerInvocation > 1000)) throw new ImportProcessingError("IMPORT_NOT_READY");
  const worker = new ImportWorkerOwnership();
  const lease = await worker.claimJob(jobId);
  if (!lease) throw new ImportProcessingError("IMPORT_NOT_READY");
  const result = async () => { const job = await findImportJob(jobId); return { jobId, status: job.status, processedRows: job.processedRows, insertedRows: job.insertedRows, duplicateRows: job.duplicateRows, rejectedRows: job.rejectedRows, conflictRows: job.conflictRows, nextRowNumber: job.nextRowNumber }; };
  try {
    const job = await verifyFile(jobId);
    if (!job.previewFingerprint || job.approvedFingerprint !== job.previewFingerprint || !job.mappingJson || !job.validatorVersion || !job.fileSha256 || !job.sourceStorageKey || calculateImportPreviewFingerprint({ fileSha256: job.fileSha256, mappingJson: job.mappingJson, scopeSnapshotJson: job.scopeSnapshotJson, validatorVersion: job.validatorVersion }) !== job.approvedFingerprint) throw new ImportProcessingError("PREVIEW_INVALID");
    const { mapping, entity } = cleanMapping(job);
    const opened = await openStagedImportFileForWorker(jobId);
    const iterator = dataRows(opened.stream, importFileLimits().maxRows, { byteLength: job.fileByteLength, sha256: job.fileSha256 });
    const first = await iterator.next();
    if (first.done || first.value.row !== null) throw new ImportProcessingError("FILE_INTEGRITY_FAILED");
    const header = first.value.header;
    cleanMapping(job, header);
    let chunk: MappedRow[] = []; let parsedRows = 0; let committedChunks = 0; let current = await findImportJob(jobId);
    for await (const item of iterator) {
      if (!item.row) continue;
      parsedRows = item.row.rowNumber;
      if (item.row.rowNumber < current.nextRowNumber) continue;
      chunk.push({ rowNumber: item.row.rowNumber, values: Object.fromEntries(Object.entries(mapping).map(([field, source]) => [field, item.row!.values[source] ?? ""])) });
      if (chunk.length < current.chunkSize && item.row.rowNumber !== current.totalRows) continue;
      current = await findImportJob(jobId);
      if (current.status === "CANCEL_REQUESTED") { await finishImportCancellation({ jobId, workerId: lease.workerId, fencingToken: lease.fencingToken }); return result(); }
      try { await processChunk(worker, lease, entity, jobId, chunk); }
      catch (error) {
        if (error instanceof ImportWorkerOwnershipError && error.code === "STALE_WORKER_FENCE") {
          const afterRace = await findImportJob(jobId);
          if (afterRace.status === "CANCEL_REQUESTED") await finishImportCancellation({ jobId, workerId: lease.workerId, fencingToken: lease.fencingToken });
          return result();
        }
        if (error instanceof ImportProcessingError) { await worker.fail(lease, error.code); return result(); }
        if (error instanceof ImportWorkerOwnershipError && error.code === "IMPORT_NOT_READY") { await worker.fail(lease, "AUTHORIZATION_CHANGED"); return result(); }
        const ok = await worker.scheduleChunkRetry({ lease, chunkNumber: Math.floor((chunk[0].rowNumber - 1) / current.chunkSize) + 1, firstRowNumber: chunk[0].rowNumber, lastRowNumber: chunk[chunk.length - 1].rowNumber, retryAfter: new Date(Date.now() + Math.max(1_000, options.retryDelayMs ?? 1_000)), safeErrorCode: "CHUNK_WRITE_FAILED" });
        if (!ok) throw error;
        return result();
      }
      chunk = [];
      current = await findImportJob(jobId);
      committedChunks++;
      if (options.shouldStop?.() || committedChunks >= (options.maxChunksPerInvocation ?? Number.POSITIVE_INFINITY)) {
        await worker.scheduleRetry(lease, new Date(Date.now() + Math.max(1_000, options.retryDelayMs ?? 1_000)), options.shouldStop?.() ? "WORKER_SHUTDOWN" : "WORKER_YIELD");
        return result();
      }
    }
    if (parsedRows !== current.totalRows || chunk.length) throw new ImportProcessingError("FILE_INTEGRITY_FAILED");
    current = await findImportJob(jobId);
    if (current.status === "CANCEL_REQUESTED") { await finishImportCancellation({ jobId, workerId: lease.workerId, fencingToken: lease.fencingToken }); return result(); }
    if (options.shouldStop?.()) {
      await worker.scheduleRetry(lease, new Date(Date.now() + Math.max(1_000, options.retryDelayMs ?? 1_000)), "WORKER_SHUTDOWN");
      return result();
    }
    await worker.finish(lease);
    return result();
  } catch (error) {
    if (error instanceof ImportProcessingError) { await worker.fail(lease, error.code); return result(); }
    if (error instanceof ImportWorkerOwnershipError && ["STALE_WORKER_FENCE", "CHUNK_ORDER_INVALID"].includes(error.code)) {
      const latest = await findImportJob(jobId);
      if (latest.status === "CANCEL_REQUESTED") await finishImportCancellation({ jobId, workerId: lease.workerId, fencingToken: lease.fencingToken });
      return result();
    }
    const ok = await worker.scheduleRetry(lease, new Date(Date.now() + Math.max(1_000, options.retryDelayMs ?? 1_000)), "PROCESSING_RETRYABLE");
    if (!ok) throw error;
    return result();
  }
}
