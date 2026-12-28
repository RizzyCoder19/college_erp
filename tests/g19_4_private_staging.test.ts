import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { NextRequest } from "next/server";
import prisma from "../src/lib/db";
import { createSession } from "../src/lib/auth/session";
import { POST, GET, DELETE } from "../src/app/api/imports/[jobId]/file/route";
import { createImportJob, beginImportValidation, completeImportPreview, approveImportJob, findImportJob } from "../src/lib/services/importJobLifecycle";
import { ImportStagingError, stageImportCsv, getStagedImportFileStatus, deleteStagedImportFile, expireStagedImportFile } from "../src/lib/services/privateImportFileStaging";

async function main() {
const dbPath = process.env.G194_TEST_DATABASE_PATH;
assert.ok(dbPath && process.env.APP_ENV === "test");
const actual = (await prisma.$queryRaw<Array<{ file: string }>>`PRAGMA database_list`).find((x) => x.file)?.file;
assert.equal(path.resolve(actual ?? ""), path.resolve(dbPath));
const foreignKeyState = await prisma.$queryRaw<Array<{ foreign_keys: number }>>`PRAGMA foreign_keys`;
assert.equal(Number(foreignKeyState[0]?.foreign_keys), 1);
const storage = process.env.CAMPUSOS_IMPORT_STORAGE_DIR!;
assert.ok(path.isAbsolute(storage));
assert.ok(!storage.toLowerCase().startsWith(path.resolve(process.cwd(), "public").toLowerCase()));

const results: { name: string; pass: boolean; detail?: string; elapsedMs?: number }[] = [];
async function check(name: string, run: () => Promise<void>) {
  const started = performance.now();
  try { await run(); results.push({ name, pass: true, elapsedMs: Math.round(performance.now() - started) }); }
  catch (e) { results.push({ name, pass: false, detail: e instanceof Error ? `${e.name}: ${e.message}` : String(e), elapsedMs: Math.round(performance.now() - started) }); }
}
const uid = (n: string) => `g194_${n}_${crypto.randomUUID().replaceAll("-", "")}`;
const users: Record<string, string> = {};
async function user(key: string, role: "SYSTEM_ADMIN" | "ACADEMIC_ADMIN" | "FACULTY_MEMBER" | "STUDENT_VIEWER") {
  const id = uid(key); users[key] = id;
  await prisma.userAccount.create({ data: { id, email: `${id}@example.test`, passwordHash: "synthetic-unusable-hash", salt: "synthetic-test", fullName: `Synthetic G194 ${key}`, role } });
  return id;
}
async function job(actorId: string, entityType: "STUDENT" | "FACULTY" = "STUDENT") {
  return createImportJob({ actorId, entityType, sourceFileName: "pending.csv", idempotencyKey: uid("idem") });
}
function body(value: string) { return new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new TextEncoder().encode(value)); c.close(); } }); }
function chunkedBody(value: string, chunkSize = 8192) { const encoder = new TextEncoder(); return new ReadableStream<Uint8Array>({ start(c) { for (let i = 0; i < value.length; i += chunkSize) c.enqueue(encoder.encode(value.slice(i, i + chunkSize))); c.close(); } }); }
function input(actorId: string, jobId: string, csv = "PRN,Name\nA-1,Alpha\n", fileName = "records.csv", contentType = "text/csv") { return { actorId, jobId, fileName, contentType, body: body(csv) }; }

await user("admin", "SYSTEM_ADMIN");
await user("admin2", "SYSTEM_ADMIN");
await user("hod", "ACADEMIC_ADMIN");
await user("hod2", "ACADEMIC_ADMIN");
await user("faculty", "FACULTY_MEMBER");
await user("student", "STUDENT_VIEWER");
const year = uid("year"), dept = uid("dept"), programme = uid("programme");
await prisma.academicYear.create({ data: { id: year, code: uid("yearcode"), name: "Synthetic G19.4 Year", startDate: new Date("2026-01-01Z"), endDate: new Date("2026-12-31Z"), isCurrent: true, status: "ACTIVE" } });
await prisma.department.create({ data: { id: dept, code: uid("deptcode").slice(0, 20), name: "Synthetic Import Department" } });
await prisma.programme.create({ data: { id: programme, code: "BSCIT", name: "Synthetic BSc IT", degreeLevel: "UNDERGRADUATE", departmentId: dept } });

const started10k = performance.now();
try {
  await check("valid-csv-upload-checksum-private-metadata-and-random-key", async () => {
    const j = await job(users.admin);
    const csv = "PRN,Name\nS-1,Student One\n";
    const result = await stageImportCsv(input(users.admin, j.id, csv));
    const rootInfo = await fs.lstat(storage); assert.ok(rootInfo.isDirectory() && !rootInfo.isSymbolicLink());
    assert.equal(result.status, "UPLOADED"); assert.equal(result.dataRows, 1); assert.equal(result.format, "CSV");
    assert.match(result.sha256, /^[a-f0-9]{64}$/); assert.equal(result.sha256, crypto.createHash("sha256").update(csv).digest("hex"));
    const stored = await findImportJob(j.id); assert.equal(stored.fileSha256, result.sha256); assert.equal(stored.fileByteLength, Buffer.byteLength(csv));
    assert.equal(stored.sourceFileFormat, "CSV"); assert.equal(stored.uploadValidationCode, "VALID"); assert.ok(stored.uploadedAt);
    assert.equal(stored.totalRows, 1);
    assert.ok(stored.sourceStorageKey); assert.match(stored.sourceStorageKey!, /^[a-f0-9]{64}$/); assert.ok(!JSON.stringify(result).includes(stored.sourceStorageKey!));
    const stagedInfo = await fs.stat(path.join(storage, `${stored.sourceStorageKey}.csv`));
    if (process.platform !== "win32") assert.equal(stagedInfo.mode & 0o077, 0);
    if (process.platform === "win32") {
      const acl = execFileSync("icacls", [storage], { encoding: "utf8" });
      assert.match(acl, /NT AUTHORITY\\SYSTEM/); assert.match(acl, /BUILTIN\\Administrators/);
      assert.doesNotMatch(acl, /Everyone|BUILTIN\\Users|Authenticated Users/i);
    }
  });

  await check("invalid-extension-mime-spoof-empty-and-path-traversal-rejected", async () => {
    for (const [file, mime, csv, code] of [["x.txt", "text/csv", "A\nB\n", "INVALID_EXTENSION"], ["x.csv", "application/json", "A\nB\n", "INVALID_MIME"], ["x.csv", "text/csv", "", "EMPTY_FILE"], ["../x.csv", "text/csv", "A\nB\n", "INVALID_FILENAME"]] as const) {
      const j = await job(users.admin);
      await assert.rejects(stageImportCsv(input(users.admin, j.id, csv, file, mime)), (e: unknown) => e instanceof ImportStagingError && e.code === code);
      assert.equal((await findImportJob(j.id)).status, code === "EMPTY_FILE" ? "UPLOAD_FAILED" : "UPLOADING");
    }
  });

  await check("malformed-utf8-binary-malformed-csv-duplicate-header-and-empty-data-rejected", async () => {
    const cases: { bytes: Uint8Array; code: string }[] = [
      { bytes: new Uint8Array([0x50, 0x52, 0x4e, 0x2c, 0x4e, 0x0a, 0xc3, 0x28]), code: "INVALID_UTF8" },
      { bytes: new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0]), code: "UNSUPPORTED_CONTENT" },
      { bytes: new TextEncoder().encode('A,B\n"bad,cell\n'), code: "INVALID_CSV" },
      { bytes: new TextEncoder().encode("Name,name\nA,B\n"), code: "INVALID_HEADER" },
      { bytes: new TextEncoder().encode("A,B\n"), code: "EMPTY_FILE" },
      { bytes: new TextEncoder().encode("A,B\n1,2,3\n"), code: "INVALID_CSV" },
    ];
    for (const item of cases) {
      const j = await job(users.admin);
      const stream = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(item.bytes); c.close(); } });
      await assert.rejects(stageImportCsv({ actorId: users.admin, jobId: j.id, fileName: "bad.csv", contentType: "text/csv", body: stream }), (e: unknown) => e instanceof ImportStagingError && e.code === item.code);
      assert.equal((await findImportJob(j.id)).status, "UPLOAD_FAILED");
    }
  });

  await check("oversized-and-row-limit-are-enforced-with-disposable-config", async () => {
    const big = await job(users.admin);
    const oversized = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new Uint8Array(1024 * 1024 + 1).fill(65)); c.close(); } });
    await assert.rejects(stageImportCsv({ actorId: users.admin, jobId: big.id, fileName: "large.csv", contentType: "text/csv", body: oversized }), (e: unknown) => e instanceof ImportStagingError && e.code === "FILE_TOO_LARGE");
    const many = await job(users.admin);
    const rows = "A\n" + Array.from({ length: 10_001 }, (_, i) => String(i)).join("\n") + "\n";
    await assert.rejects(stageImportCsv(input(users.admin, many.id, rows, "rows.csv")), (e: unknown) => e instanceof ImportStagingError && e.code === "ROW_LIMIT");
  });

  await check("unauthorized-user-role-and-cross-category-denials", async () => {
    const j = await job(users.admin);
    await assert.rejects(stageImportCsv(input(users.hod2, j.id)));
    const facultyJob = await job(users.admin, "FACULTY");
    await assert.rejects(stageImportCsv(input(users.hod, facultyJob.id)));
    const studentJob = await job(users.admin);
    await assert.rejects(stageImportCsv(input(users.faculty, studentJob.id)));
    await assert.rejects(stageImportCsv(input(users.student, studentJob.id)));
    const hodJob = await job(users.hod);
    const result = await stageImportCsv(input(users.hod, hodJob.id)); assert.equal(result.status, "UPLOADED");
    const cross = await job(users.admin); await stageImportCsv(input(users.admin, cross.id));
    await assert.rejects(getStagedImportFileStatus(users.hod2, cross.id));
    await assert.rejects(deleteStagedImportFile(users.hod2, cross.id));
  });

  await check("simultaneous-file-association-keeps-winning-upload", async () => {
    const j = await job(users.admin);
    const attempts = await Promise.allSettled([
      stageImportCsv(input(users.admin, j.id, "A,B\n1,first\n")),
      stageImportCsv(input(users.admin, j.id, "A,B\n2,second\n")),
    ]);
    assert.equal(attempts.filter((x) => x.status === "fulfilled").length, 1);
    assert.equal(attempts.filter((x) => x.status === "rejected").length, 1);
    const stored = await findImportJob(j.id);
    assert.equal(stored.status, "UPLOADED"); assert.ok(stored.sourceStorageKey); assert.ok(stored.fileSha256);
    assert.equal(await fs.stat(path.join(storage, `${stored.sourceStorageKey}.csv`)).then((x) => x.isFile()), true);
  });

  await check("symlinked-storage-root-is-rejected", async () => {
    const j = await job(users.admin); const alias = path.join(path.dirname(storage), "private-staging-link");
    await fs.symlink(storage, alias, process.platform === "win32" ? "junction" : "dir");
    const prior = process.env.CAMPUSOS_IMPORT_STORAGE_DIR; process.env.CAMPUSOS_IMPORT_STORAGE_DIR = alias;
    try { await assert.rejects(stageImportCsv(input(users.admin, j.id)), (e: unknown) => e instanceof ImportStagingError && e.code === "STORAGE_UNAVAILABLE"); }
    finally { process.env.CAMPUSOS_IMPORT_STORAGE_DIR = prior; }
  });

  await check("authenticated-route-rejects-no-cookie-and-returns-no-filesystem-path", async () => {
    const j = await job(users.admin);
    const noCookie = await POST(new NextRequest("http://localhost/api", { method: "POST", headers: { "content-type": "text/csv", "x-import-filename": "x.csv" }, body: "A,B\n1,2\n" }), { params: Promise.resolve({ jobId: j.id }) });
    assert.equal(noCookie.status, 401);
    const auth = await createSession(users.admin);
    const request = new NextRequest("http://localhost/api", { method: "POST", headers: { cookie: `rpihm_session_token=${auth.token}`, "content-type": "text/csv", "x-import-filename": "x.csv" }, body: "A,B\n1,2\n" });
    const response = await POST(request, { params: Promise.resolve({ jobId: j.id }) });
    assert.equal(response.status, 201);
    const json = await response.json(); assert.equal(json.status, "UPLOADED"); assert.equal(JSON.stringify(json).includes(storage), false); assert.equal(Object.keys(json).some((k) => /storagekey|path/i.test(k)), false);
  });

  await check("approved-preview-cannot-be-replaced", async () => {
    const j = await job(users.admin); const staged = await stageImportCsv(input(users.admin, j.id));
    await beginImportValidation(users.admin, j.id);
    const preview = await completeImportPreview({ actorId: users.admin, jobId: j.id, mappingJson: JSON.stringify({ PRN: "prn", Name: "fullName" }), validatorVersion: "g194-v1", counts: { totalRows: 1, readyRows: 1, rejectedRows: 0, duplicateRows: 0, conflictRows: 0 } });
    await approveImportJob({ actorId: users.admin, jobId: j.id, expectedPreviewFingerprint: preview.previewFingerprint! });
    await assert.rejects(stageImportCsv(input(users.admin, j.id, "PRN,Name\nB-2,Other\n")), (e: unknown) => e instanceof ImportStagingError && e.code === "JOB_NOT_UPLOADABLE");
    const after = await findImportJob(j.id); assert.equal(after.status, "APPROVED"); assert.equal(after.fileSha256, staged.sha256); assert.equal(after.approvedFingerprint, preview.previewFingerprint);
  });

  await check("integrity-status-detects-missing-file-and-invalidates-ready-state", async () => {
    const j = await job(users.admin); const staged = await stageImportCsv(input(users.admin, j.id));
    await fs.writeFile(path.join(storage, `${(await findImportJob(j.id)).sourceStorageKey}.csv`), "changed bytes");
    const status = await getStagedImportFileStatus(users.admin, j.id);
    assert.equal(status.status, "UPLOAD_FAILED"); assert.equal((await findImportJob(j.id)).sourceStorageKey, null);
    assert.ok(staged.sha256);
  });

  await check("deletion-revokes-ledger-before-file-removal", async () => {
    const j = await job(users.admin); await stageImportCsv(input(users.admin, j.id)); const before = await findImportJob(j.id);
    const result = await deleteStagedImportFile(users.admin, j.id);
    assert.equal(result.status, "CANCELLED"); assert.equal((await findImportJob(j.id)).sourceStorageKey, null);
    await assert.rejects(fs.stat(path.join(storage, `${before.sourceStorageKey}.csv`)));
    const j2 = await job(users.admin); await stageImportCsv(input(users.admin, j2.id)); const auth = await createSession(users.admin);
    const routeResult = await DELETE(new NextRequest("http://localhost/api", { method: "DELETE", headers: { cookie: `rpihm_session_token=${auth.token}` } }), { params: Promise.resolve({ jobId: j2.id }) });
    assert.equal(routeResult.status, 200); assert.equal((await findImportJob(j2.id)).sourceStorageKey, null);
  });

  await check("interrupted-stream-leaves-no-partial-file-or-ready-job", async () => {
    const j = await job(users.admin);
    const stream = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new TextEncoder().encode("A,B\n1,")); c.error(new Error("synthetic interruption")); } });
    await assert.rejects(stageImportCsv({ actorId: users.admin, jobId: j.id, fileName: "interrupt.csv", contentType: "text/csv", body: stream }));
    assert.equal((await findImportJob(j.id)).status, "UPLOADING");
    const files = await fs.readdir(storage); assert.equal(files.some((f) => f.endsWith(".part")), false);
  });

  await check("10k-row-streaming-csv-fixture", async () => {
    const j = await job(users.admin);
    const csv = "PRN,Name\n" + Array.from({ length: 10_000 }, (_, i) => `S-${i + 1},Synthetic ${i + 1}`).join("\n") + "\n";
    const rssBefore = process.memoryUsage().rss;
    const started = performance.now(); const result = await stageImportCsv({ ...input(users.admin, j.id, "", "10k.csv"), body: chunkedBody(csv) });
    const elapsedMs = Math.round(performance.now() - started);
    assert.equal(result.dataRows, 10_000); assert.equal((await findImportJob(j.id)).totalRows, 10_000); assert.equal(result.byteLength, Buffer.byteLength(csv));
    (globalThis as unknown as { __g194Performance?: unknown }).__g194Performance = { elapsedMs, bytes: result.byteLength, rows: result.dataRows, rssBeforeBytes: rssBefore, rssAfterBytes: process.memoryUsage().rss };
  });

  await check("explicit-expiration-clears-staged-file-reference", async () => {
    const j = await job(users.admin); await stageImportCsv(input(users.admin, j.id));
    const response = await DELETE(new NextRequest("http://localhost/api", { method: "DELETE", headers: { cookie: "" } }), { params: Promise.resolve({ jobId: j.id }) });
    assert.equal(response.status, 401);
    const expired = await expireStagedImportFile(users.admin, j.id);
    assert.equal(expired.status, "EXPIRED"); assert.equal((await findImportJob(j.id)).sourceStorageKey, null);
  });

  await check("authorized-route-status-response", async () => {
    const j = await job(users.admin); await stageImportCsv(input(users.admin, j.id)); const auth = await createSession(users.admin);
    const response = await GET(new NextRequest("http://localhost/api", { headers: { cookie: `rpihm_session_token=${auth.token}` } }), { params: Promise.resolve({ jobId: j.id }) });
    assert.equal(response.status, 200); const json = await response.json(); assert.equal(json.status, "UPLOADED"); assert.ok(!JSON.stringify(json).includes(storage));
  });

  const integrity = await prisma.$queryRaw<Array<{ integrity_check: string }>>`PRAGMA integrity_check`;
  assert.equal(integrity[0]?.integrity_check, "ok");
  const fk = await prisma.$queryRaw<Array<{ table: string; rowid: number | null; parent: string; fkid: number }>>`PRAGMA foreign_key_check`;
  assert.equal(fk.length, 0);
} finally {
  await prisma.$disconnect();
}

const tenK = (globalThis as unknown as { __g194Performance?: { elapsedMs: number; bytes: number; rows: number } }).__g194Performance;
console.log(JSON.stringify({ checks: results, passed: results.filter((x) => x.pass).length, failed: results.filter((x) => !x.pass).length, tenK, totalTestMs: Math.round(performance.now() - started10k) }, null, 2));
assert.equal(results.filter((x) => !x.pass).length, 0, "G.19.4 targeted tests failed");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
