# RPIHM CampusOS — Database Backup, Verification, Restoration & Disaster Recovery

**Status:** Implemented & Drill-Verified (Disposable Copy) • **Production Schedule:** Not Activated (Awaiting Institutional Approval)  
**Canonical Database:** `G:\rpihm-campusos\prisma\dev.db` (SQLite, `journal_mode=delete`)

---

## 1. Architecture & Backup Method
- **Engine (`src/lib/backup/sqliteEngine.ts`):** Uses the **SQLite Online Backup API** (`sqlite3.Connection.backup()`) from a read-only source URI (`file:<path>?mode=ro`) into a temporary `.tmp_` file, followed by pre-finalization verification and atomic `renameSync`. This avoids raw file-copy corruption while the Next.js server is running and works across both `DELETE` and `WAL` journal modes.
- **Maintenance Window Note:** For large production write bursts or major schema migrations, stop the application process briefly before running a pre-migration snapshot so no in-flight HTTP writes occur between checkpoint and restart.
- **Strict Path Safety:** Refuses any source DB other than canonical `prisma/dev.db` (unless `allowDisposableSource: true` in drills/tests), refuses backup directories or restore staging directories inside `G:\rpihm-campusos`, rejects symlinks, and checks available disk space before writing.

## 2. Commands
- **Create Verified Backup & Apply Retention:**
  ```powershell
  $env:CAMPUSOS_BACKUP_DIR="D:\CampusOS-Backups"
  npx tsx scripts/backup_database.ts
  ```
- **Independent Read-Only Verification:**
  ```powershell
  npx tsx scripts/verify_backup.ts "D:\CampusOS-Backups\campusos_dev_YYYYMMDD_HHMMSS_mmm_xxxxxx.db"
  ```
- **Safe Staged Restoration (Outside Repository Only):**
  ```powershell
  npx tsx scripts/restore_database_staging.ts "D:\CampusOS-Backups\campusos_dev_YYYYMMDD_HHMMSS_mmm_xxxxxx.db"
  ```

## 3. Verification & Retention Rules
- Every backup records `.meta.json` containing `timestampIso`, `sizeBytes`, `sha256`, `method`, `integrityCheck`, `foreignKeyViolations`, `tableCount`, `migrationCount`, and `latestMigration`.
- `verifyService.ts` opens backups read-only, checks file size (`>= 4096` bytes), `PRAGMA integrity_check = ok`, `PRAGMA foreign_key_check = 0`, required schema tables, `_prisma_migrations`, and SHA-256 match against `.meta.json`.
- `applyBackupRetention` defaults to `dailyKeep=7`, `weeklyKeep=4`, `maxBackups=14`, **always preserves the last known-good verified backup**, never deletes unknown files, never follows symlinks, and never touches files outside `backupDir`.
- **Off-Device / Off-Site Requirement:** Local backups protect against accidental deletion/corruption, not disk/hardware loss. Production operations require copying verified `.db` + `.meta.json` artifacts to institution-approved encrypted off-device/off-site storage.

## 4. Safe Manual Recovery Procedure (No Auto-Overwrite)
`restoreService.ts` **never** overwrites `prisma/dev.db`. Production recovery requires manual operator execution:
1. **Application Shutdown:** Stop CampusOS (`PID` on port `3000`) and confirm zero open handles on `prisma/dev.db`.
2. **Backup Verification:** Run `npx tsx scripts/verify_backup.ts <backup.db>` and confirm `PASS`.
3. **Preserve Current Database:** Move/copy the damaged `prisma/dev.db` to an external forensic directory before replacement.
4. **Staged Restoration:** Run `npx tsx scripts/restore_database_staging.ts <backup.db>` and inspect the JSON `RestorationReport` (`PRAGMA integrity_check`, `foreignKeyViolations === 0`, Prisma counts).
5. **Institutional Approval:** Obtain sign-off from Principal / HOD / System Owner before replacing the live operational file.
6. **Final Recovery & Restart:** Copy the verified staged file to `prisma/dev.db`, run read-only integrity check, restart CampusOS on port `3000`, and verify `/login` and core records.

## 5. Disaster Recovery Scenarios & Provisional RPO / RTO
- **Scenarios Covered:** SQLite corruption (restore latest verified backup via staging), accidental deletion (preserve logs, restore verified backup), disk failure (recover from off-device copy), failed deployment/migration (stop app, restore pre-migration backup), credential compromise (revoke `Session` rows, rotate credentials per `SEC-07`, restore if DB tampered), backup storage failure (rely on off-site copy + create fresh online backup).
- **Provisional Technical RPO / RTO (Awaiting Institutional Approval — NOT Ratified):**
  - **Proposed RPO:** `<= 24 hours` (daily automated backup) or `<= 4 hours` during active admissions/exam windows.
  - **Proposed RTO:** `<= 2 hours` (staged verify + manual approval + restart).

## 6. Scheduling Instructions (Not Activated in Production)
- **Windows Task Scheduler:** Run `npx tsx scripts/backup_database.ts >> D:\CampusOS-Backups\logs\backup.log 2>&1` daily (e.g. `02:00 AM`) with `CAMPUSOS_BACKUP_DIR` set outside the repo. `.campusos_backup.lock` prevents concurrent runs; non-zero exit codes trigger Task Scheduler failure alerts. Rotate logs monthly.
- **Linux `cron`:**
  ```cron
  0 2 * * * cd /srv/rpihm-campusos && CAMPUSOS_BACKUP_DIR=/var/backups/campusos npx tsx scripts/backup_database.ts >> /var/log/campusos-backup.log 2>&1
  ```

## 7. Security Controls & Drill Evidence
- Zero HTTP endpoints or ERP roles (`STUDENT_VIEWER`, `FACULTY_MEMBER`, `ACADEMIC_ADMIN`, `SYSTEM_ADMIN`) can list or download backup files through the web app.
- Backup directories are prohibited inside the repository (`G:\rpihm-campusos`), excluded from Git, and guarded against path traversal and symlinks.
- **Drill Evidence (`tests/backup_restore_drill.test.ts`):** **7/7 PASS** on disposable copy of `prisma/dev.db` (unique snapshots, SHA-256 & integrity PASS, lock/storage fail-safe, staged Prisma restore & row-count match, source independence, corruption/tamper/missing rejection, retention & last-known-good protection).

### WAL-Mode Backup & Restore Verification (2026-12-27)
- **Tested Journal Modes:** Both **`DELETE`** (`tests/backup_restore_drill.test.ts` — `7/7 PASS`) and **`WAL`** (`tests/backup_wal_mode_drill.test.ts` — `PASS`) are now independently drill-verified on disposable copies of `prisma/dev.db`.
- **WAL Sidecar Fix:** `runSqliteOnlineBackup` (`src/lib/backup/sqliteEngine.ts`) executes `PRAGMA wal_checkpoint(TRUNCATE)` and `PRAGMA journal_mode=DELETE` on the destination snapshot before closing, ensuring zero `.tmp_*-wal` / `.tmp_*-shm` sidecar residue and self-contained single-file backups even when backing up an active `WAL`-mode database with an open writer connection.
