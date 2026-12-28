import prisma from "@/lib/db";
import { processApprovedImportJob, type ImportProcessingResult } from "@/lib/services/importProcessingService";

export type ImportWorkerCandidate = { id: string; status: string };
export type ImportWorkerHealth = { queued: number; processing: number; retryWait: number; blockedNoReadyRows: number };

export async function findImportWorkerCandidates(limit = 20, now = new Date()): Promise<ImportWorkerCandidate[]> {
  const boundedLimit = Math.min(100, Math.max(1, Math.trunc(limit)));
  return prisma.$queryRaw<ImportWorkerCandidate[]>`SELECT "id","status" FROM "ImportJob"
    WHERE "readyRows">0 AND (
      "status"='QUEUED'
      OR ("status"='RETRY_WAIT' AND "retryAfter" IS NOT NULL AND "retryAfter"<=${now})
      OR ("status"='PROCESSING' AND ("leaseExpiresAt" IS NULL OR "leaseExpiresAt"<=${now}))
    )
    ORDER BY "createdAt" ASC LIMIT ${boundedLimit}`;
}

export async function readImportWorkerHealth(): Promise<ImportWorkerHealth> {
  const rows = await prisma.$queryRaw<Array<{ status: string; count: number | bigint }>>`SELECT "status", COUNT(*) AS "count" FROM "ImportJob" GROUP BY "status"`;
  const counts = new Map(rows.map((row) => [row.status, Number(row.count)]));
  const blocked = await prisma.$queryRaw<Array<{ count: number | bigint }>>`SELECT COUNT(*) AS "count" FROM "ImportJob" WHERE "status" IN ('QUEUED','RETRY_WAIT','PROCESSING') AND "readyRows"=0`;
  return { queued: counts.get("QUEUED") ?? 0, processing: counts.get("PROCESSING") ?? 0, retryWait: counts.get("RETRY_WAIT") ?? 0, blockedNoReadyRows: Number(blocked[0]?.count ?? 0) };
}

export async function processImportWorkerPass(options: {
  limit?: number;
  retryDelayMs?: number;
  shouldStop?: () => boolean;
  onResult?: (result: ImportProcessingResult) => void;
  onSkip?: (jobId: string, code: string) => void;
} = {}): Promise<number> {
  const candidates = await findImportWorkerCandidates(options.limit);
  let handled = 0;
  for (const candidate of candidates) {
    if (options.shouldStop?.()) break;
    try {
      const result = await processApprovedImportJob(candidate.id, { retryDelayMs: options.retryDelayMs, shouldStop: options.shouldStop });
      handled++;
      options.onResult?.(result);
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error && typeof error.code === "string" ? error.code : "WORKER_JOB_FAILED";
      options.onSkip?.(candidate.id, code);
    }
  }
  return handled;
}
