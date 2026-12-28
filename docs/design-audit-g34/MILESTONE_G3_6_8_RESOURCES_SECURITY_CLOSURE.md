# RPIHM CampusOS — G.3.6.8 Final File Upload & Authorization Verification

**Date:** 2026-12-22  
**Branch:** `main`  
**HEAD:** `52719a471e58fb7945824fbb3d9688e2d727708d`  
**Runtime Database:** `prisma/isolated_dev.db` (`http://localhost:3001`)  
**Overall Result:** **10 / 10 PASS**

---

## Test Actors (Isolated Database)

- **Faculty A (Author):** `Prof. Aparna Gokhale` (`23af1621-314a-4bbd-a4cd-033fb26f81ed`) — owns `DEMO-DS101` (`f3129c2d-104b-4c26-83bb-c039e696c9b4`, `BSCDS-AI` Sem 1 Div A).
- **Faculty B (Other Faculty):** `Chef Raghavendra Kulkarni` (`142843eb-0744-4f33-bdf8-360ffca4fe44`) — owns `DEMO-HS101` (`d9f2f662-14dc-4ec8-91b4-eecfd1034bb8`, `BSC-HS` Sem 1 Div A).
- **Student A (Enrolled in `DEMO-DS101`):** `Advait Joshi` (`f65824aa-8d9b-4fcd-a42b-5fbad9b008e1`, `BSCDS-AI` Sem 1 Div A).
- **Student B (Different Class — `BSC-HS`):** `Vihaan Kamble` (`ba5a1cdb-6ad0-41de-807d-96d01e0aaa45`, `BSC-HS` Sem 1 Div A).

---

## Verification Matrix (Tests 1–10)

| # | Test | Status | Evidence |
|---|------|--------|----------|
| 1 | Upload an actual valid PDF through Faculty Portal action | **PASS** | `T1_T2_UPLOAD_PUBLISH_PDF: true`, id `aabae023-1f0b-4e66-ac05-7c5caaa2bf37`, `lecture_unit1.pdf`, `464` bytes |
| 2 | Publish it to an authorised class (`DEMO-DS101`) | **PASS** | Created with `status: PUBLISHED` scoped to `BSCDS-AI` Sem 1 Div A |
| 3 | Download it as an enrolled student (`Student A`) | **PASS** | `GET /api/resources/aabae023-1f0b-4e66-ac05-7c5caaa2bf37/download` → HTTP `200` |
| 4 | Compare downloaded bytes against uploaded bytes | **PASS** | `uploadedBytes: 464`, `downloadedBytes: 464`, SHA-256 `F9162E28314A41CB8967FACDE21DEDBBB82E3781F7B5BE656E55C8CCDD074F30`, `match: true` |
| 5 | Reject unsupported file types and files > 10 MB | **PASS** | `.exe` → rejected (`UNSUPPORTED_FORMAT`); `10 MB + 1 KB` PDF → rejected (`FILE_TOO_LARGE`) |
| 6 | Another class's student (`Student B`) receives `403` | **PASS** | `T6_OTHER_CLASS_STUDENT_STATUS: 403` |
| 7 | Unpublished drafts cannot be downloaded or listed by students | **PASS** | Draft `2b76f320-80e3-4b00-a9e8-65fd86ab9546` → HTTP `403` on download, `SEES_DRAFT_IN_LIST: false` |
| 8 | Faculty B cannot modify/publish/delete/create on Faculty A's assignment | **PASS** | `updateDenied: true`, `statusDenied: true`, `deleteDenied: true`, `createDenied: true` (all `FORBIDDEN`) |
| 9 | Restart dev server and verify uploaded file remains accessible | **PASS** | Killed and restarted `next dev -p 3001`; re-download returned HTTP `200`, `464` bytes, `HASH_MATCH: true` |
| 10 | Confirm protected databases remain unchanged | **PASS** | Verified exact byte size & SHA-256 match before and after (below) |

---

## Protected Database Fingerprints

- **`prisma/dev.db`:** `909,312` bytes — SHA-256 `1025E5BE5875C28FF4D61938C8118E136AF7C6E5209148F283DDBF2AD690B7DE` (unchanged)
- **`prisma/dev.db.pre_notices_migration.bak`:** `749,568` bytes — SHA-256 `66EE497945F228E918FBA9573A4AE79CAAE24A4C05AA123860AAA4C3776A8F26` (unchanged)

---

## Notes & Cleanup

- Synthetic uploaded PDFs (`aabae023-...` and `2b76f320-...`) were deleted during cleanup via `deleteFacultyAcademicResourceAction`.
- The cleanup script logged a non-functional `PrismaClientValidationError` on `session.deleteMany` because `createSession` returned `sessionId` as undefined in the helper wrapper; temporary resources were cleanly deleted and no production or protected files were modified.
- No defects were exposed in `academicResources.ts` or `/api/resources/[id]/download/route.ts`.
- Persistent cloud object storage and a formal Prisma migration remain required prior to production deployment (unchanged from G.3.6.8).

**Stopped after this task.**
