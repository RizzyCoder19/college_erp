import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import prisma from "../src/lib/db";
import { approveImportJob, beginImportValidation, completeImportPreview, createImportJob, markImportUploaded, queueApprovedImportJob } from "../src/lib/services/importJobLifecycle";

const target = process.env.G193_TEST_DATABASE_PATH;
assert.ok(target && process.env.APP_ENV === "test" && process.env.NODE_ENV !== "production");
const dbPath = fs.realpathSync(target);
const testDir = path.dirname(dbPath);
assert.equal(path.basename(dbPath), "g193_fixture.db");
assert.match(path.basename(testDir), /^campusos-g193-[a-f0-9]{32}$/);
const gateDir = testDir;
const gatePath = path.join(gateDir, `g193-r1-gate-${randomUUID()}`);
const labels = ["worker-a", "worker-b"];
const processes = new Map<string, ReturnType<typeof spawn>>();
const responseQueues = new Map<string, Array<(value: Record<string, unknown>) => void>>();
const stderrByLabel = new Map<string, string>();
const tsxCli = path.join(process.cwd(), "node_modules/tsx/dist/cli.mjs");
const childScript = path.join(process.cwd(), "tests/g19_3_worker_process_child.ts");

function startWorker(label: string) {
  const child = spawn(process.execPath, [tsxCli, childScript], {
    cwd: process.cwd(),
    env: { ...process.env, G193_WORKER_LABEL: label, G193_WORKER_GATE_DIR: gateDir },
    stdio: ["pipe", "pipe", "pipe"],
  });
  processes.set(label, child);
  responseQueues.set(label, []);
  let buffered = "";
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (chunk: string) => {
    buffered += chunk;
    for (;;) {
      const newline = buffered.indexOf("\n");
      if (newline < 0) break;
      const line = buffered.slice(0, newline);
      buffered = buffered.slice(newline + 1);
      const waiter = responseQueues.get(label)?.shift();
      if (!waiter) { child.kill(); throw new Error(`Unexpected worker output: ${line}`); }
      waiter(JSON.parse(line) as Record<string, unknown>);
    }
  });
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk: string) => stderrByLabel.set(label, `${stderrByLabel.get(label) ?? ""}${chunk}`));
  child.on("exit", (code, signal) => {
    const waiting = responseQueues.get(label) ?? [];
    while (waiting.length) waiting.shift()!({ ok: false, code: "WORKER_EXIT", message: `code=${code} signal=${signal}; ${stderrByLabel.get(label) ?? ""}` });
  });
  return child;
}

function send(label: string, command: Record<string, unknown>): Promise<Record<string, unknown>> {
  const child = processes.get(label);
  const input = child?.stdin;
  assert.ok(input?.writable);
  if (!input) throw new Error(`Worker ${label} has no stdin stream.`);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${label} response to ${String(command.action)}.`)), 20_000);
    responseQueues.get(label)!.push((value) => { clearTimeout(timer); resolve(value); });
    input.write(`${JSON.stringify(command)}\n`);
  });
}

async function waitForReadyFiles() {
  const deadline = Date.now() + 20_000;
  while (!labels.every((label) => fs.existsSync(path.join(gateDir, `${label}.ready`)))) {
    if (Date.now() > deadline) throw new Error("Separate worker processes did not reach the claim barrier.");
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

async function main() {
  const connected = await prisma.$queryRaw<Array<{ file: string }>>`PRAGMA database_list`;
  assert.equal(fs.realpathSync(connected.find((row) => row.file)?.file ?? ""), dbPath);
  const adminId = `g193-r1-admin-${randomUUID()}`;
  const tag = randomUUID().replaceAll("-", "").slice(0, 12);
  await prisma.userAccount.create({ data: { id: adminId, email: `${tag}@g193.example.test`, passwordHash: "synthetic-test-hash", salt: "synthetic-test-salt", fullName: "G.19.3 R1 Process Synthetic Admin", role: "SYSTEM_ADMIN" } });
  const job = await createImportJob({ actorId: adminId, entityType: "STUDENT", sourceFileName: "separate-process.csv", idempotencyKey: `g193r1_${randomUUID().replaceAll("-", "")}` });
  await markImportUploaded({ actorId: adminId, jobId: job.id, sourceStorageKey: `g193r1_${randomUUID().replaceAll("-", "")}`, fileSha256: "a".repeat(64), fileByteLength: 64 });
  await beginImportValidation(adminId, job.id);
  const preview = await completeImportPreview({ actorId: adminId, jobId: job.id, mappingJson: JSON.stringify({ PRN: "prn" }), validatorVersion: "g19.3-r1-v1", counts: { totalRows: 1, readyRows: 1, rejectedRows: 0, duplicateRows: 0, conflictRows: 0 } });
  await approveImportJob({ actorId: adminId, jobId: job.id, expectedPreviewFingerprint: preview.previewFingerprint! });
  await queueApprovedImportJob(adminId, job.id);

  const academicYear = await prisma.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "AcademicYear" WHERE "isCurrent"=TRUE AND "status"='ACTIVE' LIMIT 1`;
  const programme = await prisma.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "Programme" WHERE "code"='BSCIT' LIMIT 1`;
  assert.ok(academicYear[0] && programme[0], "The earlier isolated fixture must contain the synthetic current year and BSCIT programme.");
  const semester = await prisma.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "Semester" WHERE "programmeId"=${programme[0].id} AND "semesterNumber"=1 LIMIT 1`;
  assert.ok(semester[0]);
  const division = await prisma.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "Division" WHERE "semesterId"=${semester[0].id} LIMIT 1`;
  assert.ok(division[0]);

  for (const label of labels) startWorker(label);
  const base = Date.now();
  const pendingClaims = labels.map((label) => send(label, { action: "claim-at-gate", jobId: job.id, gatePath, now: base, leaseDurationMs: 1_000 }));
  await waitForReadyFiles();
  fs.writeFileSync(gatePath, "release", { flag: "wx" });
  const initialResults = await Promise.all(pendingClaims);
  const claims = initialResults.map((x) => x.ok
    ? x.result as { pid: number; workerId: string; lease: { fencingToken: number; workerId: string } | null }
    : { pid: Number(x.pid), workerId: "", lease: null });
  assert.notEqual(claims[0].pid, claims[1].pid, "Workers must be distinct OS processes.");
  assert.equal(claims.filter((item) => item.lease !== null).length, 1, "Exactly one separate process may claim the queued job.");
  const winnerIndex = claims.findIndex((item) => item.lease !== null);
  const loserIndex = 1 - winnerIndex;
  const winnerLabel = labels[winnerIndex];
  const loserLabel = labels[loserIndex];
  const winnerLease = claims[winnerIndex].lease!;

  const reclaimResponse = await send(loserLabel, { action: "reclaim", jobId: job.id, now: base + 1_001, leaseDurationMs: 1_000 });
  assert.equal(reclaimResponse.ok, true, JSON.stringify(reclaimResponse));
  const reclaim = reclaimResponse.result as { lease: { fencingToken: number; workerId: string } | null };
  assert.ok(reclaim.lease);
  assert.ok(reclaim.lease.fencingToken > winnerLease.fencingToken);

  const stale = await send(winnerLabel, { action: "commit", now: base + 1_002, studentId: `g193-r1-stale-${tag}`, prn: `G193R1S-${tag}`, email: `stale-${tag}@g193.example.test` });
  assert.equal(stale.ok, false);
  assert.equal(stale.code, "STALE_WORKER_FENCE");
  assert.equal(stale.destinationWriteRan, false);

  const fresh = await send(loserLabel, {
    action: "commit", now: base + 1_003, studentId: `g193-r1-commit-${tag}`, prn: `G193R1C-${tag}`, email: `commit-${tag}@g193.example.test`,
    academicYearId: academicYear[0].id, programmeId: programme[0].id, semesterId: semester[0].id, divisionId: division[0].id,
  });
  assert.equal(fresh.ok, true, JSON.stringify(fresh));
  const commit = fresh.result as { pid: number; destinationWriteRan: boolean; job: { nextRowNumber: number; processedRows: number; insertedRows: number }; chunk: { status: string; ownershipVersion: number }; outcome: { status: string; rowNumber: number } };
  assert.equal(commit.pid, claims[loserIndex].pid);
  assert.equal(commit.destinationWriteRan, true);
  assert.equal(commit.job.nextRowNumber, 2);
  assert.equal(commit.job.processedRows, 1);
  assert.equal(commit.job.insertedRows, 1);
  assert.equal(commit.chunk.status, "COMMITTED");
  assert.equal(commit.chunk.ownershipVersion, reclaim.lease.fencingToken);
  assert.equal(commit.outcome.status, "COMMITTED");
  assert.equal(commit.outcome.rowNumber, 1);

  const finished = await send(loserLabel, { action: "finish", now: base + 1_004 });
  assert.equal(finished.ok, true, JSON.stringify(finished));
  assert.equal((finished.result as { status: string }).status, "COMPLETED");
  const persisted = await prisma.$queryRaw<Array<{ status: string; nextRowNumber: number; processedRows: number; insertedRows: number }>>`SELECT "status","nextRowNumber","processedRows","insertedRows" FROM "ImportJob" WHERE "id"=${job.id}`;
  assert.deepEqual(persisted[0], { status: "COMPLETED", nextRowNumber: 2, processedRows: 1, insertedRows: 1 });
  const chunks = await prisma.$queryRaw<Array<{ status: string; ownershipVersion: number }>>`SELECT "status","ownershipVersion" FROM "ImportChunk" WHERE "jobId"=${job.id} AND "chunkNumber"=1`;
  assert.deepEqual(chunks[0], { status: "COMMITTED", ownershipVersion: reclaim.lease.fencingToken });
  const outcomes = await prisma.$queryRaw<Array<{ status: string; rowNumber: number }>>`SELECT "status","rowNumber" FROM "ImportRowOutcome" WHERE "jobId"=${job.id}`;
  assert.deepEqual(outcomes, [{ status: "COMMITTED", rowNumber: 1 }]);
  assert.equal(await prisma.student.count({ where: { id: `g193-r1-commit-${tag}` } }), 1);
  assert.equal(await prisma.student.count({ where: { id: `g193-r1-stale-${tag}` } }), 0);
  const integrity = await prisma.$queryRaw<Array<{ integrity_check: string }>>`PRAGMA integrity_check`;
  assert.equal(integrity[0]?.integrity_check, "ok");
  const fk = await prisma.$queryRaw<Array<Record<string, unknown>>>`PRAGMA foreign_key_check`;
  assert.equal(fk.length, 0);
  console.log(`[PASS] separate-process ownership/fencing: pids=${claims[0].pid},${claims[1].pid}; claims=1; reclaimFence=${reclaim.lease.fencingToken}; staleCommit=DENIED; newCommit=COMMITTED; integrity=ok; foreignKeys=0`);
}

async function run() {
  try {
    await main();
  } finally {
    for (const [label, child] of processes) {
      const input = child.stdin;
      if (input?.writable) {
        try { await send(label, { action: "shutdown" }); } catch { /* only our disposable test worker process */ }
        input.end();
      }
    }
    await prisma.$disconnect();
  }
}
void run().catch((error: unknown) => { console.error(error instanceof Error ? `${error.name}: ${error.message}` : String(error)); process.exitCode = 1; });
