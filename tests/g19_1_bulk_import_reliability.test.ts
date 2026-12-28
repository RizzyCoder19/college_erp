import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";

const target = process.env.G191_TEST_DATABASE_PATH;
assert.ok(target && process.env.APP_ENV === "test" && process.env.NODE_ENV !== "production");
const dbPath = fs.realpathSync(target);
assert.equal(path.dirname(path.dirname(dbPath)), fs.realpathSync(os.tmpdir()));
assert.match(path.basename(path.dirname(dbPath)), /^campusos-g63-[a-f0-9]{32}$/);
assert.equal(path.basename(dbPath), "g63_fixture.db");
assert.equal(process.env.DATABASE_URL?.replaceAll("\\", "/"), `file:${dbPath.replaceAll("\\", "/")}`);

async function main() {
  const { default: prisma } = await import("../src/lib/db");
  const connected = await prisma.$queryRaw<Array<{ file: string }>>`PRAGMA database_list`;
  assert.equal(fs.realpathSync(connected.find(row => row.file)?.file ?? ""), dbPath);
  const { createSession } = await import("../src/lib/auth/session");
  const { setTestSessionToken } = await import("../src/lib/auth/guards");
  const { bulkImportStudentsAction, bulkImportFacultyAction } = await import("../src/lib/actions/bulkImport");
  const session = await createSession("admin");
  setTestSessionToken(session.token);
  const year = await prisma.academicYear.findUniqueOrThrow({ where: { id: "ay0" } });
  const division = await prisma.division.findUniqueOrThrow({ where: { id: "d3-1" } });
  const semester = await prisma.semester.findUniqueOrThrow({ where: { id: "s3-1" } });
  const studentMapping = {
    prn: "PRN", rollNumber: "Roll", fullName: "Name", email: "Email", phone: "Phone",
    programmeCode: "Programme", academicYearCode: "Year", semesterNumber: "Semester", divisionName: "Division",
  };
  const facultyMapping = {
    employeeId: "Employee", fullName: "Name", email: "Email", phone: "Phone", departmentCode: "Department", designation: "Designation",
  };
  const results: Array<Record<string, unknown>> = [];
  async function check(name: string, run: () => Promise<Record<string, unknown> | void>) {
    try { results.push({ name, pass: true, ...(await run()) }); }
    catch (error) { results.push({ name, pass: false, error: error instanceof Error ? error.message : String(error) }); }
  }
  function csvRows(prefix: string, count: number) {
    const lines = ["PRN,Roll,Name,Email,Phone,Programme,Year,Semester,Division"];
    for (let i = 0; i < count; i++) {
      const id = String(i).padStart(5, "0");
      lines.push(`${prefix}-P-${id},${prefix}-R-${id},${prefix} Synthetic Learner ${id},${prefix.toLowerCase()}-${id}@example.test,9000000000,BSCIT,${year.code},${semester.semesterNumber},${division.name}`);
    }
    return lines.join("\n");
  }

  try {
    await check("student-split-identity-match-is-conflict-not-idempotent-replay", async () => {
      await prisma.student.create({ data: { prn: "SPLIT-PRN-A", rollNumber: "SPLIT-ROLL-A", fullName: "Synthetic Existing A", email: "split-a@example.test", phone: "9000000001", dob: new Date("2000-01-01") } });
      await prisma.student.create({ data: { prn: "SPLIT-PRN-B", rollNumber: "SPLIT-ROLL-B", fullName: "Synthetic Existing B", email: "split-b@example.test", phone: "9000000002", dob: new Date("2000-01-01") } });
      const before = await prisma.student.count();
      const response = await bulkImportStudentsAction({
        fileName: "split-student.csv",
        csvText: `${Object.values(studentMapping).join(",")}\nSPLIT-PRN-A,SPLIT-ROLL-B,Split Identity,split-b@example.test,9000000003,BSCIT,${year.code},${semester.semesterNumber},${division.name}`,
        mapping: studentMapping,
        origin: "INSTITUTIONAL_DEMONSTRATION",
        dryRun: false,
      });
      assert.equal(response.success, true);
      assert.equal(response.data?.skippedDuplicateCount, 0);
      assert.equal(response.data?.insertedCount, 0);
      assert.ok(response.data?.errors.some(error => error.code === "CONFLICTING_DUPLICATE"));
      assert.equal(await prisma.student.count(), before);
    });

    await check("faculty-split-identity-match-is-conflict-not-idempotent-replay", async () => {
      await prisma.staff.create({ data: { employeeId: "SPLIT-EMP-A", fullName: "Synthetic Faculty A", email: "split-fac-a@example.test", phone: "9000000004", designation: "Faculty", category: "TEACHING", departmentId: "dep", dateOfJoining: new Date("2020-01-01") } });
      await prisma.staff.create({ data: { employeeId: "SPLIT-EMP-B", fullName: "Synthetic Faculty B", email: "split-fac-b@example.test", phone: "9000000005", designation: "Faculty", category: "TEACHING", departmentId: "dep", dateOfJoining: new Date("2020-01-01") } });
      const before = await prisma.staff.count();
      const response = await bulkImportFacultyAction({
        fileName: "split-faculty.csv",
        csvText: `${Object.values(facultyMapping).join(",")}\nSPLIT-EMP-A,Split Faculty,split-fac-b@example.test,9000000006,TEST,Faculty`,
        mapping: facultyMapping,
        origin: "INSTITUTIONAL_DEMONSTRATION",
        dryRun: false,
      });
      assert.equal(response.success, true);
      assert.equal(response.data?.skippedDuplicateCount, 0);
      assert.equal(response.data?.insertedCount, 0);
      assert.ok(response.data?.errors.some(error => error.code === "CONFLICTING_DUPLICATE"));
      assert.equal(await prisma.staff.count(), before);
    });

    for (const size of [1_000, 2_500, 10_000]) {
      await check(`student-import-${size}-rows`, async () => {
        const csvText = csvRows(`G191-${size}`, size);
        let observedRssPeak = process.memoryUsage().rss;
        const sampler = setInterval(() => { observedRssPeak = Math.max(observedRssPeak, process.memoryUsage().rss); }, 10);
        const start = performance.now();
        let response;
        try {
          response = await bulkImportStudentsAction({
            fileName: `synthetic-${size}.csv`, csvText, mapping: studentMapping,
            origin: "INSTITUTIONAL_DEMONSTRATION", dryRun: false, chunkSize: 100,
          });
        } finally { clearInterval(sampler); }
        const elapsedMs = Math.round(performance.now() - start);
        assert.equal(response?.success, true, response?.error);
        assert.equal(response.data?.insertedCount, size);
        assert.equal(response.data?.failedCount, 0);
        assert.equal(response.data?.chunksProcessed, Math.ceil(size / 100));
        assert.equal(await prisma.student.count({ where: { prn: { startsWith: `G191-${size}-P-` } } }), size);
        assert.equal(await prisma.enrolment.count({ where: { student: { prn: { startsWith: `G191-${size}-P-` } } } }), size);
        const integrity = await prisma.$queryRaw<Array<{ integrity_check: string }>>`PRAGMA integrity_check`;
        assert.equal(integrity[0].integrity_check, "ok");
        assert.deepEqual(await prisma.$queryRaw`PRAGMA foreign_key_check`, []);
        return { rows: size, elapsedMs, chunks: response.data.chunksProcessed, peakObservedRssMiB: Math.round(observedRssPeak / 1024 / 1024), csvBytes: Buffer.byteLength(csvText) };
      });
    }

    await check("later-chunk-failure-keeps-earlier-commit-and-retry-completes-without-duplicates", async () => {
      const prefix = "G191-FAILURE";
      const csvText = csvRows(prefix, 20);
      await prisma.$executeRawUnsafe(`CREATE TRIGGER g191_fail_later_chunk BEFORE INSERT ON Student WHEN NEW.fullName='G191-FAILURE Synthetic Learner 00010' BEGIN SELECT RAISE(ABORT, 'synthetic later chunk fault'); END`);
      let failedResponse;
      try {
        failedResponse = await bulkImportStudentsAction({ fileName: "failure.csv", csvText, mapping: studentMapping, origin: "INSTITUTIONAL_DEMONSTRATION", dryRun: false, chunkSize: 10 });
      } finally {
        await prisma.$executeRawUnsafe("DROP TRIGGER IF EXISTS g191_fail_later_chunk");
      }
      assert.equal(failedResponse?.success, true);
      assert.equal(failedResponse.data?.insertedCount, 10);
      assert.equal(failedResponse.data?.rolledBackChunks, 1);
      assert.equal(await prisma.student.count({ where: { prn: { startsWith: `${prefix}-P-` } } }), 10);
      const retry = await bulkImportStudentsAction({ fileName: "failure.csv", csvText, mapping: studentMapping, origin: "INSTITUTIONAL_DEMONSTRATION", dryRun: false, chunkSize: 10 });
      assert.equal(retry.success, true);
      assert.equal(retry.data?.insertedCount, 10);
      assert.equal(retry.data?.skippedDuplicateCount, 10);
      assert.equal(await prisma.student.count({ where: { prn: { startsWith: `${prefix}-P-` } } }), 20);
      assert.equal(await prisma.enrolment.count({ where: { student: { prn: { startsWith: `${prefix}-P-` } } } }), 20);
    });

    await check("foreign-key-and-integrity-final", async () => {
      const integrity = await prisma.$queryRaw<Array<{ integrity_check: string }>>`PRAGMA integrity_check`;
      assert.equal(integrity[0].integrity_check, "ok");
      assert.deepEqual(await prisma.$queryRaw`PRAGMA foreign_key_check`, []);
    });
  } finally {
    setTestSessionToken(null);
    await prisma.$disconnect();
  }
  const evidence = process.env.G191_EVIDENCE_PATH;
  if (evidence) {
    assert.equal(path.dirname(path.resolve(evidence)), path.dirname(dbPath));
    fs.writeFileSync(evidence, JSON.stringify(results, null, 2));
  }
  console.log(JSON.stringify(results, null, 2));
  console.log(`PASS=${results.filter(row => row.pass === true).length} FAIL=${results.filter(row => row.pass === false).length}`);
  if (results.some(row => row.pass === false)) process.exitCode = 1;
}

main().catch(error => { console.error(error); process.exitCode = 1; });
