import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import prisma from "../src/lib/db";
import { ImportWorkerOwnership } from "../src/lib/services/importWorkerOwnership";

const dbPath = process.env.G193_TEST_DATABASE_PATH;
const label = process.env.G193_WORKER_LABEL;
const gateDir = process.env.G193_WORKER_GATE_DIR;
if (!dbPath || !label || !gateDir || process.env.APP_ENV !== "test" || process.env.NODE_ENV === "production") throw new Error("Missing isolated worker-test environment.");
const testDbPath: string = dbPath;
const workerLabel: string = label;
const workerGateDir: string = gateDir;
const resolvedDb = fs.realpathSync(testDbPath);
if (path.basename(resolvedDb) !== "g193_fixture.db" || !path.basename(path.dirname(resolvedDb)).startsWith("campusos-g193-")) throw new Error("Worker process database path is not an approved disposable fixture.");

const worker = new ImportWorkerOwnership();
let lease: Awaited<ReturnType<ImportWorkerOwnership["claimJob"]>> = null;
let destinationWriteRan = false;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function handle(message: Record<string, unknown>) {
  if (message.action === "claim-at-gate") {
    const gatePath = String(message.gatePath);
    const readyPath = path.join(workerGateDir, `${workerLabel}.ready`);
    fs.writeFileSync(readyPath, String(process.pid), { flag: "wx" });
    const deadline = Date.now() + 15_000;
    while (!fs.existsSync(gatePath)) {
      if (Date.now() > deadline) throw new Error("Claim barrier timed out.");
      await pause(5);
    }
    lease = await worker.claimJob(String(message.jobId), new Date(Number(message.now)), Number(message.leaseDurationMs));
    return { action: message.action, pid: process.pid, workerId: worker.workerId, lease };
  }
  if (message.action === "reclaim") {
    lease = await worker.claimJob(String(message.jobId), new Date(Number(message.now)), Number(message.leaseDurationMs));
    return { action: message.action, pid: process.pid, workerId: worker.workerId, lease };
  }
  if (message.action === "commit") {
    if (!lease) throw new Error("This process does not hold a claim.");
    destinationWriteRan = false;
    const result = await worker.commitChunk({
      lease,
      chunkNumber: 1,
      firstRowNumber: 1,
      lastRowNumber: 1,
      now: new Date(Number(message.now)),
      outcomes: [{ rowNumber: 1, status: "COMMITTED", targetEntityType: "Student", targetEntityId: String(message.studentId) }],
      applyDestinationWrites: async (tx) => {
        destinationWriteRan = true;
        const student = await tx.student.create({
          data: { id: String(message.studentId), prn: String(message.prn), rollNumber: String(message.prn), fullName: "G.19.3 separate-process synthetic", email: String(message.email), phone: "9000000913", dob: new Date("2001-01-01T00:00:00.000Z") },
        });
        await tx.enrolment.create({
          data: { studentId: student.id, academicYearId: String(message.academicYearId), programmeId: String(message.programmeId), semesterId: String(message.semesterId), divisionId: String(message.divisionId), status: "ENROLLED" },
        });
      },
    });
    return { action: message.action, ok: true, pid: process.pid, destinationWriteRan, job: { id: result.job.id, status: result.job.status, nextRowNumber: result.job.nextRowNumber, processedRows: result.job.processedRows, insertedRows: result.job.insertedRows }, chunk: { status: result.chunk.status, ownershipVersion: result.chunk.ownershipVersion }, outcome: { status: result.outcomes[0]?.status, rowNumber: result.outcomes[0]?.rowNumber } };
  }
  if (message.action === "finish") {
    if (!lease) throw new Error("This process does not hold a claim.");
    const job = await worker.finish(lease, new Date(Number(message.now)));
    return { action: message.action, pid: process.pid, status: job.status, nextRowNumber: job.nextRowNumber };
  }
  if (message.action === "shutdown") return { action: "shutdown", pid: process.pid };
  throw new Error("Unknown worker command.");
}

const input = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
input.on("line", (line) => {
  void (async () => {
    try {
      const result = await handle(JSON.parse(line) as Record<string, unknown>);
      process.stdout.write(`${JSON.stringify({ ok: true, result })}\n`);
      if (result.action === "shutdown") input.close();
    } catch (error) {
      process.stdout.write(`${JSON.stringify({ ok: false, name: error instanceof Error ? error.name : "Error", code: typeof error === "object" && error && "code" in error ? String(error.code) : null, message: error instanceof Error ? error.message : String(error), pid: process.pid, destinationWriteRan })}\n`);
    }
  })();
});
input.on("close", () => { void prisma.$disconnect(); });
