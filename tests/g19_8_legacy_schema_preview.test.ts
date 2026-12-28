import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import prisma from "../src/lib/db";
import { createImportJob, approveImportJob, findImportJob, queueApprovedImportJob } from "../src/lib/services/importJobLifecycle";
import { getImportPreview, validateImportMapping } from "../src/lib/services/importPreviewService";
import { stageImportCsv } from "../src/lib/services/privateImportFileStaging";

async function main() {
  const dbPath = process.env.G198_TEST_DATABASE_PATH;
  assert.ok(dbPath && process.env.APP_ENV === "test");
  const actual = (await prisma.$queryRaw<Array<{ file: string }>>`PRAGMA database_list`).find((row) => row.file)?.file;
  assert.ok(actual);
  assert.equal(fs.realpathSync(actual), fs.realpathSync(dbPath));
  const columns = await prisma.$queryRaw<Array<{ name: string }>>`PRAGMA table_info("ImportJob")`;
  assert.ok(!columns.some((column) => column.name === "validationRejectedRows"), "fixture models the pre-G.19.8 database schema");

  const uid = (prefix: string) => `g198_legacy_${prefix}_${crypto.randomUUID().replaceAll("-", "")}`;
  const adminId = uid("admin");
  await prisma.userAccount.create({ data: { id: adminId, email: `${adminId}@example.test`, passwordHash: "synthetic-unused", salt: "synthetic", fullName: "Synthetic Legacy Schema Admin", role: "SYSTEM_ADMIN" } });
  const yearId = uid("year"), departmentId = uid("department"), programmeId = uid("programme"), semesterId = uid("semester"), divisionId = uid("division");
  await prisma.academicYear.create({ data: { id: yearId, code: "G198-OLD-AY", name: "Synthetic Legacy Year", startDate: new Date("2026-01-01Z"), endDate: new Date("2026-12-31Z"), isCurrent: true, status: "ACTIVE" } });
  await prisma.department.create({ data: { id: departmentId, code: "G198OLD", name: "Synthetic Legacy Department" } });
  await prisma.programme.create({ data: { id: programmeId, code: "BSCIT", name: "Synthetic Legacy IT", degreeLevel: "UNDERGRADUATE", departmentId } });
  await prisma.semester.create({ data: { id: semesterId, programmeId, semesterNumber: 1, termType: "ODD" } });
  await prisma.division.create({ data: { id: divisionId, semesterId, name: "A" } });

  const id = await createImportJob({ actorId: adminId, entityType: "STUDENT", sourceFileName: "legacy-preview.csv", idempotencyKey: uid("idempotency") });
  const csv = "PRN,Roll,Name,Email,Phone,Programme,Year,Semester,Division\nG198-OLD-1,R-OLD-1,Valid Student,valid@example.test,+91-9876543210,BSCIT,G198-OLD-AY,1,A\nG198-OLD-2,R-OLD-2,Invalid Student,invalid@example.test,+91-9876543210,NO-SUCH-PROGRAMME,G198-OLD-AY,1,A\n";
  await stageImportCsv({ actorId: adminId, jobId: id.id, fileName: "legacy-preview.csv", contentType: "text/csv", body: new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(new TextEncoder().encode(csv)); controller.close(); } }) });
  const mapping = { prn: "PRN", rollNumber: "Roll", fullName: "Name", email: "Email", phone: "Phone", programmeCode: "Programme", academicYearCode: "Year", semesterNumber: "Semester", divisionName: "Division" };
  const preview = await validateImportMapping(adminId, id.id, mapping);
  assert.equal(preview.counts.totalRows, 2);
  assert.equal(preview.counts.readyRows, 1);
  assert.equal(preview.counts.rejectedRows, 1);
  const saved = await findImportJob(id.id);
  assert.equal(saved.validationRejectedRows, 1, "legacy count is derived from timestamped persisted validation outcomes");
  const reopened = await getImportPreview(adminId, id.id, 0);
  assert.equal(reopened.counts?.rejectedRows, 1);
  await approveImportJob({ actorId: adminId, jobId: id.id, expectedPreviewFingerprint: preview.previewFingerprint! });
  await queueApprovedImportJob(adminId, id.id);
  assert.equal((await findImportJob(id.id)).validationRejectedRows, 1, "queueing does not erase legacy-schema validation totals");
  const integrity = await prisma.$queryRaw<Array<{ integrity_check: string }>>`PRAGMA integrity_check`;
  const foreignKeys = await prisma.$queryRaw<Array<Record<string, unknown>>>`PRAGMA foreign_key_check`;
  assert.equal(integrity[0]?.integrity_check, "ok");
  assert.equal(foreignKeys.length, 0);
  console.log(JSON.stringify({ result: "G19.8 legacy-schema preview PASS", dbPath, totalRows: saved.totalRows, readyRows: saved.readyRows, validationRejectedRows: saved.validationRejectedRows, integrity: integrity[0]?.integrity_check, foreignKeyViolations: foreignKeys.length }));
  await prisma.$disconnect();
}

main().catch(async (error) => { console.error(error); await prisma.$disconnect(); process.exitCode = 1; });
