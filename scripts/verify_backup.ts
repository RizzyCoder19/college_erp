import { verifyBackupFile } from "../src/lib/backup/verifyService";

function main() {
  const backupPath = process.argv[2];
  if (!backupPath) {
    console.error("Usage: npx tsx scripts/verify_backup.ts <path-to-backup.db>");
    process.exit(1);
  }
  const result = verifyBackupFile({
    backupPath,
    requireMetadata: true,
  });
  console.log(JSON.stringify(result, null, 2));
  if (result.status !== "PASS") {
    process.exit(1);
  }
}

main();
