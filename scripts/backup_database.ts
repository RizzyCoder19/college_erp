import os from "node:os";
import path from "node:path";
import { applyBackupRetention, createVerifiedBackup } from "../src/lib/backup/backupService";

function main() {
  const backupDir =
    process.env.CAMPUSOS_BACKUP_DIR?.trim() ||
    path.join(os.homedir(), "CampusOS-Backups");

  const dailyKeep = Number(process.env.CAMPUSOS_BACKUP_DAILY_KEEP ?? 7);
  const weeklyKeep = Number(process.env.CAMPUSOS_BACKUP_WEEKLY_KEEP ?? 4);
  const maxBackups = Number(process.env.CAMPUSOS_BACKUP_MAX_KEEP ?? 14);

  const created = createVerifiedBackup({
    databaseUrl: process.env.DATABASE_URL ?? "file:./dev.db",
    backupDir,
  });

  const retention = applyBackupRetention({
    backupDir,
    dailyKeep,
    weeklyKeep,
    maxBackups,
    activeBackupFileName: created.metadata.fileName,
  });

  console.log(
    JSON.stringify(
      {
        status: "PASS",
        backupPath: created.backupPath,
        metadataPath: created.metadataPath,
        sha256: created.metadata.sha256,
        sizeBytes: created.metadata.sizeBytes,
        retention,
      },
      null,
      2
    )
  );
}

try {
  main();
} catch (err) {
  console.error("BACKUP_FAILED:", err instanceof Error ? err.message : String(err));
  process.exit(1);
}
