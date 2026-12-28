import assert from "node:assert/strict";
import crypto from "node:crypto";
import path from "node:path";
import { NextRequest } from "next/server";
import prisma from "../src/lib/db";
import { createSession } from "../src/lib/auth/session";
import { GET as previewGet, POST as previewPost } from "../src/app/api/imports/[jobId]/preview/route";
import { approveImportJob, createImportJob, findImportJob } from "../src/lib/services/importJobLifecycle";
import { getImportPreview, validateImportMapping, ImportPreviewError } from "../src/lib/services/importPreviewService";
import { stageImportCsv } from "../src/lib/services/privateImportFileStaging";

async function main() {
  const dbPath = process.env.G195_TEST_DATABASE_PATH;
  assert.ok(dbPath && process.env.APP_ENV === "test");
  const actual = (await prisma.$queryRaw<Array<{ file: string }>>`PRAGMA database_list`).find((x) => x.file)?.file;
  assert.equal(path.resolve(actual ?? ""), path.resolve(dbPath));
  const storage = process.env.CAMPUSOS_IMPORT_STORAGE_DIR!;
  const results: { name: string; pass: boolean; detail?: string; elapsedMs: number }[] = [];
  async function check(name: string, fn: () => Promise<void>) { const start = performance.now(); try { await fn(); results.push({ name, pass: true, elapsedMs: Math.round(performance.now() - start) }); } catch (e) { results.push({ name, pass: false, detail: e instanceof Error ? `${e.name}: ${e.message}` : String(e), elapsedMs: Math.round(performance.now() - start) }); } }
  const uid = (x: string) => `g195_${x}_${crypto.randomUUID().replaceAll("-", "")}`;
  const users: Record<string, string> = {};
  async function makeUser(k: string, role: "SYSTEM_ADMIN" | "ACADEMIC_ADMIN" | "FACULTY_MEMBER" | "STUDENT_VIEWER") { const id = uid(k); users[k] = id; await prisma.userAccount.create({ data: { id, email: `${id}@example.test`, passwordHash: "unusable-synthetic-test-hash", salt: "synthetic", fullName: `Synthetic G195 ${k}`, role } }); return id; }
  async function makeJob(actor: string, entityType: "STUDENT" | "FACULTY" = "STUDENT") { const job = await createImportJob({ actorId: actor, entityType, sourceFileName: "source.csv", idempotencyKey: uid("idem") }); return job; }
  async function stage(actor: string, entity: "STUDENT" | "FACULTY", csv: string) { const j = await makeJob(actor, entity); await stageImportCsv({ actorId: actor, jobId: j.id, fileName: `${entity.toLowerCase()}.csv`, contentType: "text/csv", body: new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new TextEncoder().encode(csv)); c.close(); } }) }); return j; }
  const studentHeader = "PRN,Roll,Name,Email,Phone,Programme,Year,Semester,Division,DOB";
  const studentMap = { prn: "PRN", rollNumber: "Roll", fullName: "Name", email: "Email", phone: "Phone", programmeCode: "Programme", academicYearCode: "Year", semesterNumber: "Semester", divisionName: "Division", dob: "DOB" };
  const studentRow = (prn: string, roll: string, email: string, name = "Synthetic Learner", programme = "BSCIT") => `${prn},${roll},${name},${email},+91-9876543210,${programme},AY-26,1,A,2005-01-02`;
  try {
    await makeUser("admin", "SYSTEM_ADMIN"); await makeUser("adminOther", "FACULTY_MEMBER"); await makeUser("hod", "ACADEMIC_ADMIN"); await makeUser("faculty", "FACULTY_MEMBER");
    const yearId = uid("year"), departmentId = uid("dept"), programmeId = uid("prog"), semesterId = uid("sem"), divisionId = uid("div");
    await prisma.academicYear.create({ data: { id: yearId, code: "AY-26", name: "G.19.5 Synthetic Academic Year", startDate: new Date("2026-01-01Z"), endDate: new Date("2026-12-31Z"), isCurrent: true, status: "ACTIVE" } });
    await prisma.department.create({ data: { id: departmentId, code: "G195IT", name: "Synthetic G195 IT" } });
    await prisma.programme.create({ data: { id: programmeId, code: "BSCIT", name: "Synthetic BSc IT", degreeLevel: "UNDERGRADUATE", departmentId } });
    await prisma.semester.create({ data: { id: semesterId, programmeId, semesterNumber: 1, termType: "ODD" } });
    await prisma.division.create({ data: { id: divisionId, semesterId, name: "A" } });
    await prisma.programme.create({ data: { id: uid("hs"), code: "BSC-HS", name: "Synthetic excluded programme", degreeLevel: "UNDERGRADUATE", departmentId } });

    await check("student-preview-suggestions-samples-and-server-owned-scope", async () => {
      const j = await stage(users.hod, "STUDENT", `${studentHeader}\n${studentRow("S-1", "R-1", "s1@example.test")}\n`);
      const result = await getImportPreview(users.hod, j.id);
      assert.equal(result.status, "UPLOADED"); assert.equal(result.sampleRows.length, 1); assert.equal(result.suggestedMapping.prn, "PRN"); assert.equal(result.suggestedMapping.programmeCode, "Programme");
      await assert.rejects(getImportPreview(users.adminOther, j.id));
      await assert.rejects(validateImportMapping(users.hod, j.id, { ...studentMap, programmeCode: "OtherProgramme" }), (e: unknown) => e instanceof ImportPreviewError && e.code === "INVALID_MAPPING");
      assert.equal((await findImportJob(j.id)).status, "UPLOADED");
    });

    await check("student-validation-relationships-errors-and-no-three-programme-allowlist", async () => {
      const j = await stage(users.hod, "STUDENT", `${studentHeader}\n${studentRow("S-OK", "R-OK", "ok@example.test")}\n${studentRow("S-BAD", "R-BAD", "badmail", "Bad", "NO-SUCH")}\n${studentRow("S-HS", "R-HS", "hs@example.test", "HS", "BSC-HS")}\nS-MISS,R-MISS,Missing,bad,+91-9876543210,BSCIT,AY-26,1,A,2026-02-30\n,R-MISS2,Missing PRN,missing-prn@example.test,+91-9876543210,BSCIT,AY-26,1,A,2005-01-02\n`);
      const preview = await validateImportMapping(users.hod, j.id, studentMap);
      assert.equal(preview.status, "PREVIEW_READY"); assert.equal(preview.counts.totalRows, 5); assert.equal(preview.counts.readyRows, 1); assert.equal(preview.counts.rejectedRows, 4);
      const errors = preview.issues.flatMap((x) => x.errors as Array<{ field: string; code: string }>);
      assert.ok(errors.some((x) => x.code === "INVALID_EMAIL")); assert.ok(errors.some((x) => x.code === "UNKNOWN_PROGRAMME")); assert.ok(errors.some((x) => x.code === "OUT_OF_SCOPE")); assert.ok(errors.some((x) => x.code === "INVALID_DATE")); assert.ok(errors.some((x) => x.code === "REQUIRED"));
      const saved = await findImportJob(j.id); assert.deepEqual(JSON.parse(saved.mappingJson!), studentMap); assert.ok(saved.previewFingerprint);
      const rows = await prisma.$queryRaw<Array<{ status: string }>>`SELECT "status" FROM "ImportRowOutcome" WHERE "jobId"=${j.id} ORDER BY "rowNumber"`;
      assert.equal(rows.length, 5); assert.equal(rows[0].status, "VALIDATED");
    });

    await check("mapping-conflicts-and-changes-recompute-preview-fingerprint", async () => {
      const j = await stage(users.admin, "STUDENT", `${studentHeader}\n${studentRow("S-MAP", "R-MAP", "map@example.test")}\n`);
      await assert.rejects(validateImportMapping(users.admin, j.id, { ...studentMap, email: "PRN" }), (e: unknown) => e instanceof ImportPreviewError && e.code === "INVALID_MAPPING");
      const firstMapping = { ...studentMap }; delete (firstMapping as Partial<typeof studentMap>).dob;
      const first = await validateImportMapping(users.admin, j.id, firstMapping);
      const changedMapping = { ...studentMap, dob: "DOB" };
      const second = await validateImportMapping(users.admin, j.id, changedMapping);
      assert.notEqual(first.previewFingerprint, second.previewFingerprint);
      assert.ok(second.previewFingerprint);
      assert.equal((await findImportJob(j.id)).approvedFingerprint, null);
      assert.deepEqual((await getImportPreview(users.admin, j.id)).mapping, changedMapping);
      const approved = await approveImportJob({ actorId: users.admin, jobId: j.id, expectedPreviewFingerprint: second.previewFingerprint });
      assert.equal(approved.approvedFingerprint, second.previewFingerprint); assert.notEqual(approved.approvedFingerprint, first.previewFingerprint);
      await assert.rejects(validateImportMapping(users.admin, j.id, firstMapping));
      const after = await findImportJob(j.id); assert.equal(after.status, "APPROVED"); assert.equal(after.approvedFingerprint, second.previewFingerprint);
    });

    await check("duplicate-classification-distinguishes-exact-in-file-and-conflicts", async () => {
      const exact = studentRow("S-DUP", "R-DUP", "dup@example.test", "Duplicate");
      const conflict = studentRow("S-CON", "R-DUP", "conflict@example.test", "Conflict");
      const j = await stage(users.admin, "STUDENT", `${studentHeader}\n${exact}\n${exact}\n${conflict}\n`);
      const result = await validateImportMapping(users.admin, j.id, studentMap);
      assert.equal(result.counts.duplicateRows, 1); assert.equal(result.counts.conflictRows, 1); assert.equal(result.counts.readyRows, 1);
      const states = await prisma.$queryRaw<Array<{ rowNumber: number; status: string }>>`SELECT "rowNumber","status" FROM "ImportRowOutcome" WHERE "jobId"=${j.id} ORDER BY "rowNumber"`;
      assert.deepEqual(states.map((x) => x.status), ["VALIDATED", "DUPLICATE_SKIPPED", "CONFLICT"]);
    });

    await check("existing-database-identifiers-require-all-identifiers-for-exact-match", async () => {
      const existingId = uid("student");
      await prisma.student.create({ data: { id: existingId, prn: "S-EXIST", rollNumber: "R-EXIST", fullName: "Synthetic Existing", email: "existing@example.test", phone: "+91-9876543210", dob: new Date("2005-01-02Z") } });
      const j = await stage(users.admin, "STUDENT", `${studentHeader}\n${studentRow("S-EXIST", "R-EXIST", "existing@example.test", "Changed Name")}\n${studentRow("S-EXIST", "R-OTHER", "other@example.test", "Different Identity")}\n`);
      const result = await validateImportMapping(users.admin, j.id, studentMap);
      assert.equal(result.counts.conflictRows, 1); assert.equal(result.counts.duplicateRows, 1);
    });

    await check("faculty-preview-validates-department-and-remains-admin-only", async () => {
      const j = await stage(users.admin, "FACULTY", "Employee ID,Name,Email,Phone,Department,Designation\nF-1,Faculty One,f1@example.test,+91-9876543210,G195IT,Lecturer\nF-2,Faculty Two,f2@example.test,+91-9876543210,MISSING,Professor\n");
      const result = await getImportPreview(users.admin, j.id); assert.equal(result.suggestedMapping.employeeId, "Employee ID");
      const validated = await validateImportMapping(users.admin, j.id, { employeeId: "Employee ID", fullName: "Name", email: "Email", phone: "Phone", departmentCode: "Department", designation: "Designation" });
      assert.equal(validated.counts.readyRows, 1); assert.equal(validated.counts.rejectedRows, 1);
      await assert.rejects(getImportPreview(users.hod, j.id));
    });

    await check("authenticated-preview-api-owner-and-response-path-boundary", async () => {
      const j = await stage(users.admin, "STUDENT", `${studentHeader}\n${studentRow("S-API", "R-API", "api@example.test")}\n`);
      const auth = await createSession(users.admin);
      const response = await previewGet(new NextRequest(`http://localhost/api/imports/${j.id}/preview`, { headers: { cookie: `rpihm_session_token=${auth.token}` } }), { params: Promise.resolve({ jobId: j.id }) });
      assert.equal(response.status, 200); const payload = await response.json(); assert.equal(payload.sampleRows.length, 1); assert.ok(!JSON.stringify(payload).includes(storage));
      const other = await createSession(users.adminOther);
      const denied = await previewGet(new NextRequest(`http://localhost/api/imports/${j.id}/preview`, { headers: { cookie: `rpihm_session_token=${other.token}` } }), { params: Promise.resolve({ jobId: j.id }) });
      assert.equal(denied.status, 403);
      const mapped = await previewPost(new NextRequest(`http://localhost/api/imports/${j.id}/preview`, { method: "POST", headers: { cookie: `rpihm_session_token=${auth.token}`, "content-type": "application/json" }, body: JSON.stringify({ mapping: studentMap, actorId: users.hod, role: "SYSTEM_ADMIN", programmeIds: ["fake"] }) }), { params: Promise.resolve({ jobId: j.id }) });
      assert.equal(mapped.status, 200); assert.equal((await findImportJob(j.id)).requestedByUserId, users.admin);
    });

    const measurements: Array<{ rows: number; bytes: number; elapsedMs: number; rssBefore: number; rssAfter: number }> = [];
    for (const count of [1_000, 10_000, 25_000]) {
      const j = await stage(users.admin, "STUDENT", `${studentHeader}\n${Array.from({ length: count }, (_, i) => studentRow(`S-${count}-${i}`, `R-${count}-${i}`, `s${count}-${i}@example.test`)).join("\n")}\n`);
      const started = performance.now(); const rssBefore = process.memoryUsage().rss;
      const result = await validateImportMapping(users.admin, j.id, studentMap);
      measurements.push({ rows: count, bytes: (await findImportJob(j.id)).fileByteLength, elapsedMs: Math.round(performance.now() - started), rssBefore, rssAfter: process.memoryUsage().rss });
      assert.equal(result.counts.readyRows, count);
    }
    const integrity = await prisma.$queryRaw<Array<{ integrity_check: string }>>`PRAGMA integrity_check`;
    assert.equal(integrity[0]?.integrity_check, "ok");
    assert.deepEqual(await prisma.$queryRaw`PRAGMA foreign_key_check`, []);
    console.log(JSON.stringify({ checks: results, passed: results.filter((x) => x.pass).length, failed: results.filter((x) => !x.pass).length, measurements }, null, 2));
    assert.equal(results.filter((x) => !x.pass).length, 0);
  } finally { await prisma.$disconnect(); }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
