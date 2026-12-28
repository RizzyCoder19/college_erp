import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import prisma from "../src/lib/db";
import { approveImportJob, createImportJob, findImportJob, queueApprovedImportJob, requestImportCancellation } from "../src/lib/services/importJobLifecycle";
import { validateImportMapping } from "../src/lib/services/importPreviewService";
import { stageImportCsv } from "../src/lib/services/privateImportFileStaging";
import { processApprovedImportJob } from "../src/lib/services/importProcessingService";
import { ImportWorkerOwnership } from "../src/lib/services/importWorkerOwnership";

async function main() {
  const dbPath = process.env.G196_TEST_DATABASE_PATH; assert.ok(dbPath && process.env.APP_ENV === "test");
  const actual = (await prisma.$queryRaw<Array<{ file: string }>>`PRAGMA database_list`).find((x) => x.file)?.file;
  assert.equal(path.resolve(actual ?? ""), path.resolve(dbPath));
  const uid = (prefix: string) => `g196_${prefix}_${crypto.randomUUID().replaceAll("-", "")}`;
  async function user(role: "SYSTEM_ADMIN" | "ACADEMIC_ADMIN" | "FACULTY_MEMBER") {
    const id = uid(role);
    await prisma.userAccount.create({ data: { id, email: `${id}@example.test`, passwordHash: "synthetic-unused", salt: "synthetic", fullName: `Synthetic ${role}`, role } });
    return id;
  }
  async function job(actorId: string, entityType: "STUDENT" | "FACULTY", csv: string, chunkSize = 100) {
    const created = await createImportJob({ actorId, entityType, sourceFileName: `${entityType.toLowerCase()}.csv`, idempotencyKey: uid("idem"), chunkSize });
    await stageImportCsv({ actorId, jobId: created.id, fileName: `${entityType.toLowerCase()}.csv`, contentType: "text/csv", body: new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(new TextEncoder().encode(csv)); controller.close(); } }) });
    return created.id;
  }
  async function approve(actorId: string, jobId: string, mapping: Record<string, string>) {
    const preview = await validateImportMapping(actorId, jobId, mapping);
    assert.ok(preview.previewFingerprint);
    await approveImportJob({ actorId, jobId, expectedPreviewFingerprint: preview.previewFingerprint! });
    await queueApprovedImportJob(actorId, jobId);
  }
  const admin = await user("SYSTEM_ADMIN");
  const hod = await user("ACADEMIC_ADMIN");
  await user("FACULTY_MEMBER");
  const yearId = uid("year"), departmentId = uid("department"), programmeId = uid("programme"), semesterId = uid("semester"), divisionId = uid("division");
  await prisma.academicYear.create({ data: { id: yearId, code: "G196-AY", name: "Synthetic G196 Year", startDate: new Date("2026-01-01Z"), endDate: new Date("2026-12-31Z"), isCurrent: true, status: "ACTIVE" } });
  await prisma.department.create({ data: { id: departmentId, code: "G196IT", name: "Synthetic G196 Department" } });
  await prisma.programme.create({ data: { id: programmeId, code: "BSCIT", name: "Synthetic IT", degreeLevel: "UNDERGRADUATE", departmentId } });
  await prisma.semester.create({ data: { id: semesterId, programmeId, semesterNumber: 1, termType: "ODD" } });
  await prisma.division.create({ data: { id: divisionId, semesterId, name: "A" } });
  const studentMap = { prn: "PRN", rollNumber: "Roll", fullName: "Name", email: "Email", phone: "Phone", programmeCode: "Programme", academicYearCode: "Year", semesterNumber: "Semester", divisionName: "Division", dob: "DOB" };
  const studentHeader = "PRN,Roll,Name,Email,Phone,Programme,Year,Semester,Division,DOB";
  const studentRow = (i: number) => `G196-${i},G196-R-${i},Synthetic Student ${i},g196-${i}@example.test,+91-9876543210,BSCIT,G196-AY,1,A,2005-01-02`;
  const facultyMap = { employeeId: "Employee ID", fullName: "Name", email: "Email", phone: "Phone", departmentCode: "Department", designation: "Designation", category: "Category" };
  const stageRoot = process.env.CAMPUSOS_IMPORT_STORAGE_DIR!;
  const measurements: Array<{ rows: number; inserted: number; duplicates: number; rejected: number; chunks: number; elapsedMs: number; rssBefore: number; rssAfter: number; sampledPeakRss: number }> = [];
  async function measure(jobId: string) {
    const rssBefore = process.memoryUsage().rss; let sampledPeakRss = rssBefore;
    const timer = setInterval(() => { sampledPeakRss = Math.max(sampledPeakRss, process.memoryUsage().rss); }, 25);
    const started = performance.now();
    try { const result = await processApprovedImportJob(jobId); return { result, elapsedMs: Math.round(performance.now() - started), rssBefore, rssAfter: process.memoryUsage().rss, sampledPeakRss: Math.max(sampledPeakRss, process.memoryUsage().rss) }; }
    finally { clearInterval(timer); }
  }
  try {
    const studentJob = await job(admin, "STUDENT", `${studentHeader}\n${studentRow(1)}\n`);
    await assert.rejects(processApprovedImportJob(studentJob));
    await approve(admin, studentJob, studentMap);
    const studentResult = await processApprovedImportJob(studentJob);
    assert.equal(studentResult.status, "COMPLETED"); assert.equal(studentResult.insertedRows, 1);
    const student = await prisma.student.findUniqueOrThrow({ where: { prn: "G196-1" }, include: { enrolments: true } });
    assert.equal(student.enrolments.length, 1); assert.equal(student.enrolments[0].programmeId, programmeId); assert.equal(student.enrolments[0].divisionId, divisionId);

    const facultyJob = await job(admin, "FACULTY", "Employee ID,Name,Email,Phone,Department,Designation,Category\nG196-F1,Synthetic Faculty,g196-f1@example.test,+91-9876543211,G196IT,Faculty,TEACHING\n");
    await approve(admin, facultyJob, facultyMap);
    const facultyResult = await processApprovedImportJob(facultyJob);
    assert.equal(facultyResult.status, "COMPLETED"); assert.equal(facultyResult.insertedRows, 1);
    assert.equal((await prisma.staff.findUniqueOrThrow({ where: { employeeId: "G196-F1" } })).departmentId, departmentId);

    const excludedProgrammeId = uid("excluded-programme"), excludedSemesterId = uid("excluded-semester"), excludedDivisionId = uid("excluded-division");
    await prisma.programme.create({ data: { id: excludedProgrammeId, code: "BSC-HS", name: "Synthetic out of scope", degreeLevel: "UNDERGRADUATE", departmentId } });
    await prisma.semester.create({ data: { id: excludedSemesterId, programmeId: excludedProgrammeId, semesterNumber: 1, termType: "ODD" } });
    await prisma.division.create({ data: { id: excludedDivisionId, semesterId: excludedSemesterId, name: "A" } });
    const restrictedRow = "G196-2,G196-R-2,Out of Scope,g196-2@example.test,+91-9876543210,BSC-HS,G196-AY,1,A,2005-01-02";
    const protectedJob = await job(hod, "STUDENT", `${studentHeader}\n${restrictedRow}\n`);
    const protectedPreview = await validateImportMapping(hod, protectedJob, studentMap);
    assert.equal(protectedPreview.counts.readyRows, 0);
    assert.equal(protectedPreview.counts.rejectedRows, 1);
    await assert.rejects(approveImportJob({ actorId: hod, jobId: protectedJob, expectedPreviewFingerprint: protectedPreview.previewFingerprint! }), (error: unknown) => !!error && typeof error === "object" && "code" in error && error.code === "IMPORT_NO_READY_ROWS");
    assert.equal(await prisma.student.count({ where: { prn: "G196-2" } }), 0);
    await assert.rejects(job(hod, "FACULTY", "Employee ID,Name,Email,Phone,Department,Designation\nX,Y,x@example.test,9876543210,G196IT,Teacher\n"));

    const transientDivisionId = uid("transient-division");
    await prisma.division.create({ data: { id: transientDivisionId, semesterId, name: "B" } });
    const changedRelationshipCsv = `${studentHeader}\nG196-6,G196-R-6,Changed Relationship,g196-6@example.test,+91-9876543210,BSCIT,G196-AY,1,B,2005-01-02\n`;
    const changedRelationshipJob = await job(admin, "STUDENT", changedRelationshipCsv); await approve(admin, changedRelationshipJob, studentMap);
    await prisma.division.delete({ where: { id: transientDivisionId } });
    const changedRelationshipResult = await processApprovedImportJob(changedRelationshipJob);
    assert.equal(changedRelationshipResult.status, "COMPLETED_WITH_ERRORS"); assert.equal(changedRelationshipResult.rejectedRows, 1); assert.equal(await prisma.student.count({ where: { prn: "G196-6" } }), 0);

    const duplicateJob = await job(admin, "STUDENT", `${studentHeader}\nG196-1,G196-R-1,Synthetic Student 1,g196-1@example.test,+91-9876543210,BSCIT,G196-AY,1,A,2005-01-02\nG196-1,G196-R-X,Conflict,g196-x@example.test,+91-9876543210,BSCIT,G196-AY,1,A,2005-01-02\nG196-3,G196-R-3,Synthetic Student 3,g196-3@example.test,+91-9876543210,BSCIT,G196-AY,1,A,2005-01-02\n`);
    await approve(admin, duplicateJob, studentMap);
    const duplicateResult = await processApprovedImportJob(duplicateJob);
    assert.equal(duplicateResult.status, "COMPLETED_WITH_ERRORS"); assert.equal(duplicateResult.duplicateRows, 1); assert.equal(duplicateResult.conflictRows, 1); assert.equal(duplicateResult.insertedRows, 1);
    assert.equal(await prisma.student.count({ where: { prn: "G196-1" } }), 1); assert.equal(await prisma.student.count({ where: { prn: "G196-3" } }), 1);

    const invalidated = await job(admin, "STUDENT", `${studentHeader}\n${studentRow(4)}\n`); await approve(admin, invalidated, studentMap);
    await prisma.$executeRaw`UPDATE "ImportJob" SET "approvedFingerprint"='stale' WHERE "id"=${invalidated}`;
    await assert.rejects(processApprovedImportJob(invalidated)); assert.equal((await findImportJob(invalidated)).status, "QUEUED"); assert.equal(await prisma.student.count({ where: { prn: "G196-4" } }), 0);

    const changedFile = await job(admin, "STUDENT", `${studentHeader}\n${studentRow(5)}\n`); await approve(admin, changedFile, studentMap);
    const changed = await findImportJob(changedFile); const stagedPath = path.join(stageRoot, `${changed.sourceStorageKey}.csv`);
    const bytes = await fs.readFile(stagedPath); bytes[bytes.length - 2] = bytes[bytes.length - 2] === 0x35 ? 0x36 : 0x35; await fs.writeFile(stagedPath, bytes);
    const changedFileResult = await processApprovedImportJob(changedFile); assert.equal(changedFileResult.status, "FAILED"); assert.equal(await prisma.student.count({ where: { prn: "G196-5" } }), 0);

    const csv = `${studentHeader}\n${Array.from({ length: 21 }, (_, i) => studentRow(100 + i)).join("\n")}\n`;
    const recoveryJob = await job(admin, "STUDENT", csv, 10); await approve(admin, recoveryJob, studentMap);
    await prisma.$executeRawUnsafe(`CREATE TRIGGER g196_abort_later_chunk BEFORE INSERT ON "Student" WHEN NEW."prn"='G196-110' BEGIN SELECT RAISE(ABORT,'synthetic later chunk fault'); END`);
    const failureMeasured = await measure(recoveryJob);
    const failedLater = failureMeasured.result;
    assert.equal(failedLater.status, "RETRY_WAIT"); assert.equal(failedLater.insertedRows, 10); assert.equal(failedLater.nextRowNumber, 11);
    assert.equal(await prisma.student.count({ where: { prn: "G196-100" } }), 1); assert.equal(await prisma.student.count({ where: { prn: "G196-110" } }), 0);
    await prisma.$executeRawUnsafe("DROP TRIGGER g196_abort_later_chunk");
    await prisma.$executeRaw`UPDATE "ImportJob" SET "retryAfter"=${new Date(Date.now() - 1000)} WHERE "id"=${recoveryJob}`;
    const resumeMeasured = await measure(recoveryJob); const resumed = resumeMeasured.result; assert.equal(resumed.status, "COMPLETED"); assert.equal(resumed.insertedRows, 21); assert.equal(resumed.processedRows, 21);
    assert.equal(await prisma.student.count({ where: { prn: { in: Array.from({ length: 21 }, (_, i) => `G196-${100 + i}`) } } }), 21);
    const outcomeCounts = await prisma.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*) AS count FROM "ImportRowOutcome" WHERE "jobId"=${recoveryJob} AND "status"='COMMITTED'`;
    const chunkCounts = await prisma.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*) AS count FROM "ImportChunk" WHERE "jobId"=${recoveryJob} AND "status"='COMMITTED'`;
    assert.equal(Number(outcomeCounts[0].count), 21); assert.equal(Number(chunkCounts[0].count), 3);
    measurements.push({ rows: 21, inserted: resumed.insertedRows, duplicates: resumed.duplicateRows, rejected: resumed.rejectedRows, chunks: Number(chunkCounts[0].count), elapsedMs: failureMeasured.elapsedMs + resumeMeasured.elapsedMs, rssBefore: failureMeasured.rssBefore, rssAfter: resumeMeasured.rssAfter, sampledPeakRss: Math.max(failureMeasured.sampledPeakRss, resumeMeasured.sampledPeakRss) });

    const staleJob = await job(admin, "STUDENT", `${studentHeader}\n${studentRow(999)}\n`); await approve(admin, staleJob, studentMap);
    const staleWorker = new ImportWorkerOwnership(); const lease = await staleWorker.claimJob(staleJob); assert.ok(lease);
    const freshWorker = new ImportWorkerOwnership(); const reclaimed = await freshWorker.claimJob(staleJob, new Date(lease!.leaseExpiresAt.getTime() + 1)); assert.ok(reclaimed); assert.ok(reclaimed!.fencingToken > lease!.fencingToken);
    let staleWriteRan = false;
    await assert.rejects(staleWorker.commitChunk({ lease: lease!, chunkNumber: 1, firstRowNumber: 1, lastRowNumber: 1, outcomes: [{ rowNumber: 1, status: "COMMITTED" }], applyDestinationWrites: async (tx) => { staleWriteRan = true; await tx.student.create({ data: { prn: "G196-999", rollNumber: "G196-R-999", fullName: "Stale", email: "g196-999@example.test", phone: "+91-9876543210", dob: new Date("2005-01-02Z") } }); } }));
    assert.equal(staleWriteRan, false);
    assert.equal(await prisma.student.count({ where: { prn: "G196-999" } }), 0);
    const current = await findImportJob(staleJob); assert.equal(current.status, "PROCESSING");
    const reclaimedStudentId = uid("reclaimed-student");
    await freshWorker.commitChunk({ lease: reclaimed!, chunkNumber: 1, firstRowNumber: 1, lastRowNumber: 1, outcomes: [{ rowNumber: 1, status: "COMMITTED", targetEntityType: "STUDENT", targetEntityId: reclaimedStudentId }], applyDestinationWrites: async (tx) => {
      const studentId = reclaimedStudentId;
      await tx.student.create({ data: { id: studentId, prn: "G196-999", rollNumber: "G196-R-999", fullName: "Reclaimed", email: "g196-999@example.test", phone: "+91-9876543210", dob: new Date("2005-01-02Z") } });
      await tx.enrolment.create({ data: { studentId, academicYearId: yearId, programmeId, semesterId, divisionId, status: "ENROLLED" } });
    } });
    assert.equal((await freshWorker.finish(reclaimed!)).status, "COMPLETED");
    assert.equal(await prisma.student.count({ where: { prn: "G196-999" } }), 1);

    const cancelDuringJob = await job(admin, "STUDENT", `${studentHeader}\n${Array.from({ length: 11 }, (_, i) => studentRow(200 + i)).join("\n")}\n`, 10);
    await approve(admin, cancelDuringJob, studentMap);
    const cancelWorker = new ImportWorkerOwnership(); const cancelLease = await cancelWorker.claimJob(cancelDuringJob); assert.ok(cancelLease);
    await cancelWorker.commitChunk({ lease: cancelLease!, chunkNumber: 1, firstRowNumber: 1, lastRowNumber: 10, outcomes: Array.from({ length: 10 }, (_, i) => ({ rowNumber: i + 1, status: "REJECTED" as const, errorCode: "CANCEL_TEST", safeMessage: "Synthetic cancellation boundary test." })) });
    assert.equal((await requestImportCancellation(admin, cancelDuringJob)).status, "CANCEL_REQUESTED");
    await assert.rejects(cancelWorker.commitChunk({ lease: cancelLease!, chunkNumber: 2, firstRowNumber: 11, lastRowNumber: 11, outcomes: [{ rowNumber: 11, status: "REJECTED", errorCode: "CANCEL_TEST" }] }));
    const cancelled = await (await import("../src/lib/services/importJobLifecycle")).finishImportCancellation({ jobId: cancelDuringJob, workerId: cancelLease!.workerId, fencingToken: cancelLease!.fencingToken });
    assert.equal(cancelled.status, "CANCELLED"); assert.equal(cancelled.nextRowNumber, 11);

    const cancelledJob = await job(admin, "STUDENT", `${studentHeader}\n${studentRow(998)}\n`); await approve(admin, cancelledJob, studentMap);
    assert.equal((await requestImportCancellation(admin, cancelledJob)).status, "CANCELLED");
    await assert.rejects(processApprovedImportJob(cancelledJob)); assert.equal(await prisma.student.count({ where: { prn: "G196-998" } }), 0);

    for (const count of [1_000, 10_000, 25_000]) {
      const csvRows = `${studentHeader}\n${Array.from({ length: count }, (_, i) => studentRow(10_000 + count * 100 + i)).join("\n")}\n`;
      const jobId = await job(admin, "STUDENT", csvRows, 100);
      await approve(admin, jobId, studentMap);
      const measured = await measure(jobId); const result = measured.result;
      assert.equal(result.status, "COMPLETED"); assert.equal(result.insertedRows, count); assert.equal(result.processedRows, count);
      const chunks = await prisma.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*) AS count FROM "ImportChunk" WHERE "jobId"=${jobId} AND "status"='COMMITTED'`;
      measurements.push({ rows: count, inserted: result.insertedRows, duplicates: result.duplicateRows, rejected: result.rejectedRows, chunks: Number(chunks[0].count), elapsedMs: measured.elapsedMs, rssBefore: measured.rssBefore, rssAfter: measured.rssAfter, sampledPeakRss: measured.sampledPeakRss });
    }
    assert.ok(stageRoot.startsWith(path.dirname(dbPath)));
    assert.equal((await prisma.$queryRaw<Array<{ integrity_check: string }>>`PRAGMA integrity_check`)[0].integrity_check, "ok");
    assert.deepEqual(await prisma.$queryRaw`PRAGMA foreign_key_check`, []);
    console.log(JSON.stringify({ measurements, integrity: "ok", foreignKeys: 0, stageRoot }, null, 2));
  } finally { await prisma.$disconnect(); }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
