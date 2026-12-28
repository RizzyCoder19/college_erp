import { Prisma } from "@prisma/client";
import prisma from "@/lib/db";
import { authorizeImportJobAction } from "@/lib/services/importAuthorizationService";
import { findImportJob } from "@/lib/services/importJobLifecycle";

const BATCH_SIZE = 100;
const ERROR_STATUSES = ["REJECTED", "CONFLICT", "FAILED_RETRYABLE", "FAILED_FINAL"];
type StoredOutcome = { rowNumber: number; status: string; errorCode: string | null; fieldPath: string | null; safeMessage: string | null };
type SafeIssue = { field?: string; code?: string; message?: string };

function csvCell(value: string | number): string {
  let text = String(value);
  if (/^[\u0000-\u0020]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function errorsFor(row: StoredOutcome): SafeIssue[] {
  if (row.safeMessage) {
    try {
      const parsed: unknown = JSON.parse(row.safeMessage);
      if (Array.isArray(parsed)) return parsed.filter((item): item is SafeIssue => !!item && typeof item === "object");
    } catch { /* Use the persisted safe code and field below. */ }
  }
  return [{ field: row.fieldPath ?? "", code: row.errorCode ?? row.status, message: "See the persisted row outcome and correct this row before retrying." }];
}

/** Authorizes once, then streams bounded database pages directly to the HTTP response. */
export async function createImportIssueCsvStream(actorId: string, jobId: string): Promise<ReadableStream<Uint8Array>> {
  const job = await findImportJob(jobId);
  await authorizeImportJobAction(actorId, job, "VIEW");
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      void (async () => {
        try {
          controller.enqueue(encoder.encode("rowNumber,status,field,code,message\r\n"));
          let cursor = 0;
          while (true) {
            const rows = await prisma.$queryRaw<StoredOutcome[]>(Prisma.sql`
              SELECT "rowNumber","status","errorCode","fieldPath","safeMessage"
              FROM "ImportRowOutcome"
              WHERE "jobId"=${jobId} AND "status" IN (${Prisma.join(ERROR_STATUSES)}) AND "rowNumber">${cursor}
              ORDER BY "rowNumber" LIMIT ${BATCH_SIZE}
            `);
            if (!rows.length) break;
            const lines: string[] = [];
            for (const row of rows) {
              for (const issue of errorsFor(row)) {
                lines.push([
                  csvCell(row.rowNumber),
                  csvCell(row.status),
                  csvCell(issue.field ?? row.fieldPath ?? ""),
                  csvCell(issue.code ?? row.errorCode ?? row.status),
                  csvCell(issue.message ?? ""),
                ].join(","));
              }
            }
            if (lines.length) controller.enqueue(encoder.encode(lines.join("\r\n") + "\r\n"));
            cursor = rows[rows.length - 1].rowNumber;
          }
          controller.close();
        } catch {
          controller.error(new Error("IMPORT_ERROR_EXPORT_FAILED"));
        }
      })();
    },
  });
}
