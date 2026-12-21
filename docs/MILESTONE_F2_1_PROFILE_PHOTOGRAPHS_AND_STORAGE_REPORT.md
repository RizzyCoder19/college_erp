# RPIHM CampusOS — Milestone F.2.1: Verified Student & Faculty Profile Photographs, Secure Storage & Identity Presentation Report

**Date:** 2026-12-20  
**Branch:** `main`  
**HEAD:** `a86912c6282979f1c57750b3b085c2b94220ac05`  
**Milestone Verdict:** **Provisionally Complete** *(All backend, schema, storage, security, validation, route, component, and automated test goals pass; live Supabase bucket verification and UI wiring into the full Students/Faculty dossier pages belong to F.2.2/F.2.3 and staging cutover.)*

---

## 1. Executive Summary

Milestone F.2.1 establishes a secure, auditable, privacy-preserving profile-photograph foundation for both **Students** and **Faculty/Staff** by reusing the existing CampusOS private document-storage abstraction (`src/lib/storage/`) and `StudentDocument` verification architecture.

- Uploaded photographs **never** become official automatically: they begin as `PENDING_VERIFICATION`.
- Only **authorized college administrators** (`SYSTEM_ADMIN` / `ACADEMIC_ADMIN`) can verify or reject them.
- Only **verified** photographs are linked to `Student.photoDocumentId` or `Staff.photoDocumentId` and served by `/api/students/[id]/photo` or `/api/faculty/[id]/photo`.
- Anyone without a verified photograph cleanly displays an **institutional initials monogram** (`IdentityPhoto.tsx`) — never broken images, stock photos, or AI-generated portraits.

---

## 2. Beginner-Friendly Explanation of What Was Built

Think of this system like a **college ID-card desk with a locked filing cabinet**:
1. **The problem before:** CampusOS had a place to store general student documents, but no dedicated way to handle official student or teacher profile photos — and no safe rule to stop an unapproved photo from showing up as official.
2. **What we built:** Every student and teacher now has a dedicated "official photo slot" that starts empty. Until a photo is placed there and stamped *Verified* by an administrator, CampusOS shows a neat navy square with their initials (for example, `AJ` for Advait Joshi).
3. **Upload → Review → Approved:**
   - **Step 1 (Upload):** A student/teacher (or admin) uploads a JPEG or PNG photo up to 2 MB. CampusOS checks the *actual inside bytes* of the file — not just its name — so a disguised PDF, virus script, or SVG cannot sneak in.
   - **Step 2 (Waiting Room):** The file is saved under a random secret filename inside private storage (never a public web folder) and marked `PENDING_VERIFICATION`. Nobody sees it as their official photo yet.
   - **Step 3 (College Approval):** An authorized administrator (`Principal` or `HOD`) either **verifies** it (linking it to the profile and marking any older verified photo as `SUPERSEDED` history) or **rejects** it with a written reason.
4. **Who can view it:**
   - A student can only view **their own** verified photo (trying another student's link returns `403 Access denied`).
   - A teacher can only view **their own** verified photo (`403` for other teachers or students).
   - Visitors who are not signed in get `401 Authentication required`.
5. **If storage has a problem or the file is missing:** CampusOS shows a clean fallback or friendly error message and hides internal file paths and passwords.

---

## 3. Existing Storage Architecture Assessment (Preflight Answers)

1. **Existing storage abstraction?** Yes — `DocumentStorageProvider` in `src/lib/storage/index.ts`.
2. **Configured provider (key names only, no secrets printed):** `.env` declares `STORAGE_PROVIDER`, `SUPABASE_URL`, `SUPABASE_STORAGE_BUCKET`, `SUPABASE_SERVICE_ROLE_KEY`. Development/test safely supports `LocalPrivateStorageProvider` (outside `public/`).
3. **Local vs. remote?** Supabase private bucket when configured; local private directory (`storage/private_documents`) in dev/test only (hard-blocked in production).
4. **Are student documents private?** Yes — served exclusively through authenticated routes with `Cache-Control: private, no-cache, no-store, must-revalidate` and `X-Content-Type-Options: nosniff`.
5. **Safe for profile photos?** Yes — after adding a stricter image-only validator (`validateProfilePhotoFile`: JPEG/PNG only, 2 MB max, real magic-byte check) and a staff storage-key generator.
6. **Authenticated download route exists?** Yes — `src/app/api/students/[id]/documents/[docId]/download/route.ts`. We mirrored its exact security pattern for `/api/students/[id]/photo` and `/api/faculty/[id]/photo`.
7. **Reusable verification & audit?** Yes for students (`StudentDocument` + `StudentDocumentVerification`). Added a minimal matching `StaffProfilePhoto` model for staff/faculty.
8. **Storage unavailable?** `getStorageStatus()` returns `available: false` in production if cloud credentials are missing; upload returns `STORAGE_UNAVAILABLE`, and download returns sanitized `503`.
9. **Replaced files?** Previous verified photo is kept for audit history and marked `SUPERSEDED` + `isArchived = true` (never silently overwritten).
10. **Security weakness found & fixed during testing:** `getStorageProviderFor()` in `src/lib/storage/index.ts` bypassed an explicitly injected storage provider when `providerType === "LOCAL_PRIVATE"`. Fixed so test-injected/override providers are respected properly (3-line fix).

---

## 4. Final Storage & Data-Model Design

- **On `Student`:** Added nullable unique `photoDocumentId` referencing `StudentDocument(id)` (`onDelete: SetNull`). Reuses existing `StudentDocument` (`category: "PHOTOGRAPH"`) and `StudentDocumentVerification` audit trail.
- **New `StaffProfilePhoto` table:** Stores `staffId`, `originalFileName`, `mimeType` (`image/jpeg` or `image/png`), `fileSize` (max 2 MB), `storageProvider`, unique `storageKey`, SHA-256 `checksum`, `status` (`PENDING_VERIFICATION | VERIFIED | REJECTED | SUPERSEDED`), `version`, `isArchived`, `uploadedByUserId`, `verifiedByUserId`, `verifiedAt`, `rejectionReason`, `replacedPhotoId`, timestamps.
- **On `Staff`:** Added nullable unique `photoDocumentId` referencing `StaffProfilePhoto(id)` (`onDelete: SetNull`).
- **Migrations created:**
  - SQLite formal migration: `prisma/migrations/20261220193000_add_profile_photographs/migration.sql`
  - PostgreSQL reference SQL: `prisma/migrations_postgres/20261220193000_add_profile_photographs.sql`

---

## 5. Files Modified & Created

- **Modified:**
  - `prisma/schema.prisma` (+40 lines: `photoDocumentId` on `Student`/`Staff`, `StaffProfilePhoto` model, inverse relations on `StudentDocument` & `UserAccount`)
  - `src/lib/storage/validation.ts` (+129 lines: `MAX_PROFILE_PHOTO_SIZE = 2 MB`, `validateProfilePhotoFile`)
  - `src/lib/storage/index.ts` (+20 lines: `generateSafeStaffPhotoStorageKey` + `getStorageProviderFor` override fix)
- **Created:**
  - `prisma/migrations/20261220193000_add_profile_photographs/migration.sql`
  - `prisma/migrations_postgres/20261220193000_add_profile_photographs.sql`
  - `src/lib/dal/profilePhotoRepository.ts`
  - `src/lib/actions/profilePhotos.ts`
  - `src/app/api/students/[id]/photo/route.ts`
  - `src/app/api/faculty/[id]/photo/route.ts`
  - `src/components/common/IdentityPhoto.tsx`
  - `scripts/test_milestone_f2_1_profile_photographs.ts`
  - `docs/MILESTONE_F2_1_PROFILE_PHOTOGRAPHS_AND_STORAGE_REPORT.md`

---

## 6. Verification Results

| Check | Result | What It Proves |
| :--- | :--- | :--- |
| `scripts/test_milestone_f2_1_profile_photographs.ts` | **40 passed, 0 failed** (exit 0) | Initial run was 39/40 and caught the `getStorageProviderFor` mock-override check; after the 3-line fix, all 40/40 pass covering validation, upload/verify/reject, version history, cross-user `403`, unauth `401`, missing-file `404`, storage-failure sanitized `503`, disposable `dev.db` copy migration (`13/13` students, `14/14` staff preserved with `NULL` photo pointer), and unchanged protected DB hashes |
| `scripts/test_milestone_f2_0_teaching_assignment_uniqueness.ts` | **21 passed, 0 failed** (exit 0) | F.2.0 multi-year uniqueness regression green |
| `scripts/test_milestone_f1_academic_year.ts` | **20 passed, 0 failed** (exit 0) | F.1 academic-year regression green |
| `scripts/test_milestone_f1_3_academic_year_ui_propagation.ts` | **36 passed, 0 failed** (exit 0) | F.1.3 UI/portal/workload propagation green |
| `npm run db:test-guard` | **26 passed, 0 failed** (exit 0) | Fail-closed database protection guard green |
| `npx prisma generate` | **Exit 0 (2.67s)** | Updated Prisma Client generated cleanly |
| `npx tsc --noEmit` | **Exit 0 (0 errors)** | Strict TypeScript check passes |
| `npm run lint` | **Exit 0 (0 errors, 83 warnings)** | Full ESLint check passes |
| Isolated `npx next build` (`prisma/isolated_test.db`) | **Exit 0 (15/15 pages)** | Turbopack build compiles both new `/api/students/[id]/photo` and `/api/faculty/[id]/photo` routes |

**Isolated DB migration status:**
- `prisma/isolated_dev.db`: 39/39 students & 25/25 staff preserved with `photoDocumentId = NULL`; `StaffProfilePhoto` table created.
- `prisma/isolated_test.db`: 304/304 students & 149/149 staff preserved with `photoDocumentId = NULL`; `StaffProfilePhoto` table created.

---

## 7. Security Protections & Headers

- **Authentication:** Every photo action and route verifies the server session cookie (`401` if missing/expired).
- **Authorization:** Self-only for `STUDENT_VIEWER` / `FACULTY_MEMBER`; institutional permissions (`VERIFY_STUDENT_DOCUMENTS` / `WRITE_FACULTY`) for `SYSTEM_ADMIN` / `ACADEMIC_ADMIN`. Zero new roles invented.
- **No unverified leaks:** Default photo route serves **only** `VERIFIED` photos linked via `photoDocumentId`. Pending or rejected photos return `404`.
- **Content security:** Real binary magic-byte inspection (`JPEG`/`PNG` only, rejects `PDF`/`SVG`/scripts), 2 MB limit, SHA-256 checksum, random server-generated storage keys, path-traversal/symlink checks.
- **Private delivery headers:** `Content-Disposition: inline`, `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-cache, no-store, must-revalidate`, `Pragma: no-cache`, `Expires: 0`.
- **Compensating cleanup:** If DB metadata creation fails after uploading bytes, the uploaded storage object is immediately deleted.

---

## 8. Remaining Limitations & Policy Dependencies

1. **No live Supabase upload test performed in this isolated milestone** (tests used a disposable local private storage directory so no remote bucket was touched with synthetic test files).
2. **PostgreSQL SQL migration** (`prisma/migrations_postgres/20261220193000_add_profile_photographs.sql`) is static reference SQL pending staging runtime validation.
3. **Institutional photo-retention and student consent policies** remain outside engineering scope and must be supplied by RPIHM before importing real student/faculty photographs.
4. **Full dossier UI integration** (placing `IdentityPhoto` + upload/verify controls into the upgraded Students & Faculty directories/dossiers) is deferred to **F.2.2** and **F.2.3** as planned.

---

## 9. Protected Database & Git Safety Verification

- Branch: `main` | HEAD: `a86912c6282979f1c57750b3b085c2b94220ac05`
- Working-tree entries: `192` (all pre-existing modifications and untracked files preserved; zero commits/pushes/resets/stashes/deployments)
- `prisma/dev.db`: SHA-256 `1025E5BE5875C28FF4D61938C8118E136AF7C6E5209148F283DDBF2AD690B7DE` (**unchanged**)
- `prisma/dev.db.pre_notices_migration.bak`: SHA-256 `66EE497945F228E918FBA9573A4AE79CAAE24A4C05AA123860AAA4C3776A8F26` (**unchanged**)

## 10. Next Step

Upon review and closure of **F.2.1**, proceed to **F.2.2 — Student Directory & 360° Institutional Dossier Upgrade** (mounting `IdentityPhoto` and year-aware tabs into the existing Students module).
