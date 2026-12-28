import { restoreBackupToStaging } from "../src/lib/backup/restoreService";

async function main() {
  const backupPath = process.argv[2];
  const stagingDir = process.argv[3];
  if (!backupPath) {
    console.error("Usage: npx tsx scripts/restore_database_staging.ts <backup.db> [stagingDir]");
    process.exit(1);
  }
  const report = await restoreBackupToStaging({
    backupPath,
    stagingDir,
    requireMetadata: true,
  });
  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error("STAGING_RESTORE_FAILED:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
