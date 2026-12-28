# RPIHM CampusOS — Institutional Decision Register

**Maintained As:** Single source of pending owner/HOD/institutional approvals.  
**Rule:** Provisional development defaults are **never** presented as officially approved RPIHM policies.  
**Last Updated:** 2026-12-25

| ID | Topic | Current Provisional Default | Status | Owner Action Required |
| --- | --- | --- | --- | --- |
| **D01–D10** | **Finance & Invoice Governance** (`docs/G5_5_12_INSTITUTIONAL_OWNER_DECISION_PACK.md`) | Live `FeeHead` descriptions; JS `Number`/Prisma `Float`; no automated refund/late-fee/concession engine | **PENDING** | Approve immutable invoice-line snapshot schema, exact-money/paise representation, numbering rules, refund/reversal policy, carryover, late fees, and concessions. |
| **DEC-HOD-01** | **HOD (`ACADEMIC_ADMIN`) Programme Scope** | Allowed: `ADM`, `TC`, `BSCDS-AI`, `BSCIT`, `BSCCS`. Excluded: `BSC-HS`, `BA-CUL`, `CUL`. No delete privilege. | **PENDING** | Confirm exact authorised programmes and whether delete requests require Principal approval. |
| **DEC-HOD-02** | **HOD Faculty Management Scope** | `src/lib/actions/faculty.ts` checks `WRITE_FACULTY`, not department scope. | **PENDING** | Confirm whether HODs may edit all departments' staff or only their own department. |
| **DEC-ACAD-01** | **Examination & Grading Policy** | Official compilation/approval/publication blocked until ratified `AcademicPolicy` exists; weighted formulas unsupported. | **PENDING** | Ratify University of Mumbai grading, pass/ATKT/grace thresholds, and weighted component formulas. |
| **DEC-SCOPE-01** | **Admissions Funnel & Leave Management** | Direct student registration (no applicant/merit/waitlist funnel). Attendance supports `EXCUSED` but has no leave request/approval workflow. | **PENDING** | Decide whether Admissions funnel & Leave Management are required for v1 or deferred. |
| **DEC-SCOPE-02** | **Help & Support Ticketing** | Static `/modules/help` guidance UI only. | **PENDING** | Decide whether ticket submission/escalation persistence is needed for v1. |
| **DEC-SEARCH-01** | **Student Search Visibility of Staff `employeeId`** | `search.ts` returns active staff name, designation, department, `employeeId` (omits email) to `STUDENT_VIEWER`. | **PENDING** | Confirm whether `employeeId` should be hidden from students. |
| **DEC-SEC-01** | **Credential Rotation (`e1d41af`)** | `scripts/provision_targeted_accounts.ts` sanitized in working tree to use `process.env`. | **PENDING** | Rotate any reusable credentials created by the old script; decide if Git history scrubbing is required. |
| **DEC-DB-01** | **Canonical Dev DB & PostgreSQL Migration Timing** | `prisma/dev.db` (`1,486,848` B) identified as best non-bulk local candidate; all 5 protected DBs remain untouched. | **PENDING** | Confirm canonical baseline and approve separate PostgreSQL staging migration once `D01–D10` snapshots are settled. |
| **DEC-ASSET-01** | **Campus Hero Photo & Portrait Consent** | `campus-illuminated-sign.png` (`810×594` px); stock portraits labelled illustrative. | **PENDING** | Supply `>= 1600px` campus photo and confirm institutional photograph consent/retention policy before real student photo onboarding. |
