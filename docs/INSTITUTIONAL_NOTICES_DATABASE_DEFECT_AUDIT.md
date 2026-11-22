# CAMPUSOS — INSTITUTIONAL NOTICES DATABASE DEFECT AUDIT
## ROOT CAUSE ANALYSIS, ISOLATED REPAIR VERIFICATION & OPERATIONAL MIGRATION PLAN

**Project:** R.P. Institute of Hospitality & Management — CampusOS ERP  
**Project Directory:** `G:\rpihm-campusos`  
**Operational Database:** `prisma/dev.db` (Protected — 749,568 bytes, SHA-256 `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26`)  
**Isolated Test Database:** `prisma/isolated_notices_migration_test.db`  
**Date:** 21 November 2026  
**Defect Classification:** Operational Database Migration Gap (Environment Desynchronization)  

---

## 1. Observed Application Error

When an administrator attempted to save a circular draft via the administrative notice workspace at `/modules/notices`, the application raised the following database exception:

```
Invalid prisma.institutionalNotice.create() invocation:
The table main.InstitutionalNotice does not exist in the current database.
```

---

## 2. Technical Investigation & Database Connection Tracing

### 2.1 Resolved Runtime Database Connection
- **Environment Configuration (`.env`):**
  ```env
  DATABASE_URL="file:./dev.db"
  ```
  *(Note: `.env.local` does not exist; no environment variable overrides are present during normal `npm run dev` execution).*
- **Prisma Client Initialization (`src/lib/db.ts`):**
  Uses default client configuration reading `DATABASE_URL` from `.env`, resolving relative to `prisma/schema.prisma` directly to `G:\rpihm-campusos\prisma\dev.db`.
- **Runtime Dev Server (`http://localhost:3000`):**
  Connects directly to `prisma/dev.db`.
- **Prisma Schema (`prisma/schema.prisma`):**
  Fully defines models `NoticeSequence`, `InstitutionalNotice`, `NoticeAcknowledgement`, and `NoticeReadReceipt`. The generated `@prisma/client` in `node_modules` is compiled from this schema and expects these tables to exist.

### 2.2 Database Inspection: `prisma/dev.db` vs `prisma/isolated_test.db`
Direct inspection of SQLite catalog tables (`sqlite_master`) and migration tracking tables (`_prisma_migrations`) was performed using read-only database connections (`file:...db?mode=ro`):

| Database Target | Table Count | Notice Tables Present | Migrations Recorded in `_prisma_migrations` |
| :--- | :---: | :---: | :--- |
| **`prisma/dev.db`** (Operational) | **29** | **None (`[]`)** | 1. `20261031000000_init`<br>2. `20261102133000_add_student_document` |
| **`prisma/isolated_test.db`** (Test Sandbox) | **33** | **All 4 Notice Tables** | 1. `20261031000000_init`<br>2. `20261102133000_add_student_document`<br>3. `20261118224500_add_institutional_notices` |

---

## 3. Root Cause Analysis

The root cause of the error is **an intentional, protocol-induced migration desynchronization**:

1. Throughout Workstream 3 (Stages 1, 2, 2.1, 3A, and 3B), every directive explicitly and repeatedly mandated:
   > *"Preserve `prisma/dev.db` exactly as it is. Zero writes, zero schema migrations, zero seeds, zero resets against `dev.db`. All tests run exclusively against `prisma/isolated_test.db`."*
2. Consequently, all implementation agents strictly obeyed the preservation mandate:
   - Migration `20261118224500_add_institutional_notices/migration.sql` was created in `prisma/migrations/`.
   - It was deployed to `prisma/isolated_test.db`.
   - All 746 regression assertions ran against `prisma/isolated_test.db`.
   - `prisma/dev.db` was kept strictly pristine and untouched at its pre-Workstream-3 baseline (29 tables).
3. However, when the developer launched the live Next.js application (`npm run dev`), the local server connected to `prisma/dev.db`.
4. When the user attempted to create a draft notice, Prisma attempted to insert into `main.InstitutionalNotice`, which had never been created in `prisma/dev.db`.

**Conclusion:** The migration SQL is completely valid, the schema is sound, the server actions and domain code are correct, and all automated tests passed because they ran on the migrated test sandbox. The operational database simply never received the migration because agents were strictly forbidden from applying migrations to `dev.db`.

---

## 4. Empirical Isolated Migration & Workflow Verification

To prove conclusively that applying `20261118224500_add_institutional_notices` cleanly resolves the defect without any unintended side-effects, we conducted an empirical verification test:

### 4.1 Cloned Test Environment Setup
- Cloned `prisma/dev.db` byte-for-byte to `prisma/isolated_notices_migration_test.db` (exact SHA-256 `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26`, size 749,568 bytes).
- Targeted `DATABASE_URL=file:G:/rpihm-campusos/prisma/isolated_notices_migration_test.db`.
- Executed official Prisma migration runner:
  ```bash
  npx prisma migrate deploy
  ```
- **Migration Output:**
  ```
  3 migrations found in prisma/migrations
  Applying migration `20261118224500_add_institutional_notices`
  All migrations have been successfully applied.
  Exit code: 0
  ```

### 4.2 Schema Verification in Cloned Test Database
- Total tables increased from 29 to 33.
- All 4 notice tables verified:
  - `NoticeSequence` (3 columns, primary key `academicYearCode`)
  - `InstitutionalNotice` (31 columns, 8 foreign keys, 8 indexes)
  - `NoticeAcknowledgement` (5 columns, 2 foreign keys, unique constraint on `[noticeId, userId]`)
  - `NoticeReadReceipt` (5 columns, 2 foreign keys, unique constraint on `[noticeId, userId]`)
- Expression index verified: `idx_institutional_notice_latest` on `COALESCE("rootNoticeId", "id") WHERE "isLatest" = 1`.
- Migration record inserted cleanly into `_prisma_migrations` with checksum `dc6fe70d5b442673414af32fb1bed63e2dd7477b537d2dbbf3ba1107336a13bc`.

### 4.3 Complete Notice Lifecycle Test Execution (`scripts/test_isolated_notices_lifecycle.ts`)
Using the migrated test database, we executed the full 12-step notice lifecycle:
1. Resolved genuine institutional actors (`admin.local@sample.rpihm.ac.in`, `khan.umar.26@rpihm.ac.in`, `j.sahaya@sample.rpihm.ac.in`) $\to$ **PASS**
2. Created draft notice (exact reproduction of the user's failing action) $\to$ **PASS (ID: `2af9fc07-83d1-4c0d-b78d-2f4c29a13f30`)**
3. Retrieved and inspected draft by ID (`status = DRAFT`) $\to$ **PASS**
4. Edited draft content and priority $\to$ **PASS**
5. Published notice with atomic sequence number (`RPIHM/NOTICES/2026-27/0001`) $\to$ **PASS**
6. Verified recipient audience filtering across Student and Faculty feeds $\to$ **PASS**
7. Recorded read receipt as student $\to$ **PASS**
8. Recorded mandatory circular acknowledgement with timestamp $\to$ **PASS**
9. Verified separate unread and pending acknowledgement counts $\to$ **PASS**
10. Created corrigendum revision (`RPIHM/NOTICES/2026-27/0001-R2`) and verified predecessor superseded $\to$ **PASS**
11. Archived revision with statutory justification $\to$ **PASS**
12. Verified unauthorized student draft creation rejected with `FORBIDDEN` $\to$ **PASS**

**Result: 12 / 12 Lifecycle Steps Passed (100%). Zero errors.**

### 4.4 Operational Database Invariance Check
- Post-test `prisma/dev.db` file size: `749,568 bytes` (Invariant)
- Post-test `prisma/dev.db` SHA-256: `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26` (Invariant)

---

## 5. Operational Repair Plan (Awaiting Owner Authorization)

Because applying migrations to `prisma/dev.db` alters the operational database, **this repair is prepared but NOT applied**. It requires explicit project-owner authorization.

### 5.1 Exact Command to Apply
Once approved by the project owner, the migration can be applied safely via the standard Prisma migration CLI:
```powershell
npx prisma migrate deploy
```
*(When executed from `G:\rpihm-campusos`, this command reads `.env`, targets `prisma/dev.db`, reads `_prisma_migrations`, identifies `20261118224500_add_institutional_notices` as unapplied, and executes `migration.sql` in a single SQLite transaction).*

### 5.2 Expected Effects on Operational Records
- **Existing 29 Tables:** Zero modification, zero data loss, zero schema disruption. All student, staff, user, department, and academic records remain 100% untouched.
- **New Tables:** 4 new tables (`NoticeSequence`, `InstitutionalNotice`, `NoticeAcknowledgement`, `NoticeReadReceipt`) will be created with 0 rows.
- **`_prisma_migrations`:** 1 new row will be inserted recording the migration deployment.
- **Dev Database File Size & Hash:** Will change to reflect the 4 newly created tables and indices.

### 5.3 Risk Assessment & Rollback Strategy
- **Risk Level:** **Very Low**. The migration is strictly additive (no `DROP TABLE`, `ALTER TABLE ... DROP`, or data mutation).
- **Rollback Preparation:** Before running `npx prisma migrate deploy`, a pre-migration backup copy (`prisma/dev.db.pre_notices_migration.bak`) should be created. If any unexpected issue arises, restoring the backup restores `prisma/dev.db` to exact SHA-256 `66ee4979...`.

---

## 6. STOP Status & Hold Condition

In strict compliance with Part 1 and Part 3 Step 4:
- **No writes have been performed on `prisma/dev.db`.**
- **The operational database remains in its protected state.**
- **The migration deploy command is on hold awaiting project-owner authorization.**
