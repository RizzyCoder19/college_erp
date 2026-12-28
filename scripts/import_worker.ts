import { randomUUID } from "node:crypto";
import prisma from "../src/lib/db";
import { processImportWorkerPass, readImportWorkerHealth } from "../src/lib/services/importWorkerCoordinator";

const workerProcessId = randomUUID();
const mode = process.argv.includes("--health") ? "health" : process.argv.includes("--once") ? "once" : "continuous";
const pollMs = Number(process.env.CAMPUSOS_IMPORT_WORKER_POLL_MS ?? "2000");
const retryDelayMs = Number(process.env.CAMPUSOS_IMPORT_WORKER_RETRY_DELAY_MS ?? "5000");

function log(event: string, extra: Record<string, unknown> = {}) {
  process.stdout.write(JSON.stringify({ timestamp: new Date().toISOString(), component: "campusos-import-worker", workerProcessId, event, ...extra }) + "\n");
}
function boundedInteger(value: number, min: number, max: number) { return Number.isSafeInteger(value) && value >= min && value <= max; }

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL_MUST_BE_SET_FOR_WORKER_PROCESS");
  if (!boundedInteger(pollMs, 500, 60_000) || !boundedInteger(retryDelayMs, 1_000, 300_000)) throw new Error("WORKER_INTERVAL_CONFIGURATION_INVALID");
  let stopping = false;
  let wakeSleep: (() => void) | null = null;
  const requestStop = (signal: "SIGINT" | "SIGTERM") => {
    stopping = true;
    wakeSleep?.();
    log("shutdown-requested", { signal });
  };
  process.once("SIGINT", () => requestStop("SIGINT"));
  process.once("SIGTERM", () => requestStop("SIGTERM"));

  if (mode === "health") {
    log("health", await readImportWorkerHealth());
    return;
  }

  log("started", { mode, pollMs, rssBytes: process.memoryUsage().rss });
  do {
    const startedAt = Date.now();
    const handled = await processImportWorkerPass({
      retryDelayMs,
      shouldStop: () => stopping,
      onResult: (result) => log("job-finished", { jobId: result.jobId, status: result.status, processedRows: result.processedRows, insertedRows: result.insertedRows, skippedRows: result.duplicateRows, rejectedRows: result.rejectedRows, conflictRows: result.conflictRows, rssBytes: process.memoryUsage().rss }),
      onSkip: (jobId, errorCode) => log("job-not-claimed", { jobId, errorCode }),
    });
    log("poll-complete", { handled, durationMs: Date.now() - startedAt, rssBytes: process.memoryUsage().rss, health: await readImportWorkerHealth() });
    if (mode === "once" || stopping) break;
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, pollMs);
      wakeSleep = () => { clearTimeout(timer); resolve(); };
    });
    wakeSleep = null;
  } while (!stopping);
  log("stopped");
}

main().catch((error) => {
  const code = error && typeof error === "object" && "message" in error && typeof error.message === "string" && /^[A-Z0-9_]{1,80}$/.test(error.message) ? error.message : "WORKER_START_FAILED";
  process.stderr.write(JSON.stringify({ timestamp: new Date().toISOString(), component: "campusos-import-worker", workerProcessId, event: "fatal", errorCode: code }) + "\n");
  process.exitCode = 1;
}).finally(async () => {
  await prisma.$disconnect();
});
