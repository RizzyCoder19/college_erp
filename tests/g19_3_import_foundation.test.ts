import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import prisma from "../src/lib/db";
import { Prisma, PrismaClient } from "@prisma/client";
import { resolveImportAuthority } from "../src/lib/services/importAuthorizationService";
import {
  approveImportJob,
  assertImportJobTransition,
  beginImportValidation,
  completeImportPreview,
  createImportJob,
  finishImportCancellation,
  ImportLifecycleError,
  markImportUploaded,
  queueApprovedImportJob,
  requestImportCancellation,
  requestIndependentImportApproval,
  type ImportJobRecord,
} from "../src/lib/services/importJobLifecycle";
import {
  ImportWorkerOwnership,
  ImportWorkerOwnershipError,
} from "../src/lib/services/importWorkerOwnership";

const target = process.env.G193_TEST_DATABASE_PATH;
assert.ok(target && process.env.APP_ENV === "test" && process.env.NODE_ENV !== "production");
const dbPath = fs.realpathSync(target);
const tempRoot = fs.realpathSync(os.tmpdir());
assert.equal(path.dirname(path.dirname(dbPath)), tempRoot);
assert.match(path.basename(path.dirname(dbPath)), /^campusos-g193-[a-f0-9]{32}$/);
assert.equal(path.basename(dbPath), "g193_fixture.db");
assert.equal(process.env.DATABASE_URL?.replaceAll("\\", "/"), `file:${dbPath.replaceAll("\\", "/")}`);
for (const protectedName of ["dev.db", "isolated_dev.db", "isolated_test.db", "g4_1_academic_disposable.db", "g4_8_integration_runtime.db"]) {
  assert.notEqual(path.resolve(dbPath).toLowerCase(), path.resolve(process.cwd(), "prisma", protectedName).toLowerCase());
}

type CheckResult = { name: string; pass: boolean; detail?: string };
const results: CheckResult[] = [];
async function check(name: string, run: () => Promise<void> | void) {
  try {
    await run();
    results.push({ name, pass: true });
  } catch (error) {
    results.push({ name, pass: false, detail: error instanceof Error ? `${error.name}: ${error.message}` : String(error) });
  }
}

const mappingJson = JSON.stringify({ PRN: "prn", Name: "fullName" });
const sha = (seed: string) => crypto.createHash("sha256").update(seed).digest("hex");
const storageKey = () => `g193_${crypto.randomUUID().replaceAll("-", "")}`;
const idempotencyKey = () => `g193_${crypto.randomUUID().replaceAll("-", "")}`;
const users: Record<string, string> = {};
let academicYearId = "";
let programmeId = "";
let semesterId = "";
let divisionId = "";
let departmentId = "";

async function getJob(id: string): Promise<ImportJobRecord> {
  const rows = await prisma.$queryRaw<ImportJobRecord[]>`SELECT * FROM "ImportJob" WHERE "id"=${id}`;
  assert.ok(rows[0]);
  return rows[0];
}
async function tableCount(table: "ImportJob" | "ImportChunk" | "ImportRowOutcome", jobId?: string): Promise<number> {
  const rows = jobId
    ? await prisma.$queryRaw<Array<{ count: bigint | number }>>`SELECT COUNT(*) AS count FROM ${Prisma.raw(`"${table}"`)} WHERE "jobId"=${jobId}`
    : await prisma.$queryRaw<Array<{ count: bigint | number }>>`SELECT COUNT(*) AS count FROM "ImportJob"`;
  return Number(rows[0]?.count ?? 0);
}

async function createUser(key: string, role: "SYSTEM_ADMIN" | "ACADEMIC_ADMIN" | "FACULTY_MEMBER" | "STUDENT_VIEWER") {
  const id = `g193-user-${key}`;
  users[key] = id;
  await prisma.userAccount.create({
    data: {
      id,
      email: `${key}@g193.example.test`,
      passwordHash: "synthetic-test-hash-not-authenticatable",
      salt: "synthetic-test-salt",
      fullName: `G.19.3 Synthetic ${key}`,
      role,
    },
  });
  return id;
}

async function createJob(actorId: string, entityType: "STUDENT" | "FACULTY" = "STUDENT") {
  return createImportJob({ actorId, entityType, sourceFileName: `../synthetic-${entityType.toLowerCase()}.csv`, idempotencyKey: idempotencyKey() });
}

async function makeQueuedJob(actorId: string, totalRows = 1) {
  const job = await createJob(actorId);
  await markImportUploaded({ actorId, jobId: job.id, sourceStorageKey: storageKey(), fileSha256: sha(job.id), fileByteLength: 512 });
  await beginImportValidation(actorId, job.id);
  const preview = await completeImportPreview({
    actorId,
    jobId: job.id,
    mappingJson,
    validatorVersion: "g19.3-test-v1",
    counts: { totalRows, readyRows: totalRows, rejectedRows: 0, duplicateRows: 0, conflictRows: 0 },
  });
  await approveImportJob({ actorId, jobId: job.id, expectedPreviewFingerprint: preview.previewFingerprint! });
  await queueApprovedImportJob(actorId, job.id);
  return job.id;
}

async function main() {
  const connected = await prisma.$queryRaw<Array<{ file: string }>>`PRAGMA database_list`;
  assert.equal(fs.realpathSync(connected.find((row) => row.file)?.file ?? ""), dbPath);
  const fkState = await prisma.$queryRaw<Array<{ foreign_keys: bigint | number }>>`PRAGMA foreign_keys`;
  assert.equal(Number(fkState[0]?.foreign_keys), 1);

  try {
    await createUser("admin", "SYSTEM_ADMIN");
    await createUser("admin2", "SYSTEM_ADMIN");
    await createUser("hod", "ACADEMIC_ADMIN");
    await createUser("faculty", "FACULTY_MEMBER");
    await createUser("student", "STUDENT_VIEWER");
    academicYearId = "g193-year-2026";
    departmentId = "g193-dept-it";
    programmeId = "g193-programme-it";
    semesterId = "g193-semester-it-1";
    divisionId = "g193-division-it-a";
    await prisma.academicYear.create({ data: { id: academicYearId, code: "G193-26", name: "G.19.3 Synthetic Year", startDate: new Date("2026-01-01T00:00:00Z"), endDate: new Date("2026-12-31T00:00:00Z"), isCurrent: true, status: "ACTIVE" } });
    await prisma.department.create({ data: { id: departmentId, code: "G193IT", name: "G.19.3 Synthetic Department" } });
    await prisma.programme.create({ data: { id: programmeId, code: "BSCIT", name: "Synthetic IT Programme", degreeLevel: "UNDERGRADUATE", departmentId } });
    await prisma.semester.create({ data: { id: semesterId, programmeId, semesterNumber: 1, termType: "ODD" } });
    await prisma.division.create({ data: { id: divisionId, semesterId, name: "G193-A" } });

    await check("prisma-target-and-foreign-keys-verified", async () => {
      const rows = await prisma.$queryRaw<Array<{ file: string }>>`PRAGMA database_list`;
      assert.equal(fs.realpathSync(rows.find((row) => row.file)?.file ?? ""), dbPath);
      const fk = await prisma.$queryRaw<Array<{ foreign_keys: bigint | number }>>`PRAGMA foreign_keys`;
      assert.equal(Number(fk[0]?.foreign_keys), 1);
      assert.equal(await tableCount("ImportJob"), 0);
    });

    await check("role-and-category-authorization", async () => {
      assert.equal((await resolveImportAuthority(users.admin, "STUDENT")).role, "SYSTEM_ADMIN");
      assert.equal((await resolveImportAuthority(users.admin, "FACULTY")).role, "SYSTEM_ADMIN");
      const hodAuthority = await resolveImportAuthority(users.hod, "STUDENT");
      assert.equal(hodAuthority.scope.unrestricted, false);
      assert.ok(hodAuthority.scope.programmeIds.includes(programmeId));
      await assert.rejects(resolveImportAuthority(users.hod, "FACULTY"));
      await assert.rejects(resolveImportAuthority(users.faculty, "STUDENT"));
      await assert.rejects(resolveImportAuthority(users.student, "STUDENT"));
    });

    await check("idempotency-key-reuses-only-same-actor-and-category", async () => {
      const key = idempotencyKey();
      const first = await createImportJob({ actorId: users.admin, entityType: "STUDENT", sourceFileName: "students.csv", idempotencyKey: key });
      const replay = await createImportJob({ actorId: users.admin, entityType: "STUDENT", sourceFileName: "students.csv", idempotencyKey: key });
      assert.equal(first.id, replay.id);
      await assert.rejects(createImportJob({ actorId: users.admin2, entityType: "STUDENT", sourceFileName: "students.csv", idempotencyKey: key }));
      await assert.rejects(createImportJob({ actorId: users.admin, entityType: "FACULTY", sourceFileName: "staff.csv", idempotencyKey: key }));
    });

    await check("file-metadata-is-server-keyed-and-validation-is-explicit", async () => {
      const job = await createJob(users.admin);
      assert.equal(job.sourceFileName.includes("/"), false);
      const uploaded = await markImportUploaded({ actorId: users.admin, jobId: job.id, sourceStorageKey: storageKey(), fileSha256: sha(job.id), fileByteLength: 42 });
      assert.equal(uploaded.status, "UPLOADED");
      await assert.rejects(markImportUploaded({ actorId: users.admin, jobId: job.id, sourceStorageKey: "../../prisma/dev.db", fileSha256: sha(job.id), fileByteLength: 42 }));
      assert.equal((await beginImportValidation(users.admin, job.id)).status, "VALIDATING");
    });

    await check("legal-illegal-and-server-owned-state-transitions", async () => {
      assert.doesNotThrow(() => assertImportJobTransition("UPLOADING", "UPLOADED"));
      assert.throws(() => assertImportJobTransition("UPLOADING", "COMPLETED"));
      assert.throws(() => assertImportJobTransition("QUEUED", "PROCESSING", "USER"));
      assert.doesNotThrow(() => assertImportJobTransition("QUEUED", "PROCESSING", "WORKER"));
      const job = await createJob(users.admin);
      await assert.rejects(queueApprovedImportJob(users.admin, job.id));
      assert.equal((await getJob(job.id)).status, "UPLOADING");
    });

    await check("preview-fingerprint-and-independent-approval", async () => {
      const job = await createJob(users.admin);
      await markImportUploaded({ actorId: users.admin, jobId: job.id, sourceStorageKey: storageKey(), fileSha256: sha(job.id), fileByteLength: 100 });
      await beginImportValidation(users.admin, job.id);
      const preview = await completeImportPreview({ actorId: users.admin, jobId: job.id, mappingJson, validatorVersion: "v1", counts: { totalRows: 2, readyRows: 1, rejectedRows: 1, duplicateRows: 0, conflictRows: 0 } });
      await assert.rejects(approveImportJob({ actorId: users.admin, jobId: job.id, expectedPreviewFingerprint: sha("stale") }));
      assert.equal((await getJob(job.id)).status, "PREVIEW_READY");
      await requestIndependentImportApproval(users.admin, job.id);
      await assert.rejects(approveImportJob({ actorId: users.admin, jobId: job.id, expectedPreviewFingerprint: preview.previewFingerprint! }));
      const approved = await approveImportJob({ actorId: users.admin2, jobId: job.id, expectedPreviewFingerprint: preview.previewFingerprint! });
      assert.equal(approved.status, "APPROVED");
      assert.equal(approved.approvedByUserId, users.admin2);
      assert.equal(approved.approvedFingerprint, preview.previewFingerprint);
      assert.equal((await queueApprovedImportJob(users.admin2, job.id)).status, "QUEUED");
    });

    await check("changed-hod-programme-scope-invalidates-preview-and-approval", async () => {
      const job = await createJob(users.hod);
      await markImportUploaded({ actorId: users.hod, jobId: job.id, sourceStorageKey: storageKey(), fileSha256: sha(job.id), fileByteLength: 100 });
      await beginImportValidation(users.hod, job.id);
      const preview = await completeImportPreview({ actorId: users.hod, jobId: job.id, mappingJson, validatorVersion: "v1", counts: { totalRows: 1, readyRows: 1, rejectedRows: 0, duplicateRows: 0, conflictRows: 0 } });
      await prisma.programme.update({ where: { id: programmeId }, data: { code: "G193-OUTSIDE" } });
      try {
        await assert.rejects(approveImportJob({ actorId: users.hod, jobId: job.id, expectedPreviewFingerprint: preview.previewFingerprint! }), (error: unknown) => error instanceof ImportLifecycleError && error.code === "IMPORT_SCOPE_CHANGED");
        const invalidated = await getJob(job.id);
        assert.equal(invalidated.status, "VALIDATION_FAILED");
        assert.equal(invalidated.previewFingerprint, null);
        assert.equal(invalidated.approvedFingerprint, null);
      } finally {
        await prisma.programme.update({ where: { id: programmeId }, data: { code: "BSCIT" } });
      }
    });

    await check("foreign-keys-checks-and-unique-ledger-keys", async () => {
      await assert.rejects(prisma.$executeRaw`INSERT INTO "ImportJob" ("id","entityType","status","requestedByUserId","sourceFileName","scopeSnapshotJson","idempotencyKey") VALUES ('g193-bad-fk','STUDENT','UPLOADING','missing-user','bad.csv','{}',${idempotencyKey()})`);
      const job = await createJob(users.admin);
      const updatedAt = new Date();
      await prisma.$executeRaw`INSERT INTO "ImportRowOutcome" ("id","jobId","rowNumber","status","updatedAt") VALUES ('g193-row-1',${job.id},1,'REJECTED',${updatedAt})`;
      await assert.rejects(prisma.$executeRaw`INSERT INTO "ImportRowOutcome" ("id","jobId","rowNumber","status","updatedAt") VALUES ('g193-row-2',${job.id},1,'REJECTED',${updatedAt})`);
      await prisma.$executeRaw`INSERT INTO "ImportChunk" ("id","jobId","chunkNumber","firstRowNumber","lastRowNumber","status") VALUES ('g193-chunk-1',${job.id},1,1,1,'FAILED')`;
      await assert.rejects(prisma.$executeRaw`INSERT INTO "ImportChunk" ("id","jobId","chunkNumber","firstRowNumber","lastRowNumber","status") VALUES ('g193-chunk-2',${job.id},1,1,1,'FAILED')`);
      await assert.rejects(prisma.userAccount.delete({ where: { id: users.admin } }));
    });

    await check("database-check-constraints-reject-invalid-status-and-negative-counters", async () => {
      const job = await createJob(users.admin);
      await assert.rejects(prisma.$executeRaw`UPDATE "ImportJob" SET "status" = 'MADE_UP' WHERE "id" = ${job.id}`);
      await assert.rejects(prisma.$executeRaw`UPDATE "ImportJob" SET "totalRows" = -1 WHERE "id" = ${job.id}`);
      const unchanged = await getJob(job.id);
      assert.equal(unchanged.status, "UPLOADING");
      assert.equal(unchanged.totalRows, 0);
    });

    await check("two-independent-workers-cannot-both-claim-one-job", async () => {
      const jobId = await makeQueuedJob(users.admin);
      const secondClient = new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL! } } });
      const firstWorker = new ImportWorkerOwnership();
      const secondWorker = new ImportWorkerOwnership(secondClient);
      try {
        const now = new Date("2026-12-27T10:00:00.000Z");
        const raced = await Promise.allSettled([firstWorker.claimJob(jobId, now, 5_000), secondWorker.claimJob(jobId, now, 5_000)]);
        const successes = raced.filter((item): item is PromiseFulfilledResult<Awaited<ReturnType<ImportWorkerOwnership["claimJob"]>>> => item.status === "fulfilled" && item.value !== null);
        assert.equal(successes.length, 1, JSON.stringify(raced.map((item) => item.status === "rejected" ? String(item.reason) : item.value)));
        const persisted = await getJob(jobId);
        assert.equal(persisted.status, "PROCESSING");
        assert.equal(persisted.ownershipVersion, 1);
        assert.ok(raced.some((item) => item.status === "fulfilled" && item.value === null) || raced.some((item) => item.status === "rejected"));
      } finally {
        await secondClient.$disconnect();
      }
    });

    await check("expired-lease-reclaim-fences-stale-worker-and-atomic-chunk-reconciles", async () => {
      const jobId = await makeQueuedJob(users.admin);
      const workerBClient = new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL! } } });
      const workerA = new ImportWorkerOwnership();
      const workerB = new ImportWorkerOwnership(workerBClient);
      try {
        const start = new Date("2026-12-27T11:00:00.000Z");
        const leaseA = await workerA.claimJob(jobId, start, 2_000);
        assert.ok(leaseA);
        assert.equal(await workerB.claimJob(jobId, new Date(start.getTime() + 1_000), 2_000), null);
        const leaseB = await workerB.claimJob(jobId, new Date(start.getTime() + 2_001), 2_000);
        assert.ok(leaseB);
        assert.ok(leaseB.fencingToken > leaseA.fencingToken);
        assert.equal(await workerA.renewLease(leaseA, new Date(start.getTime() + 2_002), 2_000), false);

        let staleCallbackRan = false;
        await assert.rejects(workerA.commitChunk({
          lease: leaseA, chunkNumber: 1, firstRowNumber: 1, lastRowNumber: 1,
          outcomes: [{ rowNumber: 1, status: "COMMITTED", targetEntityType: "Student", targetEntityId: "stale-g193-student" }],
          now: new Date(start.getTime() + 2_002),
          applyDestinationWrites: async (tx) => { staleCallbackRan = true; await tx.student.create({ data: { id: "stale-g193-student", prn: "G193-STALE", rollNumber: "G193-STALE", fullName: "Synthetic stale", email: "stale@g193.example.test", phone: "9000000000", dob: new Date("2000-01-01T00:00:00Z") } }); },
        }), (error: unknown) => error instanceof ImportWorkerOwnershipError && error.code === "STALE_WORKER_FENCE");
        assert.equal(staleCallbackRan, false);
        assert.equal(await prisma.student.count({ where: { id: "stale-g193-student" } }), 0);

        let rollbackStudentId = "";
        await assert.rejects(workerB.commitChunk({
          lease: leaseB, chunkNumber: 1, firstRowNumber: 1, lastRowNumber: 1,
          outcomes: [{ rowNumber: 1, status: "COMMITTED", targetEntityType: "Student", targetEntityId: "g193-rollback" }],
          now: new Date(start.getTime() + 2_002),
          applyDestinationWrites: async (tx) => {
            const student = await tx.student.create({ data: { prn: "G193-ROLLBACK", rollNumber: "G193-ROLLBACK", fullName: "Synthetic rollback", email: "rollback@g193.example.test", phone: "9000000001", dob: new Date("2000-01-01T00:00:00Z") } });
            rollbackStudentId = student.id;
            await tx.enrolment.create({ data: { studentId: student.id, academicYearId, programmeId, semesterId, divisionId, status: "ENROLLED" } });
            throw new Error("controlled chunk failure");
          },
        }));
        assert.ok(rollbackStudentId);
        assert.equal(await prisma.student.count({ where: { id: rollbackStudentId } }), 0);
        assert.equal(await prisma.enrolment.count({ where: { studentId: rollbackStudentId } }), 0);
        assert.equal(await tableCount("ImportChunk", jobId), 0);
        assert.equal(await tableCount("ImportRowOutcome", jobId), 0);
        assert.equal((await getJob(jobId)).nextRowNumber, 1);

        let createdStudentId = "";
        const committed = await workerB.commitChunk({
          lease: leaseB, chunkNumber: 1, firstRowNumber: 1, lastRowNumber: 1,
          outcomes: [{ rowNumber: 1, status: "COMMITTED", targetEntityType: "Student" }],
          now: new Date(start.getTime() + 2_003),
          applyDestinationWrites: async (tx) => {
            const student = await tx.student.create({ data: { prn: "G193-COMMIT", rollNumber: "G193-COMMIT", fullName: "Synthetic commit", email: "commit@g193.example.test", phone: "9000000002", dob: new Date("2000-01-01T00:00:00Z") } });
            createdStudentId = student.id;
            await tx.enrolment.create({ data: { studentId: student.id, academicYearId, programmeId, semesterId, divisionId, status: "ENROLLED" } });
          },
        });
        assert.equal(committed.job.nextRowNumber, 2);
        assert.equal(committed.job.insertedRows, 1);
        assert.equal(committed.chunk.status, "COMMITTED");
        assert.equal(committed.outcomes[0].status, "COMMITTED");
        assert.equal(await prisma.enrolment.count({ where: { studentId: createdStudentId } }), 1);
        assert.equal((await workerB.finish(leaseB, new Date(start.getTime() + 2_004))).status, "COMPLETED");
      } finally {
        await workerBClient.$disconnect();
      }
    });

    await check("cancellation-stops-future-chunks-and-finishes-partial-state", async () => {
      const jobId = await makeQueuedJob(users.admin);
      const worker = new ImportWorkerOwnership();
      const now = new Date("2026-12-27T12:00:00.000Z");
      const lease = await worker.claimJob(jobId, now, 10_000);
      assert.ok(lease);
      await requestImportCancellation(users.admin, jobId);
      await assert.rejects(worker.commitChunk({ lease, chunkNumber: 1, firstRowNumber: 1, lastRowNumber: 1, outcomes: [{ rowNumber: 1, status: "COMMITTED" }], now: new Date(now.getTime() + 1) }), (error: unknown) => error instanceof ImportWorkerOwnershipError && error.code === "STALE_WORKER_FENCE");
      assert.equal((await getJob(jobId)).status, "CANCEL_REQUESTED");
      assert.equal((await finishImportCancellation({ jobId, workerId: lease.workerId, fencingToken: lease.fencingToken })).status, "CANCELLED");
    });

    await check("final-sqlite-integrity-and-foreign-key-check", async () => {
      const integrity = await prisma.$queryRaw<Array<{ integrity_check: string }>>`PRAGMA integrity_check`;
      assert.equal(integrity[0]?.integrity_check, "ok");
      const fk = await prisma.$queryRaw<Array<Record<string, unknown>>>`PRAGMA foreign_key_check`;
      assert.equal(fk.length, 0);
    });
  } finally {
    await prisma.$disconnect();
  }

  for (const result of results) console.log(result.pass ? `[PASS] ${result.name}` : `[FAIL] ${result.name}: ${result.detail}`);
  const failed = results.filter((result) => !result.pass);
  console.log(`G.19.3 foundation checks: ${results.length - failed.length}/${results.length} passed`);
  if (failed.length) process.exitCode = 1;
}

main().catch(async (error) => {
  console.error(error instanceof Error ? `${error.name}: ${error.message}` : String(error));
  await prisma.$disconnect();
  process.exitCode = 1;
});
