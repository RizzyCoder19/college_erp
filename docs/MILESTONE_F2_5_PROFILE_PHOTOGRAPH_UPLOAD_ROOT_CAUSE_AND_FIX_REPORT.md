# RPIHM CampusOS — Milestone F.2.5: Profile Photograph Upload Failure Root-Cause Investigation & Storage Diagnostics Report

**Date:** 2026-12-20  
**Branch:** `main`  
**HEAD:** `a86912c6282979f1c57750b3b085c2b94220ac05`  
**Final Verdict:** **Blocked by external configuration** *(Exact root cause proven from live server log & DNS probe: the configured Supabase project domain `tofkfdwxsvskakuafqph.supabase.co` fails DNS resolution with `ENOTFOUND`. Application code works end-to-end against local private storage, and structured server diagnostics + correlation IDs have been added.)*

---

## 1. Beginner-Friendly Explanation

When you clicked **Upload Photo** on a student's profile, CampusOS went through these steps:
1. Checked that you were logged in and allowed to upload.
2. Checked that the file was a real JPEG or PNG image (under 2 MB).
3. Looked at `.env` to see *which cloud filing cabinet* to save the photo into. Your `.env` tells CampusOS to use **Supabase** (`tofkfdwxsvskakuafqph.supabase.co`).
4. Tried to send the image to that web address over the internet.

**What went wrong:** The computer could not find the web address **`tofkfdwxsvskakuafqph.supabase.co`** at all (`ENOTFOUND`). In everyday terms, it is like mailing a letter to an address that doesn't exist on the map (usually because a free Supabase project was paused, deleted, or mistyped — or blocked by DNS). Because no photo was saved, CampusOS safely stopped before touching the database, so **no broken or half-saved records were created**.

**What we improved:** Previously, CampusOS hid that problem behind a vague message (`"Unable to save photograph to private storage at this time."`). Now it classifies storage errors clearly (`STORAGE_UNREACHABLE`, `STORAGE_AUTH_ERROR`, `STORAGE_BUCKET_NOT_FOUND`, `STORAGE_UPLOAD_FAILED`), logs a structured server entry with a short reference ID (like `Ref: 11edda2e`), and never prints secrets or passwords.

---

## 2. Exact Root Cause & Failing Stage

- **Exact failing stage:** `STORAGE_UPLOAD` inside `SupabasePrivateStorageProvider.storeDocument()` called by `uploadStudentProfilePhotoAction` (`src/lib/actions/profilePhotos.ts`).
- **Exact live server log observed (`task-16955.log`):**
  ```text
  [PHOTO_STORAGE_UPLOAD_ERROR] Supabase Storage upload failed: fetch failed
  POST /modules/students/a82797f8-ae30-42a6-ace7-c1aea744e7e8?ay=2026-27 200 in 9.4s
    └─ ƒ uploadStudentProfilePhotoAction("a82797f8-ae30-42a6-ace7-c1aea744e7e8", {}) in 145ms
  ```
- **Exact underlying network/DNS error (reproduced safely with zero secrets printed):**
  - `DNS_LOOKUP_FAILED`: `code: 'ENOTFOUND'`, `message: 'getaddrinfo ENOTFOUND tofkfdwxsvskakuafqph.supabase.co'`
  - `FETCH_ERROR`: `name: 'TypeError'`, `message: 'fetch failed'`, `causeCode: 'ENOTFOUND'`

---

## 3. Safe Storage Configuration Status (No Secrets Printed)

| Setting | Status |
| :--- | :--- |
| `STORAGE_PROVIDER` | `"SUPABASE"` |
| `SUPABASE_URL` | Set — host `tofkfdwxsvskakuafqph.supabase.co` (**does NOT resolve in DNS: `ENOTFOUND`**) |
| `SUPABASE_STORAGE_BUCKET` | `"student-documents"` |
| `SUPABASE_SERVICE_ROLE_KEY` | Set (length `219`, starts with `eyJ` JWT prefix — value **not** printed) |

> **Why we did NOT silently switch `.env`:** Per safety rules, we did not invent Supabase credentials, make any bucket public, or silently override `STORAGE_PROVIDER=SUPABASE` to `LOCAL_PRIVATE`.

---

## 4. Files Modified & Created

- **Modified:**
  - `src/lib/storage/index.ts` — Preserves safe `[status:...]` and `[cause:...]` tags in `SupabasePrivateStorageProvider.storeDocument()` errors without leaking headers, tokens, or credentials.
  - `src/lib/dal/profilePhotoRepository.ts` — Added `classifyStorageError()`, short 8-char correlation `requestId`, structured JSON server logging (`[PHOTO_STORAGE_UPLOAD_ERROR]` / `[STAFF_PHOTO_STORAGE_UPLOAD_ERROR]`), and user-safe messages containing `(Ref: <requestId>)`.
- **Created:**
  - `scripts/test_milestone_f2_5_photo_upload_runtime.ts` — 16-assertion runtime & diagnostic test suite.
  - `docs/MILESTONE_F2_5_PROFILE_PHOTOGRAPH_UPLOAD_ROOT_CAUSE_AND_FIX_REPORT.md` — This report.

---

## 5. Verification Results

| Check | Result | Notes |
| :--- | :--- | :--- |
| `scripts/test_milestone_f2_5_photo_upload_runtime.ts` | **16 passed, 0 failed** (exit 0) | Provider selection, `ENOTFOUND` → `STORAGE_UNREACHABLE` + Ref ID, `403`/JWT → `STORAGE_AUTH_ERROR`, `404`/Bucket missing → `STORAGE_BUCKET_NOT_FOUND`, zero orphan DB rows, PDF rejection, full local private student & staff upload → pending → verify → private `200`/`403` retrieval |
| `npx tsc --noEmit` | **Exit 0 (0 errors)** | Strict TypeScript passes |
| `npm run lint` | **Exit 0 (0 errors, 85 warnings)** | Full ESLint passes |

### Note on Live Browser Upload Verification
Because the configured Supabase host `tofkfdwxsvskakuafqph.supabase.co` cannot be resolved in DNS (`ENOTFOUND`), live browser upload against Supabase **cannot** succeed until the external project is restored/replaced. We intentionally did **not** fake a successful browser upload screenshot against mocked storage.

---

## 6. How to Unblock Live Photo Uploads (Project Owner Action)

Choose **one** of these options:
1. **Option A — Restore / update Supabase (for real private cloud storage):**
   - Sign in to your Supabase dashboard and confirm whether project **`tofkfdwxsvskakuafqph`** is paused or deleted.
   - Ensure an active **private** bucket named `student-documents` exists.
   - Update `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_STORAGE_BUCKET` in `.env`, then restart the dev server.
2. **Option B — Use local private storage during offline development only:**
   - Set `STORAGE_PROVIDER=LOCAL_PRIVATE` in `.env` (files save privately outside `public/` in `storage/private_documents`; production builds strictly block local storage).

---

## 7. Protected Database & Git Safety Verification

- Branch: `main` | HEAD: `a86912c6282979f1c57750b3b085c2b94220ac05`
- Working-tree entries: `204` (all pre-existing modifications and untracked files preserved; zero commits, pushes, resets, stashes, or deployments)
- `prisma/dev.db`: SHA-256 `1025E5BE5875C28FF4D61938C8118E136AF7C6E5209148F283DDBF2AD690B7DE` (**unchanged**)
- `prisma/dev.db.pre_notices_migration.bak`: SHA-256 `66EE497945F228E918FBA9573A4AE79CAAE24A4C05AA123860AAA4C3776A8F26` (**unchanged**)
