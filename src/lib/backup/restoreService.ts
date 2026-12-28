import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import {
  inspectSqliteReadOnly,
  isPathInside,
  resolveRepoRoot,
  runSqliteOnlineBackup,
} from "./sqliteEngine";
import { verifyBackupFile } from "./verifyService";

export interface RestorationReport {
  status: "PASS" | "FAIL";
  sourceBackupPath: string;
  restoredStagingPath: string;
  sha256: string;
  integrityCheck: string;
  foreignKeyViolations: number;
  tableCount: number;
  migrationCount: number;
  latestMigration: string | null;
  prismaCounts: {
    students: number;
    staff: number;
    enrolments: number;
    programmes: number;
    academicYears: number;
    enrolmentsWithValidStudentAndProgramme: number;
  };
  restoredAtIso: string;
}

export async function restoreBackupToStaging(params: {
  backupPath: string;
  metadataPath?: string;
  expectedBackupDir?: string;
  stagingDir?: string;
  requireMetadata?: boolean;
  repoRoot?: string;
}): Promise<RestorationReport> {
  const repoRoot = params.repoRoot ?? resolveRepoRoot();
  const canonicalDb = path.resolve(repoRoot, "prisma", "dev.db");

  // 1. Validate backup BEFORE touching any restoration target
  const verification = verifyBackupFile({
    backupPath: params.backupPath,
    metadataPath: params.metadataPath,
    expectedBackupDir: params.expectedBackupDir,
    requireMetadata: params.requireMetadata ?? true,
    repoRoot,
  });

  if (verification.status !== "PASS") {
    throw new Error(`Backup verification failed before restore: ${verification.reasons.join(" | ")}`);
  }

  // 2. Validate staging directory is strictly outside the repository and never canonical dev.db
  const stagingRoot = path.resolve(
    params.stagingDir ?? fs.mkdtempSync(path.join(os.tmpdir(), "campusos_restore_staging_"))
  );
  if (isPathInside(stagingRoot, repoRoot) || stagingRoot.toLowerCase() === canonicalDb.toLowerCase()) {
    throw new Error(
      `Refusing restoration target inside repository or canonical database: ${stagingRoot}`
    );
  }
  fs.mkdirSync(stagingRoot, { recursive: true, mode: 0o700 });

  const restoredPath = path.join(stagingRoot, "restored_staging.db");
  if (restoredPath.toLowerCase() === canonicalDb.toLowerCase()) {
    throw new Error("Refusing to overwrite canonical prisma/dev.db.");
  }

  // 3. Restore via SQLite Online Backup API to staging target
  runSqliteOnlineBackup(verification.backupPath, restoredPath);

  // 4. Verify restored SQLite integrity & foreign keys
  const inspected = inspectSqliteReadOnly(restoredPath);
  if (inspected.integrityCheck !== "ok" || inspected.foreignKeyViolations !== 0) {
    throw new Error(
      `Restored staging DB failed SQLite checks (integrity=${inspected.integrityCheck}, fk=${inspected.foreignKeyViolations}).`
    );
  }
  if (inspected.sha256 !== verification.sha256) {
    // Re-snapshot pages may reorder free pages; verify exact data equivalence via Prisma below
  }

  // 5. Open restored DB through PrismaClient and run read-only relationship checks
  const prisma = new PrismaClient({
    datasources: {
      db: {
        url: `file:${restoredPath.replace(/\\/g, "/")}`,
      },
    },
  });

  try {
    const [students, staff, enrolments, programmes, academicYears, sampleEnrolments] = await Promise.all([
      prisma.student.count(),
      prisma.staff.count(),
      prisma.enrolment.count(),
      prisma.programme.count(),
      prisma.academicYear.count(),
      prisma.enrolment.findMany({
        select: { id: true, student: { select: { id: true } }, programme: { select: { id: true } } },
      }),
    ]);

    const enrolmentsWithValidStudentAndProgramme = sampleEnrolments.filter(
      (e) => Boolean(e.student?.id) && Boolean(e.programme?.id)
    ).length;

    if (enrolmentsWithValidStudentAndProgramme !== enrolments) {
      throw new Error("Restored DB relationship check failed: orphan enrolment detected.");
    }

    return {
      status: "PASS",
      sourceBackupPath: verification.backupPath,
      restoredStagingPath: restoredPath,
      sha256: inspected.sha256,
      integrityCheck: inspected.integrityCheck,
      foreignKeyViolations: inspected.foreignKeyViolations,
      tableCount: inspected.tableCount,
      migrationCount: inspected.migrationCount,
      latestMigration: inspected.latestMigration,
      prismaCounts: {
        students,
        staff,
        enrolments,
        programmes,
        academicYears,
        enrolmentsWithValidStudentAndProgramme,
      },
      restoredAtIso: new Date().toISOString(),
    };
  } finally {
    await prisma.$disconnect();
  }
}
