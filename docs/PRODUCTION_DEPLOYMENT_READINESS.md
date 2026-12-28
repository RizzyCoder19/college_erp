# RPIHM CampusOS — Production Deployment Readiness Plan (Stage F)

**Repository:** `G:\rpihm-campusos`  
**Stack:** Next.js `16.4.6`, React `19.3.0`, Prisma `5.22.0`, TypeScript `5.9.3`

---

## 1. Recommended Deployment Architecture
- **Application Tier:** Node.js Next.js server behind an HTTPS-terminating reverse proxy (TLS 1.2+/1.3), running with `NODE_ENV=production`.
- **Database Tier:** Managed or dedicated PostgreSQL 15/16 instance with connection pooling (e.g. PgBouncer / provider pooler) and automated daily `pg_dump -Fc` + WAL/PITR archiving.
- **File Storage Tier:** Private cloud object storage (`SUPABASE` private bucket or `S3`) for student documents and verified profile photographs (`STORAGE_PROVIDER` != `LOCAL_PRIVATE` unless persistent mounted volume is guaranteed).

## 2. Implementation & Readiness Status Matrix

| Capability | Status | Evidence / Notes |
|---|---|---|
| Production env & secret validation | **Implemented & Tested** | `src/lib/config/envValidation.ts` wired into `src/lib/db.ts`; tested in `sec07_sec04_security_regression.test.ts` (`5/5 PASS`). |
| Secret redaction & `.gitignore` | **Implemented & Tested** | `redactSecrets()` implemented; `.env*` & `dev-*-credentials.json` ignored. |
| HTTPS secure cookie policy | **Implemented & Tested** | `src/lib/actions/auth.ts` defaults `secure: true` in `NODE_ENV=production`. |
| SQLite Online Backup (DELETE & WAL) | **Implemented & Tested** | `backup_restore_drill.test.ts` (`7/7`) & `backup_wal_mode_drill.test.ts` (`PASS`). |
| PostgreSQL schema & case-insensitive search | **Planned / Requires Change** | Documented in `docs/POSTGRESQL_COMPATIBILITY_ASSESSMENT.md`; blocked on PostgreSQL staging availability. |
| PostgreSQL connection pooling & backup | **Planned** | Requires PostgreSQL staging host + `pg_dump`/`pg_restore` pipeline. |
| Automated backup schedule & off-site storage | **Implemented (Not Activated)** | Scripts ready; Windows/Linux scheduler & encrypted off-device storage await institutional approval. |
| Error monitoring & health telemetry | **Planned** | `SettingsRepository.getSystemHealthAndBackups` exists; centralized APM/log aggregation not provisioned. |
| External credential rotation (`e1d41af`) | **Blocked by Institutional Action** | Code sanitized; accounts/environments tied to historical commit `e1d41af` require external rotation. |
| Institutional policies (`AcademicPolicy`, `D01–D10`, RPO/RTO) | **Blocked by Institutional Approval** | Technical proposals documented; institutional sign-off pending. |

## 3. Required Environment Variables (By Category — Zero Secret Values)
- **Database:** `DATABASE_URL` (PostgreSQL URI in production; SQLite blocked in production unless `ALLOW_SQLITE_PRODUCTION=true`), optional `DIRECT_URL` for Prisma migrations.
- **Runtime & Security:** `NODE_ENV=production`, `APP_URL` / `NEXTAUTH_URL` (`https://...`). Never place secrets in `NEXT_PUBLIC_*`.
- **Storage:** `STORAGE_PROVIDER` (`SUPABASE` or `S3`), plus `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` + `SUPABASE_STORAGE_BUCKET` (or `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`).
- **Backups:** `CAMPUSOS_BACKUP_DIR` (outside app root), `CAMPUSOS_BACKUP_DAILY_KEEP`, `CAMPUSOS_BACKUP_WEEKLY_KEEP`, `CAMPUSOS_BACKUP_MAX_KEEP`.

## 4. Database & Application Deployment Procedure
1. Provision isolated PostgreSQL staging and validate `assertProductionEnvironment()`.
2. Run SQLite-to-PostgreSQL migration rehearsal (Stage C) and full regression suite (Stage D) on staging.
3. Obtain institutional sign-off on `AcademicPolicy`, Finance `D01–D10`, RPO/RTO, and off-site backup storage.
4. During maintenance window: take final verified SQLite backup, stop old process, run `prisma migrate deploy` on production PostgreSQL, build and start Next.js (`npm run build && npm run start`), verify `/login` and health checks.

## 5. Rollback Procedure & Limitations
- **Application Rollback:** Redeploy previous build artifact and restart Node process.
- **Database Rollback Limitation:** Forward schema migrations or post-cutover writes cannot be automatically "undone" without data loss; rollback to pre-deployment state requires stopping the app, restoring the pre-cutover verified backup to staging, validating integrity, and obtaining institutional approval before cutover.

## 6. Monitoring & Operational Responsibilities
- **System Admin / IT:** Credential rotation, backup schedule monitoring, off-site copy verification, restore drills.
- **Principal / HOD:** Policy ratification (`AcademicPolicy`, RPO/RTO, recovery approval).
- **Monitoring Required:** HTTP health endpoint, process uptime, backup job non-zero exit alerts, disk space thresholds, and failed-login/403 audit spikes.
