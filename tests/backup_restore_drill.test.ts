import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { applyBackupRetention, createVerifiedBackup } from "../src/lib/backup/backupService";
import { restoreBackupToStaging } from "../src/lib/backup/restoreService";
import { computeFileSha256 } from "../src/lib/backup/sqliteEngine";
import { verifyBackupFile } from "../src/lib/backup/verifyService";

async function main() {
  const workRoot = fs.mkdtempSync(path.join(os.tmpdir(), "campusos_dr_drill_"));
  const sourceCopy = path.join(workRoot, "source_disposable.db");
  const backupDir = path.join(workRoot, "backups");
  const stagingDir = path.join(workRoot, "staging_restore");
  fs.copyFileSync(path.resolve(process.cwd(), "prisma", "dev.db"), sourceCopy);

  const sourceShaBefore = computeFileSha256(sourceCopy);
  const sourceUrl = `file:${sourceCopy.replace(/\\/g, "/")}`;
  let passed = 0;

  try {
    // 1. Invalid source & in-repo directory rejection
    assert.throws(() =>
      createVerifiedBackup({
        databaseUrl: sourceUrl, // not canonical dev.db without allowDisposableSource
        backupDir,
      })
    );
    assert.throws(() =>
      createVerifiedBackup({
        databaseUrl: sourceUrl,
        allowDisposableSource: true,
        backupDir: path.resolve(process.cwd(), "prisma", "bad_backups"),
      })
    );
    passed += 1;
    console.log("PASS: Invalid source path & in-repo backup directory rejected");

    // 2. Successful consistent backup + unique filenames
    const b1 = createVerifiedBackup({
      databaseUrl: sourceUrl,
      allowDisposableSource: true,
      backupDir,
    });
    const b2 = createVerifiedBackup({
      databaseUrl: sourceUrl,
      allowDisposableSource: true,
      backupDir,
    });
    assert.notEqual(b1.backupPath, b2.backupPath);
    assert.equal(b1.metadata.verified, true);
    assert.equal(b1.metadata.integrityCheck, "ok");
    assert.equal(b1.metadata.foreignKeyViolations, 0);
    passed += 1;
    console.log("PASS: Consistent SQLite Online Backup created with unique filenames");

    // 3. Independent verification PASS
    const verPass = verifyBackupFile({
      backupPath: b1.backupPath,
      expectedBackupDir: backupDir,
      requireMetadata: true,
    });
    assert.equal(verPass.status, "PASS");
    assert.equal(verPass.sha256, b1.metadata.sha256);
    passed += 1;
    console.log("PASS: Independent backup verification passed");

    // 4. Concurrent backup prevention via lockfile
    const lockPath = path.join(backupDir, ".campusos_backup.lock");
    fs.writeFileSync(lockPath, "{}");
    assert.throws(
      () =>
        createVerifiedBackup({
          databaseUrl: sourceUrl,
          allowDisposableSource: true,
          backupDir,
        }),
      /Concurrent backup/
    );
    fs.rmSync(lockPath, { force: true });

    // 5. Insufficient storage rejection
    assert.throws(
      () =>
        createVerifiedBackup({
          databaseUrl: sourceUrl,
          allowDisposableSource: true,
          backupDir,
          minFreeBytesOverride: Number.MAX_SAFE_INTEGER,
        }),
      /Insufficient storage/
    );
    passed += 1;
    console.log("PASS: Concurrent job lock & insufficient storage fail safely");

    // 6. Genuine Restore Drill + Prisma relationship verification + Independence
    const restoreReport = await restoreBackupToStaging({
      backupPath: b2.backupPath,
      expectedBackupDir: backupDir,
      stagingDir,
      requireMetadata: true,
    });
    assert.equal(restoreReport.status, "PASS");
    assert.equal(restoreReport.integrityCheck, "ok");
    assert.equal(restoreReport.foreignKeyViolations, 0);
    assert.equal(
      restoreReport.prismaCounts.enrolmentsWithValidStudentAndProgramme,
      restoreReport.prismaCounts.enrolments
    );

    const srcPrisma = new PrismaClient({ datasources: { db: { url: sourceUrl } } });
    const srcStudents = await srcPrisma.student.count();
    const srcStaff = await srcPrisma.staff.count();
    assert.equal(restoreReport.prismaCounts.students, srcStudents);
    assert.equal(restoreReport.prismaCounts.staff, srcStaff);
    await srcPrisma.$disconnect();

    // Refuse in-repo staging target
    await assert.rejects(() =>
      restoreBackupToStaging({
        backupPath: b2.backupPath,
        stagingDir: path.resolve(process.cwd(), "prisma"),
      })
    );

    // Confirm independence: mutate restored staging DB, verify source DB unchanged
    const restoredPrisma = new PrismaClient({
      datasources: { db: { url: `file:${restoreReport.restoredStagingPath.replace(/\\/g, "/")}` } },
    });
    await restoredPrisma.$executeRawUnsafe(`DELETE FROM "Session"`);
    await restoredPrisma.$disconnect();
    assert.equal(computeFileSha256(sourceCopy), sourceShaBefore);
    passed += 1;
    console.log("PASS: Genuine staged restore drill, Prisma counts, & source independence");

    // 7. Corrupted backup, checksum mismatch & missing backup rejection
    const corruptDb = path.join(backupDir, "corrupt_test.db");
    fs.writeFileSync(corruptDb, Buffer.alloc(8192, 0xff));
    const corruptCheck = verifyBackupFile({ backupPath: corruptDb, requireMetadata: false });
    assert.equal(corruptCheck.status, "FAIL");
    await assert.rejects(() =>
      restoreBackupToStaging({ backupPath: corruptDb, requireMetadata: false })
    );

    const tamperedMetaPath = `${b1.backupPath}.meta.json`;
    const origMeta = fs.readFileSync(tamperedMetaPath, "utf-8");
    const parsedMeta = JSON.parse(origMeta);
    parsedMeta.sha256 = "0".repeat(64);
    fs.writeFileSync(tamperedMetaPath, JSON.stringify(parsedMeta));
    assert.equal(verifyBackupFile({ backupPath: b1.backupPath, requireMetadata: true }).status, "FAIL");
    fs.writeFileSync(tamperedMetaPath, origMeta);

    await assert.rejects(() =>
      restoreBackupToStaging({ backupPath: path.join(backupDir, "missing.db"), requireMetadata: false })
    );
    passed += 1;
    console.log("PASS: Corrupted backup, checksum mismatch, and missing backup rejected");

    // 8. Retention, last-known-good protection, & unknown file preservation
    const unknownFile = path.join(backupDir, "do_not_delete_notes.txt");
    fs.writeFileSync(unknownFile, "operator note");
    const retention = applyBackupRetention({
      backupDir,
      dailyKeep: 1,
      weeklyKeep: 1,
      maxBackups: 1,
    });
    assert.equal(retention.kept.length, 1);
    assert.equal(retention.lastKnownGood, path.basename(b2.backupPath));
    assert.equal(fs.existsSync(unknownFile), true);
    assert.equal(computeFileSha256(sourceCopy), sourceShaBefore);
    passed += 1;
    console.log("PASS: Retention preserves last-known-good & unknown files without touching source");

    console.log(`ALL BACKUP & DR DRILL TESTS PASSED: ${passed}/${passed}`);
  } finally {
    fs.rmSync(workRoot, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
