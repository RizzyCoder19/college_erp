import prisma from "@/lib/db";
import { authorizeImportJobAction, ImportAuthorizationError, resolveImportAuthority } from "@/lib/services/importAuthorizationService";
import { findImportJob, ImportLifecycleError, type ImportJobRecord } from "@/lib/services/importJobLifecycle";

export type ImportWorkspaceJob = Pick<ImportJobRecord,
  "id" | "entityType" | "status" | "sourceFileName" | "fileByteLength" | "totalRows" | "readyRows" |
  "validationRejectedRows" | "validationDuplicateRows" | "validationConflictRows" |
  "rejectedRows" | "processedRows" | "insertedRows" | "duplicateRows" | "conflictRows" | "nextRowNumber" |
  "lastErrorCode" | "createdAt" | "validatedAt" | "approvedAt" | "startedAt" | "completedAt" | "previewFingerprint"> & { isRequester: boolean; skippedRows: number; pendingRows: number };

export function toImportWorkspaceJob(job: ImportJobRecord, actorId: string): ImportWorkspaceJob {
  return {
    id: job.id, entityType: job.entityType, status: job.status, sourceFileName: job.sourceFileName,
    fileByteLength: job.fileByteLength, totalRows: job.totalRows, readyRows: job.readyRows,
    validationRejectedRows: job.validationRejectedRows, validationDuplicateRows: job.validationDuplicateRows, validationConflictRows: job.validationConflictRows,
    rejectedRows: job.rejectedRows, processedRows: job.processedRows, insertedRows: job.insertedRows,
    duplicateRows: job.duplicateRows, conflictRows: job.conflictRows, nextRowNumber: job.nextRowNumber,
    lastErrorCode: job.lastErrorCode, createdAt: job.createdAt, validatedAt: job.validatedAt,
    approvedAt: job.approvedAt, startedAt: job.startedAt, completedAt: job.completedAt,
    previewFingerprint: job.previewFingerprint, isRequester: job.requestedByUserId === actorId,
    skippedRows: job.duplicateRows, pendingRows: Math.max(0, job.totalRows - job.processedRows),
  };
}

export async function getImportWorkspaceJob(actorId: string, jobId: string) {
  const job = await findImportJob(jobId);
  await authorizeImportJobAction(actorId, job, "VIEW");
  return toImportWorkspaceJob(job, actorId);
}

export async function listImportWorkspaceJobs(actorId: string, limit = 50) {
  const authority = await resolveImportAuthority(actorId, "STUDENT");
  const safeLimit = Math.min(50, Math.max(1, Math.trunc(limit)));
  const rows = authority.role === "SYSTEM_ADMIN"
    ? await prisma.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "ImportJob" ORDER BY "createdAt" DESC LIMIT ${safeLimit}`
    : await prisma.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "ImportJob" WHERE "requestedByUserId" = ${actorId} ORDER BY "createdAt" DESC LIMIT ${safeLimit}`;
  const jobs: ImportWorkspaceJob[] = [];
  for (const row of rows) {
    try {
      const job = await findImportJob(row.id);
      await authorizeImportJobAction(actorId, job, "VIEW");
      jobs.push(toImportWorkspaceJob(job, actorId));
    }
    catch (error) {
      if (error instanceof ImportAuthorizationError || (error instanceof ImportLifecycleError && error.code === "IMPORT_NOT_FOUND")) continue;
      throw error;
    }
  }
  return jobs;
}
