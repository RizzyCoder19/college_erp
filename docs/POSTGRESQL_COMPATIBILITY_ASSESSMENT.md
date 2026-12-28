# RPIHM CampusOS — PostgreSQL Compatibility Assessment (Stage A)

**Repository:** `G:\rpihm-campusos`  
**Prisma Version:** `5.22.0` (`@prisma/client ^5.22.0`)  
**Current Provider:** `sqlite` (`prisma/schema.prisma`)  
**PostgreSQL Staging Availability:** **BLOCKED** (`psql`, `pg_isready`, `docker`, and local PostgreSQL service not installed)

---

## Classification Summary

| Area | Affected File(s) | Status | Risk & Impact | Proposed Correction |
|---|---|---|---|---|
| **Prisma Datasource Provider** | `prisma/schema.prisma` (line 5) | **BLOCKING** | `provider = "sqlite"` generates a SQLite-only Prisma Client. Cannot connect to `postgresql://` without switching provider and regenerating client/migrations. | Maintain a PostgreSQL schema/migration target (`prisma/postgres/` or provider switch at cutover) and run `prisma migrate deploy` + `prisma generate`. |
| **Case-Insensitive Search (`contains`)** | `src/lib/actions/search.ts`, `src/lib/dal/facultyRepository.ts`, `feeRepository.ts`, `noticesRepository.ts` | **REQUIRES CHANGE** | SQLite `LIKE`/`contains` is case-insensitive for ASCII; PostgreSQL `LIKE` is **case-sensitive** unless `mode: "insensitive"` is passed (and `mode` is unsupported on SQLite). | Add a provider-aware search filter helper (`mode: "insensitive"` when `DATABASE_URL` uses `postgresql://`) once targeting PostgreSQL. |
| **Monetary & Marks `Float` Fields** | `prisma/schema.prisma` (`StudentFeeStructure.totalAmount`, `FeeHeadComponent.amount`, `StudentFeeInvoice.totalDemand`, `FeeReceipt.amountPaid`, marks/GPA fields) | **REQUIRES CHANGE** | `Float` maps to IEEE 754 `DOUBLE PRECISION` in PostgreSQL, risking binary floating-point rounding drift in financial ledgers. | Migrate monetary columns to `Decimal(12,2)` or integer paise (`Int`) with a verified data-conversion script before live finance cutover. |
| **SQLite-Only Backup & Restore Engine** | `src/lib/backup/sqliteEngine.ts`, `backupService.ts`, `verifyService.ts`, `restoreService.ts` | **REQUIRES CHANGE** | Uses `file:` URI + `sqlite3.Connection.backup()` + `PRAGMA integrity_check`; incompatible with PostgreSQL. | Implement `pg_dump -Fc` + `pg_restore` staging verification alongside WAL archiving for PostgreSQL production. |
| **Primary Keys & Sequences** | `prisma/schema.prisma` (all 66 models) | **COMPATIBLE** | All models use `String @id @default(uuid())` with zero `autoincrement()` integer sequence dependencies. | No schema change needed; UUIDs transfer cleanly 1:1 from SQLite to PostgreSQL. |
| **JSON & DateTime Storage** | `prisma/schema.prisma` (`metadata`, `configJson`, `beforeJson`, `afterJson`, `DateTime`) | **COMPATIBLE** | JSON payloads are stored as `String` and timestamps as UTC `DateTime`. | Compatible as-is; optionally migrate `String` JSON columns to PostgreSQL `JsonB` in a later optimization phase. |
| **Transactions & Optimistic Concurrency** | `supportTicketRepository.ts`, `admissionsRepository.ts`, `leaveRepository.ts`, `studentRepository.ts`, `feeRepository.ts` | **NOT YET VERIFIED** | Uses `prisma.$transaction` and `updateMany` optimistic status checks; SQLite serializes writes while PostgreSQL uses MVCC (`READ COMMITTED`). | Run concurrent transaction & constraint tests (`Stage D`) once an authorized PostgreSQL staging instance is provisioned. |
| **UI Provider Copy** | `StudentsView.tsx`, `AttendanceView.tsx`, `AcademicsView.tsx`, `StudentFormModal.tsx` | **REQUIRES CHANGE** (Minor) | Hardcoded UI labels read `"Live SQLite Database"` / `"Recorded in SQLite"`. | Replace with provider-neutral `"Live Institutional Database"` copy. |

---

## Reproducible PostgreSQL Staging Prerequisite (Stage B)
1. Provision PostgreSQL 15/16 locally or on an authorized staging host (without modifying `prisma/dev.db` or `.env`).
2. Create an isolated staging database (e.g. `campusos_staging`) and set a staging-only `STAGING_DATABASE_URL="postgresql://..."`.
3. Generate PostgreSQL migrations from a PostgreSQL-provider schema, run `prisma migrate deploy`, execute a read-only copy/transfer from a verified SQLite backup, and run Stages C & D reconciliation and concurrency tests.
