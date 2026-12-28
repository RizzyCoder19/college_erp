import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { NextRequest } from "next/server";
import prisma from "../src/lib/db";
import { SESSION_COOKIE_NAME, createSession } from "../src/lib/auth/session";
import { createImportJob, approveImportJob, findImportJob, queueApprovedImportJob, requestImportCancellation } from "../src/lib/services/importJobLifecycle";
import { validateImportMapping } from "../src/lib/services/importPreviewService";
import { stageImportCsv } from "../src/lib/services/privateImportFileStaging";
import { processApprovedImportJob } from "../src/lib/services/importProcessingService";
import { ImportWorkerOwnership } from "../src/lib/services/importWorkerOwnership";
import { GET as exportErrorsGET } from "../src/app/api/imports/[jobId]/errors/route";

async function main() {
  const dbPath = process.env.G198_TEST_DATABASE_PATH;
  assert.ok(dbPath && process.env.APP_ENV === "test");
  const connected = (await prisma.$queryRaw<Array<{ file: string }>>`PRAGMA database_list`).find((row) => row.file)?.file;
  assert.ok(connected);
  assert.equal(fs.realpathSync(connected), fs.realpathSync(dbPath));
  assert.ok(!path.resolve(connected).toLowerCase().endsWith("prisma\\dev.db"));
  assert.equal((await prisma.$queryRaw<Array<{ integrity_check: string }>>`PRAGMA integrity_check`)[0]?.integrity_check, "ok");

  const uid = (prefix: string) => `g198_${prefix}_${crypto.randomUUID().replaceAll("-", "")}`;
  const adminId = uid("admin");
  const facultyId = uid("faculty");
  await prisma.userAccount.create({ data: { id: adminId, email: `${adminId}@example.test`, passwordHash: "synthetic-unused", salt: "synthetic", fullName: "Synthetic G198 Administrator", role: "SYSTEM_ADMIN" } });
  await prisma.userAccount.create({ data: { id: facultyId, email: `${facultyId}@example.test`, passwordHash: "synthetic-unused", salt: "synthetic", fullName: "Synthetic G198 Faculty", role: "FACULTY_MEMBER" } });
  const yearId = uid("year"), departmentId = uid("department"), programmeId = uid("programme"), semesterId = uid("semester"), divisionId = uid("division");
  await prisma.academicYear.create({ data: { id: yearId, code: "G198-AY", name: "Synthetic G198 Year", startDate: new Date("2026-01-01Z"), endDate: new Date("2026-12-31Z"), isCurrent: true, status: "ACTIVE" } });
  await prisma.department.create({ data: { id: departmentId, code: "G198IT", name: "Synthetic G198 Department" } });
  await prisma.programme.create({ data: { id: programmeId, code: "BSCIT", name: "Synthetic G198 IT", degreeLevel: "UNDERGRADUATE", departmentId } });
  await prisma.semester.create({ data: { id: semesterId, programmeId, semesterNumber: 1, termType: "ODD" } });
  await prisma.division.create({ data: { id: divisionId, semesterId, name: "A" } });

  const studentHeader = "PRN,Roll,Name,Email,Phone,Programme,Year,Semester,Division";
  const studentMap = { prn: "PRN", rollNumber: "Roll", fullName: "Name", email: "Email", phone: "Phone", programmeCode: "Programme", academicYearCode: "Year", semesterNumber: "Semester", divisionName: "Division" };
  const studentRow = (n: number, prn = `G198-P-${n}`) => `${prn},G198-R-${prn},Synthetic Student ${prn},g198-${prn.toLowerCase()}@example.test,+91-9876543210,BSCIT,G198-AY,1,A`;
  const facultyMap = { employeeId: "Employee ID", fullName: "Name", email: "Email", phone: "Phone", departmentCode: "Department", designation: "Designation", category: "Category" };
  const stageRoot = process.env.CAMPUSOS_IMPORT_STORAGE_DIR!;
  const workerScript = path.resolve("scripts/import_worker.ts");
  const tsxCli = path.resolve("node_modules/tsx/dist/cli.mjs");
  const spawnWorker = (mode = "--once") => new Promise<{ code: number | null; stdout: string; stderr: string }>((resolve, reject) => {
    const child = spawn(process.execPath, [tsxCli, workerScript, mode], { cwd: process.cwd(), env: process.env, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = ""; let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (data: string) => { stdout += data; });
    child.stderr.setEncoding("utf8").on("data", (data: string) => { stderr += data; });
    child.once("error", reject);
    child.once("close", (code) => resolve({ code, stdout, stderr }));
  });
  async function stage(entityType: "STUDENT" | "FACULTY", csv: string, chunkSize = 100) {
    const created = await createImportJob({ actorId: adminId, entityType, sourceFileName: `synthetic-${entityType.toLowerCase()}.csv`, idempotencyKey: uid("idem"), chunkSize });
    await stageImportCsv({ actorId: adminId, jobId: created.id, fileName: `synthetic-${entityType.toLowerCase()}.csv`, contentType: "text/csv", body: new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(new TextEncoder().encode(csv)); controller.close(); } }) });
    return created.id;
  }
  async function validate(jobId: string, entityType: "STUDENT" | "FACULTY", mapping: Record<string, string>) {
    const preview = await validateImportMapping(adminId, jobId, mapping);
    const saved = await findImportJob(jobId);
    assert.equal(saved.totalRows, preview.counts.totalRows);
    assert.equal(saved.readyRows, preview.counts.readyRows);
    if (entityType === "STUDENT") assert.equal(saved.validationRejectedRows, preview.counts.rejectedRows);
    await approveImportJob({ actorId: adminId, jobId, expectedPreviewFingerprint: preview.previewFingerprint! });
    await queueApprovedImportJob(adminId, jobId);
    return preview;
  }
  const jobs: string[] = [];
  try {
    // Two genuinely separate worker processes compete for a >500-row Student job.
    const largeCsvRows = Array.from({ length: 500 }, (_, index) => studentRow(index + 1));
    largeCsvRows.push(studentRow(501, "G198-P-1")); // exact in-file duplicate: skipped, not inserted twice
    const largeJob = await stage("STUDENT", `${studentHeader}\n${largeCsvRows.join("\n")}\n`);
    jobs.push(largeJob);
    const largePreview = await validate(largeJob, "STUDENT", studentMap);
    assert.equal(largePreview.counts.totalRows, 501);
    assert.equal(largePreview.counts.readyRows, 500);
    assert.equal(largePreview.counts.duplicateRows, 1);
    const competeStarted = Date.now();
    const competing = await Promise.all([spawnWorker(), spawnWorker()]);
    assert.ok(competing.every((result) => result.code === 0), competing.map((result) => result.stderr).join("\n"));
    const workerLogs = competing.flatMap((result) => result.stdout.split(/\r?\n/).filter(Boolean).flatMap((line) => { try { return [JSON.parse(line) as { rssBytes?: number }]; } catch { return []; } }));
    const sampledPeakWorkerRssBytes = Math.max(0, ...workerLogs.map((line) => line.rssBytes ?? 0));
    assert.ok(sampledPeakWorkerRssBytes > 0);
    const large = await findImportJob(largeJob);
    assert.equal(large.status, "COMPLETED");
    assert.equal(large.processedRows, 501);
    assert.equal(large.insertedRows, 500);
    assert.equal(large.duplicateRows, 1);
    assert.equal(large.readyRows, 500);
    assert.equal(large.validationDuplicateRows, 1);
    assert.equal(await prisma.student.count({ where: { prn: { startsWith: "G198-P-" } } }), 500);
    const largeChunks = await prisma.importChunk.count({ where: { jobId: largeJob, status: "COMMITTED" } });
    assert.equal(largeChunks, 6);
    const largeElapsedMs = Date.now() - competeStarted;

    // Faculty record is processed by the same separate worker executable.
    const facultyJob = await stage("FACULTY", "Employee ID,Name,Email,Phone,Department,Designation,Category\nG198-F1,Synthetic Faculty,g198-f1@example.test,+91-9876543211,G198IT,Lecturer,TEACHING\n");
    jobs.push(facultyJob);
    await validate(facultyJob, "FACULTY", facultyMap);
    const facultyRun = await spawnWorker();
    assert.equal(facultyRun.code, 0, facultyRun.stderr);
    assert.equal((await findImportJob(facultyJob)).status, "COMPLETED");
    assert.equal((await prisma.staff.count({ where: { employeeId: "G198-F1" } })), 1);

    // Validation and execution totals stay separate through completion.
    const mixedJob = await stage("STUDENT", `${studentHeader}\n${studentRow(800)}\nG198-BAD,G198-BAD,Synthetic Invalid,g198-bad@example.test,+91-9876543210,NO-SUCH-PROGRAMME,NO-SUCH-YEAR,1,A\n`);
    jobs.push(mixedJob);
    const mixedPreview = await validate(mixedJob, "STUDENT", studentMap);
    assert.equal(mixedPreview.counts.readyRows, 1);
    assert.equal(mixedPreview.counts.rejectedRows, 1);
    const mixedRun = await spawnWorker();
    assert.equal(mixedRun.code, 0, mixedRun.stderr);
    const mixed = await findImportJob(mixedJob);
    assert.equal(mixed.status, "COMPLETED_WITH_ERRORS");
    assert.equal(mixed.readyRows, 1);
    assert.equal(mixed.validationRejectedRows, 1);
    assert.equal(mixed.processedRows, 2);
    assert.equal(mixed.insertedRows, 1);
    assert.equal(mixed.rejectedRows, 1);
    assert.equal(mixed.totalRows - mixed.processedRows, 0);

    // No-ready previews cannot be approved. The authorized error export streams every failure in batches.
    const invalidRows = Array.from({ length: 501 }, (_, index) => `G198-X-${index},G198-XR-${index},Synthetic Invalid ${index},g198-x-${index}@example.test,+91-9876543210,NO-PROGRAMME,NO-YEAR,1,A`);
    const invalidJob = await stage("STUDENT", `${studentHeader}\n${invalidRows.join("\n")}\n`);
    jobs.push(invalidJob);
    const invalidPreview = await validateImportMapping(adminId, invalidJob, studentMap);
    assert.equal(invalidPreview.counts.readyRows, 0);
    assert.equal(invalidPreview.counts.rejectedRows, 501);
    await assert.rejects(approveImportJob({ actorId: adminId, jobId: invalidJob, expectedPreviewFingerprint: invalidPreview.previewFingerprint! }), (error: unknown) => !!error && typeof error === "object" && "code" in error && error.code === "IMPORT_NO_READY_ROWS");
    const adminSession = await createSession(adminId);
    const facultySession = await createSession(facultyId);
    const makeRequest = (token: string) => new NextRequest(new URL(`/api/imports/${invalidJob}/errors`, "http://localhost"), { headers: { cookie: `${SESSION_COOKIE_NAME}=${token}` } });
    const deniedExport = await exportErrorsGET(makeRequest(facultySession.token), { params: Promise.resolve({ jobId: invalidJob }) });
    assert.equal(deniedExport.status, 403);
    const exportResponse = await exportErrorsGET(makeRequest(adminSession.token), { params: Promise.resolve({ jobId: invalidJob }) });
    assert.equal(exportResponse.status, 200);
    assert.match(exportResponse.headers.get("content-type") ?? "", /text\/csv/);
    const exported = await exportResponse.text();
    assert.equal(exported.trimEnd().split(/\r?\n/).length, 1003, "header plus two validation errors for all 501 source rows");
    assert.match(exported, /"501","REJECTED","programmeCode","UNKNOWN_PROGRAMME"/);

    // A graceful stop yields after one durable chunk; a new worker process resumes without duplicating rows.
    const recoveryRows = Array.from({ length: 201 }, (_, index) => studentRow(1000 + index, `G198-REC-${index}`));
    const recoveryJob = await stage("STUDENT", `${studentHeader}\n${recoveryRows.join("\n")}\n`);
    jobs.push(recoveryJob);
    await validate(recoveryJob, "STUDENT", studentMap);
    let stopChecks = 0;
    const yielded = await processApprovedImportJob(recoveryJob, { retryDelayMs: 1_000, shouldStop: () => ++stopChecks >= 1 });
    assert.equal(yielded.status, "RETRY_WAIT");
    let recovered = await findImportJob(recoveryJob);
    assert.equal(recovered.processedRows, 100);
    assert.equal(recovered.insertedRows, 100);
    await prisma.$executeRaw`UPDATE "ImportJob" SET "retryAfter"=${new Date(Date.now() - 1000)} WHERE "id"=${recoveryJob}`;
    const resumedRun = await spawnWorker();
    assert.equal(resumedRun.code, 0, resumedRun.stderr);
    recovered = await findImportJob(recoveryJob);
    assert.equal(recovered.status, "COMPLETED");
    assert.equal(recovered.processedRows, 201);
    assert.equal(recovered.insertedRows, 201);
    assert.equal(await prisma.student.count({ where: { prn: { startsWith: "G198-REC-" } } }), 201);

    // Simulate a crashed process with an expired durable lease; a new process reclaims and finishes it.
    const expiredJob = await stage("STUDENT", `${studentHeader}\n${studentRow(2000, "G198-EXP-1")}\n`);
    jobs.push(expiredJob);
    await validate(expiredJob, "STUDENT", studentMap);
    const crashedWorker = new ImportWorkerOwnership();
    const oldLease = await crashedWorker.claimJob(expiredJob);
    assert.ok(oldLease);
    await prisma.$executeRaw`UPDATE "ImportJob" SET "leaseExpiresAt"=${new Date(Date.now() - 1000)} WHERE "id"=${expiredJob}`;
    const reclaimedRun = await spawnWorker();
    assert.equal(reclaimedRun.code, 0, reclaimedRun.stderr);
    const expired = await findImportJob(expiredJob);
    assert.equal(expired.status, "COMPLETED");
    assert.equal(expired.ownershipVersion, oldLease!.fencingToken + 1);
    assert.equal(await prisma.student.count({ where: { prn: "G198-EXP-1" } }), 1);

    // Queued cancellation is durable and excludes the job from worker discovery.
    const cancelJob = await stage("STUDENT", `${studentHeader}\n${studentRow(3000, "G198-CAN-1")}\n`);
    jobs.push(cancelJob);
    await validate(cancelJob, "STUDENT", studentMap);
    await requestImportCancellation(adminId, cancelJob);
    const cancelRun = await spawnWorker();
    assert.equal(cancelRun.code, 0, cancelRun.stderr);
    assert.equal((await findImportJob(cancelJob)).status, "CANCELLED");
    assert.equal(await prisma.student.count({ where: { prn: "G198-CAN-1" } }), 0);

    const health = await spawnWorker("--health");
    assert.equal(health.code, 0, health.stderr);
    assert.match(health.stdout, /"event":"health"/);
    const integrity = await prisma.$queryRaw<Array<{ integrity_check: string }>>`PRAGMA integrity_check`;
    const foreignKeys = await prisma.$queryRaw<Array<Record<string, unknown>>>`PRAGMA foreign_key_check`;
    assert.equal(integrity[0]?.integrity_check, "ok");
    assert.equal(foreignKeys.length, 0);
    console.log(JSON.stringify({ result: "G19.8 worker acceptance PASS", dbPath, largeStudentRows: 501, largeInserted: large.insertedRows, largeSkipped: large.duplicateRows, largeChunks, competingWorkerProcesses: 2, largeElapsedMs, sampledPeakWorkerRssBytes, facultyInserted: 1, mixedRows: { total: mixed.totalRows, ready: mixed.readyRows, validationRejected: mixed.validationRejectedRows, processed: mixed.processedRows, inserted: mixed.insertedRows, executionRejected: mixed.rejectedRows }, completeErrorExportLines: 1002, recoveryInserted: recovered.insertedRows, expiredLeaseReclaimed: true, cancellation: "CANCELLED", integrity: integrity[0]?.integrity_check, foreignKeyViolations: foreignKeys.length, stageRoot }, null, 2));
  } finally {
    // Deliberately keep the disposable fixture and files for evidence; no protected path is involved.
    await prisma.$disconnect();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
