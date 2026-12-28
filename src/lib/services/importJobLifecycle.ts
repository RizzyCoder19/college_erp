import { createHash, randomUUID } from "node:crypto";
import prisma from "@/lib/db";
import {
  authorizeImportJobAction,
  ImportAuthorizationError,
  resolveImportAuthority,
  serializeImportScopeSnapshot,
  type ImportEntityType,
  type ImportJobAccessRecord,
} from "@/lib/services/importAuthorizationService";
import { Prisma, type PrismaClient } from "@prisma/client";

export type ImportJobStatus =
  | "UPLOADING" | "UPLOADED" | "UPLOAD_FAILED" | "VALIDATING" | "PREVIEW_READY"
  | "VALIDATION_FAILED" | "AWAITING_APPROVAL" | "APPROVED" | "REJECTED" | "QUEUED"
  | "PROCESSING" | "RETRY_WAIT" | "COMPLETED" | "COMPLETED_WITH_ERRORS" | "FAILED"
  | "CANCEL_REQUESTED" | "CANCELLED" | "CANCELLED_PARTIAL" | "EXPIRED";

export interface ImportJobRecord extends ImportJobAccessRecord {
  id: string;
  status: ImportJobStatus;
  sourceFileName: string;
  sourceStorageKey: string | null;
  fileSha256: string | null;
  fileByteLength: number;
  sourceFileFormat: string | null;
  uploadValidationCode: string | null;
  uploadedAt: Date | null;
  mappingJson: string | null;
  validatorVersion: string | null;
  previewFingerprint: string | null;
  approvedFingerprint: string | null;
  idempotencyKey: string;
  totalRows: number;
  readyRows: number;
  validationRejectedRows: number;
  validationDuplicateRows: number;
  validationConflictRows: number;
  rejectedRows: number;
  processedRows: number;
  insertedRows: number;
  duplicateRows: number;
  conflictRows: number;
  nextRowNumber: number;
  chunkSize: number;
  attemptCount: number;
  lastErrorCode: string | null;
  retryAfter: Date | null;
  leaseOwner: string | null;
  leaseExpiresAt: Date | null;
  ownershipVersion: number;
  cancelRequestedAt: Date | null;
  cancelledAt: Date | null;
  createdAt: Date;
  validatedAt: Date | null;
  approvedAt: Date | null;
  startedAt: Date | null;
  completedAt: Date | null;
  expiresAt: Date | null;
}

type DbClient = PrismaClient | Prisma.TransactionClient;

async function hasValidationCountColumns(db: DbClient = prisma): Promise<boolean> {
  const columns = await db.$queryRaw<Array<{ name: string }>>`PRAGMA table_info("ImportJob")`;
  const names = new Set(columns.map((column) => column.name));
  return names.has("validationRejectedRows") && names.has("validationDuplicateRows") && names.has("validationConflictRows");
}
const TRANSITIONS: Record<ImportJobStatus, ReadonlySet<ImportJobStatus>> = {
  UPLOADING: new Set(["UPLOADED", "UPLOAD_FAILED", "CANCELLED", "EXPIRED"]),
  UPLOADED: new Set(["VALIDATING", "UPLOAD_FAILED", "CANCELLED", "EXPIRED"]),
  UPLOAD_FAILED: new Set(["CANCELLED", "EXPIRED"]),
  VALIDATING: new Set(["PREVIEW_READY", "VALIDATION_FAILED", "UPLOAD_FAILED", "FAILED", "CANCELLED"]),
  PREVIEW_READY: new Set(["VALIDATING", "AWAITING_APPROVAL", "APPROVED", "REJECTED", "VALIDATION_FAILED", "UPLOAD_FAILED", "CANCELLED"]),
  VALIDATION_FAILED: new Set(["CANCELLED", "EXPIRED"]),
  AWAITING_APPROVAL: new Set(["APPROVED", "REJECTED", "VALIDATION_FAILED", "UPLOAD_FAILED", "CANCELLED"]),
  APPROVED: new Set(["QUEUED", "UPLOAD_FAILED", "CANCELLED"]),
  REJECTED: new Set([]),
  QUEUED: new Set(["PROCESSING", "CANCELLED"]),
  PROCESSING: new Set(["RETRY_WAIT", "COMPLETED", "COMPLETED_WITH_ERRORS", "FAILED", "CANCEL_REQUESTED"]),
  RETRY_WAIT: new Set(["PROCESSING", "CANCELLED", "FAILED"]),
  COMPLETED: new Set([]),
  COMPLETED_WITH_ERRORS: new Set([]),
  FAILED: new Set([]),
  CANCEL_REQUESTED: new Set(["CANCELLED", "CANCELLED_PARTIAL"]),
  CANCELLED: new Set([]),
  CANCELLED_PARTIAL: new Set([]),
  EXPIRED: new Set([]),
};
const WORKER_ONLY_TARGETS = new Set<ImportJobStatus>([
  "PROCESSING", "RETRY_WAIT", "COMPLETED", "COMPLETED_WITH_ERRORS", "FAILED", "CANCELLED_PARTIAL",
]);

export class ImportLifecycleError extends Error {
  constructor(
    readonly code:
      | "ILLEGAL_TRANSITION" | "IMPORT_NOT_FOUND" | "IMPORT_STATE_CONFLICT" | "IMPORT_INPUT_INVALID"
      | "IMPORT_PREVIEW_STALE" | "INDEPENDENT_APPROVAL_REQUIRED" | "IMPORT_AUTHORIZATION_FAILED"
      | "IMPORT_SCOPE_CHANGED" | "IMPORT_NO_READY_ROWS",
    message: string = code
  ) {
    super(message);
    this.name = "ImportLifecycleError";
  }
}

export function assertImportJobTransition(from: ImportJobStatus, to: ImportJobStatus, actorKind: "USER" | "WORKER" = "USER"): void {
  if (!TRANSITIONS[from]?.has(to) || (actorKind === "USER" && WORKER_ONLY_TARGETS.has(to))) {
    throw new ImportLifecycleError("ILLEGAL_TRANSITION", `Import job transition ${from} -> ${to} is not allowed for ${actorKind}.`);
  }
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function canonicalJsonObject(value: string): string {
  if (!value || value.length > 64 * 1024) throw new ImportLifecycleError("IMPORT_INPUT_INVALID", "Mapping JSON is empty or too large.");
  let parsed: unknown;
  try { parsed = JSON.parse(value); } catch { throw new ImportLifecycleError("IMPORT_INPUT_INVALID", "Mapping JSON is invalid."); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new ImportLifecycleError("IMPORT_INPUT_INVALID", "Mapping JSON must be an object.");
  return canonicalJson(parsed);
}

function previewFingerprint(fileSha256: string, mappingJson: string, scopeSnapshotJson: string, validatorVersion: string): string {
  return createHash("sha256").update([fileSha256, mappingJson, scopeSnapshotJson, validatorVersion].join("\n"), "utf8").digest("hex");
}

export async function findImportJob(jobId: string, db: DbClient = prisma): Promise<ImportJobRecord> {
  const rows = await db.$queryRaw<ImportJobRecord[]>`SELECT * FROM "ImportJob" WHERE "id" = ${jobId} LIMIT 1`;
  if (!rows[0]) throw new ImportLifecycleError("IMPORT_NOT_FOUND");
  const job = rows[0] as ImportJobRecord & Partial<Pick<ImportJobRecord, "validationRejectedRows" | "validationDuplicateRows" | "validationConflictRows">>;
  if (typeof job.validationRejectedRows === "number" && typeof job.validationDuplicateRows === "number" && typeof job.validationConflictRows === "number") return job as ImportJobRecord;
  const counts = job.validatedAt ? await db.$queryRaw<Array<{ status: string; count: number | bigint }>>`
    SELECT "status", COUNT(*) AS "count" FROM "ImportRowOutcome"
    WHERE "jobId"=${jobId} AND "updatedAt"<=${job.validatedAt}
      AND "status" IN ('REJECTED','DUPLICATE_SKIPPED','CONFLICT') GROUP BY "status"
  ` : [];
  const byStatus = new Map(counts.map((row) => [row.status, Number(row.count)]));
  return {
    ...job,
    validationRejectedRows: byStatus.get("REJECTED") ?? 0,
    validationDuplicateRows: byStatus.get("DUPLICATE_SKIPPED") ?? 0,
    validationConflictRows: byStatus.get("CONFLICT") ?? 0,
  } as ImportJobRecord;
}

async function assertJobAccess(actorId: string, job: ImportJobRecord, action: "VIEW" | "APPROVE" | "CANCEL" | "PROCESS", db: DbClient = prisma) {
  try { return await authorizeImportJobAction(actorId, job, action, db); }
  catch (error) {
    if (error instanceof ImportAuthorizationError && error.code === "IMPORT_SCOPE_CHANGED") {
      throw new ImportLifecycleError("IMPORT_SCOPE_CHANGED", "Import authorization scope changed after preview.");
    }
    throw new ImportLifecycleError("IMPORT_AUTHORIZATION_FAILED", error instanceof Error ? error.message : "Import authorization failed.");
  }
}

export async function createImportJob(input: {
  actorId: string;
  entityType: ImportEntityType;
  sourceFileName: string;
  idempotencyKey?: string;
  chunkSize?: number;
}): Promise<ImportJobRecord> {
  const authority = await resolveImportAuthority(input.actorId, input.entityType);
  const sourceFileName = input.sourceFileName.replace(/[\\/\u0000-\u001f\u007f]/g, "_").trim().slice(0, 255) || "import.csv";
  const key = input.idempotencyKey ?? randomUUID();
  if (key.length < 16 || key.length > 128) throw new ImportLifecycleError("IMPORT_INPUT_INVALID", "Submission idempotency key must be 16–128 characters.");
  const prior = await prisma.$queryRaw<ImportJobRecord[]>`SELECT * FROM "ImportJob" WHERE "idempotencyKey" = ${key} LIMIT 1`;
  if (prior[0]) {
    if (prior[0].requestedByUserId === authority.actorId && prior[0].entityType === input.entityType) return prior[0];
    throw new ImportLifecycleError("IMPORT_STATE_CONFLICT", "Submission key is already bound to another import.");
  }
  const id = randomUUID();
  const configuredChunkSize = Number(process.env.CAMPUSOS_IMPORT_CHUNK_SIZE ?? 100);
  const chunkSize = input.chunkSize ?? (Number.isSafeInteger(configuredChunkSize) ? configuredChunkSize : 100);
  if (!Number.isSafeInteger(chunkSize) || chunkSize < 10 || chunkSize > 250) throw new ImportLifecycleError("IMPORT_INPUT_INVALID", "Import chunk size must be between 10 and 250 rows.");
  try {
    await prisma.$executeRaw`
      INSERT INTO "ImportJob" ("id", "entityType", "status", "requestedByUserId", "sourceFileName", "scopeSnapshotJson", "idempotencyKey", "chunkSize")
      VALUES (${id}, ${input.entityType}, 'UPLOADING', ${authority.actorId}, ${sourceFileName}, ${serializeImportScopeSnapshot(authority.scope)}, ${key}, ${chunkSize})
    `;
  } catch (error) {
    const raced = await prisma.$queryRaw<ImportJobRecord[]>`SELECT * FROM "ImportJob" WHERE "idempotencyKey" = ${key} LIMIT 1`;
    if (raced[0] && raced[0].requestedByUserId === authority.actorId && raced[0].entityType === input.entityType) return raced[0];
    throw error;
  }
  return findImportJob(id);
}

export async function markImportUploaded(input: {
  actorId: string; jobId: string; sourceStorageKey: string; fileSha256: string; fileByteLength: number;
  sourceFileName?: string; sourceFileFormat?: "CSV"; validatedDataRows?: number;
}): Promise<ImportJobRecord> {
  const job = await findImportJob(input.jobId);
  await assertJobAccess(input.actorId, job, "VIEW");
  if (job.status !== "UPLOADING" || !/^[A-Za-z0-9_-]{20,160}$/.test(input.sourceStorageKey) || !/^[a-f0-9]{64}$/i.test(input.fileSha256) || !Number.isSafeInteger(input.fileByteLength) || input.fileByteLength <= 0 || (input.validatedDataRows !== undefined && (!Number.isSafeInteger(input.validatedDataRows) || input.validatedDataRows < 1))) {
    throw new ImportLifecycleError("IMPORT_INPUT_INVALID", "Uploaded file metadata is invalid.");
  }
  assertImportJobTransition("UPLOADING", "UPLOADED");
  const count = await prisma.$executeRaw`
    UPDATE "ImportJob" SET "status" = 'UPLOADED', "sourceFileName" = ${input.sourceFileName ?? job.sourceFileName},
      "sourceStorageKey" = ${input.sourceStorageKey}, "fileSha256" = ${input.fileSha256.toLowerCase()},
      "fileByteLength" = ${input.fileByteLength}, "sourceFileFormat" = ${input.sourceFileFormat ?? "CSV"},
      "uploadValidationCode" = 'VALID', "uploadedAt" = ${new Date()}, "mappingJson" = NULL,
      "validatorVersion" = NULL, "previewFingerprint" = NULL, "approvedFingerprint" = NULL,
      "approvedByUserId" = NULL, "approvedAt" = NULL, "validatedAt" = NULL,
      "totalRows" = ${input.validatedDataRows ?? 0}, "readyRows" = 0, "rejectedRows" = 0, "duplicateRows" = 0, "conflictRows" = 0
    WHERE "id" = ${job.id} AND "status" = 'UPLOADING'
  `;
  if (count !== 1) throw new ImportLifecycleError("IMPORT_STATE_CONFLICT");
  return findImportJob(job.id);
}

/** Records only a safe fixed error code; no parser, filesystem, or source text is persisted. */
export async function markImportUploadFailed(actorId: string, jobId: string, safeCode: string): Promise<ImportJobRecord> {
  if (!/^[A-Z0-9_]{1,64}$/.test(safeCode)) throw new ImportLifecycleError("IMPORT_INPUT_INVALID");
  const job = await findImportJob(jobId);
  await assertJobAccess(actorId, job, "VIEW");
  if (!["UPLOADING", "UPLOADED", "VALIDATING", "PREVIEW_READY", "AWAITING_APPROVAL", "APPROVED"].includes(job.status)) {
    throw new ImportLifecycleError("IMPORT_STATE_CONFLICT");
  }
  assertImportJobTransition(job.status, "UPLOAD_FAILED");
  const count = await prisma.$executeRaw`
    UPDATE "ImportJob" SET "status"='UPLOAD_FAILED', "sourceStorageKey"=NULL, "fileSha256"=NULL,
      "fileByteLength"=0, "sourceFileFormat"=NULL, "uploadValidationCode"=${safeCode}, "uploadedAt"=NULL,
      "previewFingerprint"=NULL, "approvedFingerprint"=NULL, "approvedByUserId"=NULL, "approvedAt"=NULL,
      "mappingJson"=NULL, "validatorVersion"=NULL, "validatedAt"=NULL, "lastErrorCode"=${safeCode}
    WHERE "id"=${job.id} AND "status"=${job.status}
  `;
  if (count !== 1) throw new ImportLifecycleError("IMPORT_STATE_CONFLICT");
  return findImportJob(job.id);
}

/** Revokes a staged file before unlinking it; terminal status cannot claim it remains usable. */
export async function revokeStagedImportFile(actorId: string, jobId: string, terminal: "CANCELLED" | "EXPIRED"): Promise<ImportJobRecord> {
  const job = await findImportJob(jobId);
  await assertJobAccess(actorId, job, terminal === "CANCELLED" ? "CANCEL" : "VIEW");
  if (!["UPLOADING", "UPLOADED", "UPLOAD_FAILED", "VALIDATING", "PREVIEW_READY", "VALIDATION_FAILED", "AWAITING_APPROVAL", "APPROVED"].includes(job.status)) {
    throw new ImportLifecycleError("IMPORT_STATE_CONFLICT");
  }
  assertImportJobTransition(job.status, terminal);
  const count = await prisma.$executeRaw`
    UPDATE "ImportJob" SET "status"=${terminal}, "cancelledAt"=${terminal === "CANCELLED" ? new Date() : null},
      "expiresAt"=${terminal === "EXPIRED" ? new Date() : job.expiresAt}, "sourceStorageKey"=NULL,
      "fileSha256"=NULL, "fileByteLength"=0, "sourceFileFormat"=NULL, "uploadValidationCode"=NULL,
      "uploadedAt"=NULL, "previewFingerprint"=NULL, "approvedFingerprint"=NULL, "approvedByUserId"=NULL,
      "approvedAt"=NULL, "mappingJson"=NULL, "validatorVersion"=NULL, "validatedAt"=NULL
    WHERE "id"=${job.id} AND "status"=${job.status} AND "ownershipVersion"=${job.ownershipVersion}
  `;
  if (count !== 1) throw new ImportLifecycleError("IMPORT_STATE_CONFLICT");
  return findImportJob(job.id);
}

export async function beginImportValidation(actorId: string, jobId: string): Promise<ImportJobRecord> {
  const job = await findImportJob(jobId);
  await assertJobAccess(actorId, job, "VIEW");
  assertImportJobTransition(job.status, "VALIDATING");
  const count = await ((await hasValidationCountColumns())
    ? prisma.$executeRaw`UPDATE "ImportJob" SET "status" = 'VALIDATING', "mappingJson"=NULL, "previewFingerprint"=NULL, "approvedFingerprint"=NULL, "approvedByUserId"=NULL, "approvedAt"=NULL, "validatedAt"=NULL, "totalRows"=0, "readyRows"=0, "validationRejectedRows"=0, "validationDuplicateRows"=0, "validationConflictRows"=0, "rejectedRows"=0, "duplicateRows"=0, "conflictRows"=0, "processedRows"=0, "insertedRows"=0 WHERE "id" = ${jobId} AND "status" = ${job.status} AND "status" IN ('UPLOADED','PREVIEW_READY')`
    : prisma.$executeRaw`UPDATE "ImportJob" SET "status" = 'VALIDATING', "mappingJson"=NULL, "previewFingerprint"=NULL, "approvedFingerprint"=NULL, "approvedByUserId"=NULL, "approvedAt"=NULL, "validatedAt"=NULL, "totalRows"=0, "readyRows"=0, "rejectedRows"=0, "duplicateRows"=0, "conflictRows"=0, "processedRows"=0, "insertedRows"=0 WHERE "id" = ${jobId} AND "status" = ${job.status} AND "status" IN ('UPLOADED','PREVIEW_READY')`);
  if (count !== 1) throw new ImportLifecycleError("IMPORT_STATE_CONFLICT");
  return findImportJob(jobId);
}

export interface ImportPreviewCounts { totalRows: number; readyRows: number; rejectedRows: number; duplicateRows: number; conflictRows: number; }
export interface ImportPreviewOutcomeInput {
  rowNumber: number;
  status: "VALIDATED" | "REJECTED" | "DUPLICATE_SKIPPED" | "CONFLICT";
  errorCode?: string | null;
  fieldPath?: string | null;
  safeMessage?: string | null;
}

/** Atomically replaces preview outcomes, mapping, counts, and fingerprint for a freshly validated file. */
export async function persistImportPreview(input: {
  actorId: string; jobId: string; mappingJson: string; validatorVersion: string;
  counts: ImportPreviewCounts; outcomes: ImportPreviewOutcomeInput[];
}): Promise<ImportJobRecord> {
  const mappingJson = canonicalJsonObject(input.mappingJson);
  if (!input.validatorVersion.trim() || input.validatorVersion.length > 100) throw new ImportLifecycleError("IMPORT_INPUT_INVALID");
  if (input.outcomes.length !== input.counts.totalRows || input.outcomes.some((x, i) => x.rowNumber !== i + 1 || !["VALIDATED", "REJECTED", "DUPLICATE_SKIPPED", "CONFLICT"].includes(x.status) || (x.safeMessage?.length ?? 0) > 4000)) throw new ImportLifecycleError("IMPORT_INPUT_INVALID");
  const job = await findImportJob(input.jobId);
  await assertJobAccess(input.actorId, job, "VIEW");
  if (job.status !== "VALIDATING" || !job.fileSha256 || !job.sourceStorageKey) throw new ImportLifecycleError("IMPORT_STATE_CONFLICT");
  const authority = await resolveImportAuthority(input.actorId, job.entityType as ImportEntityType);
  const scopeJson = serializeImportScopeSnapshot(authority.scope);
  if (scopeJson !== job.scopeSnapshotJson) throw new ImportLifecycleError("IMPORT_SCOPE_CHANGED");
  const values = Object.values(input.counts);
  if (values.some((x) => !Number.isSafeInteger(x) || x < 0) || input.counts.totalRows !== input.counts.readyRows + input.counts.rejectedRows + input.counts.duplicateRows + input.counts.conflictRows) throw new ImportLifecycleError("IMPORT_INPUT_INVALID");
  const fingerprint = previewFingerprint(job.fileSha256, mappingJson, job.scopeSnapshotJson, input.validatorVersion);
  const validationColumnsAvailable = await hasValidationCountColumns();
  await prisma.$transaction(async (tx) => {
    const changed = await tx.$executeRaw`UPDATE "ImportJob" SET "mappingJson"=${mappingJson}, "validatorVersion"=${input.validatorVersion}, "previewFingerprint"=${fingerprint}, "approvedFingerprint"=NULL, "approvedByUserId"=NULL, "approvedAt"=NULL WHERE "id"=${job.id} AND "status"='VALIDATING' AND "fileSha256"=${job.fileSha256} AND "scopeSnapshotJson"=${job.scopeSnapshotJson}`;
    if (changed !== 1) throw new ImportLifecycleError("IMPORT_STATE_CONFLICT");
    await tx.$executeRaw`DELETE FROM "ImportRowOutcome" WHERE "jobId"=${job.id} AND "status" IN ('VALIDATED','REJECTED','DUPLICATE_SKIPPED','CONFLICT')`;
    for (let offset = 0; offset < input.outcomes.length; offset += 100) {
      const batch = input.outcomes.slice(offset, offset + 100);
      const values = batch.map((row) => Prisma.sql`(${randomUUID()},${job.id},${row.rowNumber},${row.status},${row.errorCode ?? null},${row.fieldPath ?? null},${row.safeMessage ?? null},${new Date()})`);
      await tx.$executeRaw(Prisma.sql`INSERT INTO "ImportRowOutcome" ("id","jobId","rowNumber","status","errorCode","fieldPath","safeMessage","updatedAt") VALUES ${Prisma.join(values)}`);
    }
    const updated = validationColumnsAvailable
      ? await tx.$executeRaw`UPDATE "ImportJob" SET "status"='PREVIEW_READY', "totalRows"=${input.counts.totalRows}, "readyRows"=${input.counts.readyRows}, "validationRejectedRows"=${input.counts.rejectedRows}, "validationDuplicateRows"=${input.counts.duplicateRows}, "validationConflictRows"=${input.counts.conflictRows}, "rejectedRows"=0, "duplicateRows"=0, "conflictRows"=0, "processedRows"=0, "insertedRows"=0, "validatedAt"=${new Date()}, "lastErrorCode"=NULL WHERE "id"=${job.id} AND "status"='VALIDATING' AND "previewFingerprint"=${fingerprint}`
      : await tx.$executeRaw`UPDATE "ImportJob" SET "status"='PREVIEW_READY', "totalRows"=${input.counts.totalRows}, "readyRows"=${input.counts.readyRows}, "rejectedRows"=0, "duplicateRows"=0, "conflictRows"=0, "processedRows"=0, "insertedRows"=0, "validatedAt"=${new Date()}, "lastErrorCode"=NULL WHERE "id"=${job.id} AND "status"='VALIDATING' AND "previewFingerprint"=${fingerprint}`;
    if (updated !== 1) throw new ImportLifecycleError("IMPORT_STATE_CONFLICT");
  }, { maxWait: 5000, timeout: 30_000 });
  return findImportJob(job.id);
}

export async function completeImportPreview(input: {
  actorId: string; jobId: string; mappingJson: string; validatorVersion: string; counts: ImportPreviewCounts;
}): Promise<ImportJobRecord> {
  const job = await findImportJob(input.jobId);
  await assertJobAccess(input.actorId, job, "VIEW");
  assertImportJobTransition(job.status, "PREVIEW_READY");
  if (!job.fileSha256 || !job.sourceStorageKey) throw new ImportLifecycleError("IMPORT_INPUT_INVALID", "A complete staged file is required before preview.");
  const mappingJson = canonicalJsonObject(input.mappingJson);
  if (!input.validatorVersion.trim() || input.validatorVersion.length > 100) throw new ImportLifecycleError("IMPORT_INPUT_INVALID", "Validator version is invalid.");
  const values = Object.values(input.counts);
  if (values.some((count) => !Number.isSafeInteger(count) || count < 0) || input.counts.totalRows !== input.counts.readyRows + input.counts.rejectedRows + input.counts.duplicateRows + input.counts.conflictRows) {
    throw new ImportLifecycleError("IMPORT_INPUT_INVALID", "Preview row counts must be nonnegative and reconcile to total rows.");
  }
  const authority = await resolveImportAuthority(input.actorId, job.entityType as ImportEntityType);
  const scopeJson = serializeImportScopeSnapshot(authority.scope);
  if (scopeJson !== job.scopeSnapshotJson) {
    await prisma.$executeRaw`UPDATE "ImportJob" SET "status" = 'VALIDATION_FAILED', "lastErrorCode" = 'SCOPE_CHANGED', "previewFingerprint" = NULL, "approvedFingerprint" = NULL WHERE "id" = ${job.id} AND "status" = 'VALIDATING'`;
    throw new ImportLifecycleError("IMPORT_SCOPE_CHANGED", "Authorization scope changed after job creation; create a new preview.");
  }
  const fingerprint = previewFingerprint(job.fileSha256, mappingJson, job.scopeSnapshotJson, input.validatorVersion);
  const validationColumnsAvailable = await hasValidationCountColumns();
  const count = validationColumnsAvailable ? await prisma.$executeRaw`
    UPDATE "ImportJob" SET "status" = 'PREVIEW_READY', "mappingJson" = ${mappingJson}, "validatorVersion" = ${input.validatorVersion},
      "previewFingerprint" = ${fingerprint}, "approvedFingerprint" = NULL,
      "totalRows" = ${input.counts.totalRows}, "readyRows" = ${input.counts.readyRows},
      "validationRejectedRows" = ${input.counts.rejectedRows}, "validationDuplicateRows" = ${input.counts.duplicateRows},
      "validationConflictRows" = ${input.counts.conflictRows}, "rejectedRows" = 0, "duplicateRows" = 0, "conflictRows" = 0,
      "processedRows" = 0, "insertedRows" = 0, "validatedAt" = ${new Date()}, "lastErrorCode" = NULL
    WHERE "id" = ${job.id} AND "status" = 'VALIDATING' AND "fileSha256" = ${job.fileSha256} AND "scopeSnapshotJson" = ${job.scopeSnapshotJson}
  ` : await prisma.$executeRaw`
    UPDATE "ImportJob" SET "status" = 'PREVIEW_READY', "mappingJson" = ${mappingJson}, "validatorVersion" = ${input.validatorVersion},
      "previewFingerprint" = ${fingerprint}, "approvedFingerprint" = NULL,
      "totalRows" = ${input.counts.totalRows}, "readyRows" = ${input.counts.readyRows},
      "rejectedRows" = 0, "duplicateRows" = 0, "conflictRows" = 0,
      "processedRows" = 0, "insertedRows" = 0, "validatedAt" = ${new Date()}, "lastErrorCode" = NULL
      WHERE "id" = ${job.id} AND "status" = 'VALIDATING' AND "fileSha256" = ${job.fileSha256} AND "scopeSnapshotJson" = ${job.scopeSnapshotJson}
  `;
  if (count !== 1) throw new ImportLifecycleError("IMPORT_STATE_CONFLICT");
  return findImportJob(job.id);
}

export async function requestIndependentImportApproval(actorId: string, jobId: string): Promise<ImportJobRecord> {
  const job = await findImportJob(jobId);
  await assertJobAccess(actorId, job, "APPROVE");
  assertImportJobTransition(job.status, "AWAITING_APPROVAL");
  if (job.readyRows < 1) throw new ImportLifecycleError("IMPORT_NO_READY_ROWS", "The preview contains no rows eligible for processing.");
  if (!job.previewFingerprint || job.approvedFingerprint) throw new ImportLifecycleError("IMPORT_PREVIEW_STALE");
  const count = await prisma.$executeRaw`UPDATE "ImportJob" SET "status" = 'AWAITING_APPROVAL' WHERE "id" = ${job.id} AND "status" = 'PREVIEW_READY' AND "previewFingerprint" = ${job.previewFingerprint}`;
  if (count !== 1) throw new ImportLifecycleError("IMPORT_STATE_CONFLICT");
  return findImportJob(job.id);
}

export async function approveImportJob(input: { actorId: string; jobId: string; expectedPreviewFingerprint: string }): Promise<ImportJobRecord> {
  const job = await findImportJob(input.jobId);
  try { await assertJobAccess(input.actorId, job, "APPROVE"); }
  catch (error) {
    if (error instanceof ImportLifecycleError && error.code === "IMPORT_SCOPE_CHANGED") {
      await prisma.$executeRaw`UPDATE "ImportJob" SET "status" = 'VALIDATION_FAILED', "lastErrorCode" = 'SCOPE_CHANGED', "previewFingerprint" = NULL, "approvedFingerprint" = NULL WHERE "id" = ${job.id} AND "status" IN ('PREVIEW_READY', 'AWAITING_APPROVAL')`;
    }
    throw error;
  }
  assertImportJobTransition(job.status, "APPROVED");
  if (job.readyRows < 1) throw new ImportLifecycleError("IMPORT_NO_READY_ROWS", "The preview contains no rows eligible for processing.");
  if (!job.fileSha256 || !job.mappingJson || !job.validatorVersion || !job.previewFingerprint || !job.sourceStorageKey) throw new ImportLifecycleError("IMPORT_PREVIEW_STALE");
  const recomputed = previewFingerprint(job.fileSha256, job.mappingJson, job.scopeSnapshotJson, job.validatorVersion);
  if (input.expectedPreviewFingerprint !== job.previewFingerprint || recomputed !== job.previewFingerprint) throw new ImportLifecycleError("IMPORT_PREVIEW_STALE");
  if (job.status === "AWAITING_APPROVAL" && job.requestedByUserId === input.actorId) throw new ImportLifecycleError("INDEPENDENT_APPROVAL_REQUIRED");
  const count = await prisma.$executeRaw`
    UPDATE "ImportJob" SET "status" = 'APPROVED', "approvedByUserId" = ${input.actorId}, "approvedAt" = ${new Date()}, "approvedFingerprint" = ${job.previewFingerprint}
    WHERE "id" = ${job.id} AND "status" = ${job.status} AND "previewFingerprint" = ${job.previewFingerprint} AND "approvedFingerprint" IS NULL
  `;
  if (count !== 1) throw new ImportLifecycleError("IMPORT_STATE_CONFLICT");
  return findImportJob(job.id);
}

export async function queueApprovedImportJob(actorId: string, jobId: string): Promise<ImportJobRecord> {
  const job = await findImportJob(jobId);
  await assertJobAccess(actorId, job, "PROCESS");
  assertImportJobTransition(job.status, "QUEUED");
  if (job.readyRows < 1) throw new ImportLifecycleError("IMPORT_NO_READY_ROWS", "The preview contains no rows eligible for processing.");
  if (!job.previewFingerprint || job.approvedFingerprint !== job.previewFingerprint || !job.approvedByUserId) throw new ImportLifecycleError("IMPORT_PREVIEW_STALE");
  const count = await prisma.$executeRaw`
    UPDATE "ImportJob" SET "status" = 'QUEUED', "leaseOwner" = NULL, "leaseExpiresAt" = NULL, "retryAfter" = NULL,
      "nextRowNumber" = 1, "processedRows" = 0, "insertedRows" = 0, "duplicateRows" = 0, "rejectedRows" = 0, "conflictRows" = 0
    WHERE "id" = ${job.id} AND "status" = 'APPROVED' AND "previewFingerprint" = ${job.previewFingerprint} AND "approvedFingerprint" = ${job.previewFingerprint}
  `;
  if (count !== 1) throw new ImportLifecycleError("IMPORT_STATE_CONFLICT");
  return findImportJob(job.id);
}

export async function requestImportCancellation(actorId: string, jobId: string): Promise<ImportJobRecord> {
  const job = await findImportJob(jobId);
  await assertJobAccess(actorId, job, "CANCEL");
  if (job.status === "PROCESSING") {
    assertImportJobTransition(job.status, "CANCEL_REQUESTED");
    const count = await prisma.$executeRaw`UPDATE "ImportJob" SET "status" = 'CANCEL_REQUESTED', "cancelRequestedAt" = ${new Date()} WHERE "id" = ${job.id} AND "status" = 'PROCESSING' AND "ownershipVersion" = ${job.ownershipVersion}`;
    if (count !== 1) throw new ImportLifecycleError("IMPORT_STATE_CONFLICT");
  } else {
    assertImportJobTransition(job.status, "CANCELLED");
    const count = await prisma.$executeRaw`UPDATE "ImportJob" SET "status" = 'CANCELLED', "cancelledAt" = ${new Date()}, "leaseOwner" = NULL, "leaseExpiresAt" = NULL WHERE "id" = ${job.id} AND "status" = ${job.status} AND "ownershipVersion" = ${job.ownershipVersion}`;
    if (count !== 1) throw new ImportLifecycleError("IMPORT_STATE_CONFLICT");
  }
  return findImportJob(job.id);
}

/** Worker-only fenced terminal cancellation; status plus token must still match. */
export async function finishImportCancellation(input: { jobId: string; workerId: string; fencingToken: number }): Promise<ImportJobRecord> {
  return prisma.$transaction(async (tx) => {
    const job = await findImportJob(input.jobId, tx);
    if (job.status !== "CANCEL_REQUESTED" || job.leaseOwner !== input.workerId || job.ownershipVersion !== input.fencingToken) {
      throw new ImportLifecycleError("IMPORT_STATE_CONFLICT", "Cancellation finalization requires the current worker fence.");
    }
    const to: ImportJobStatus = job.insertedRows > 0 ? "CANCELLED_PARTIAL" : "CANCELLED";
    assertImportJobTransition("CANCEL_REQUESTED", to, "WORKER");
    const count = await tx.$executeRaw`
      UPDATE "ImportJob" SET "status" = ${to}, "cancelledAt" = ${new Date()}, "leaseOwner" = NULL, "leaseExpiresAt" = NULL
      WHERE "id" = ${job.id} AND "status" = 'CANCEL_REQUESTED' AND "leaseOwner" = ${input.workerId} AND "ownershipVersion" = ${input.fencingToken}
    `;
    if (count !== 1) throw new ImportLifecycleError("IMPORT_STATE_CONFLICT");
    return findImportJob(job.id, tx);
  });
}

export function calculateImportPreviewFingerprint(input: { fileSha256: string; mappingJson: string; scopeSnapshotJson: string; validatorVersion: string }): string {
  return previewFingerprint(input.fileSha256.toLowerCase(), canonicalJsonObject(input.mappingJson), input.scopeSnapshotJson, input.validatorVersion);
}

export type ImportDbTransaction = Prisma.TransactionClient;
