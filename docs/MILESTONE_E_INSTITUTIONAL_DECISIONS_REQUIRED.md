# RPIHM CampusOS — Institutional Decisions Required

**Companion to:** `docs/MILESTONE_E_INSTITUTIONAL_READINESS_AND_UNIFIED_ERP_BLUEPRINT.md`  
**Date:** 2026-12-20

The following decisions require **actual R.P. Institute of Hospitality & Management (RPIHM) leadership input** and must **not** be invented by engineering:

---

## 1. Academic Governance & Examinations (Blocks Official Result Publication)
- **Academic Council Charter:** Verified list of Council members, Chairperson, Secretary, quorum requirements, voting thresholds, and whether Principal ratification alone is permitted for specific policies.
- **Grading & Passing Policy:** Official passing marks per component (theory/practical/internal), grace marks policy, rounding rules, SGPA/CGPA formula, grade-point scale, and ATKT/detention rules.
- **Official Transcript / Marksheet Signatories:** Authorized names, designations, and approval workflow for official result publication.

## 2. Finance & Accounts (Blocks Milestone D.4)
- **Concessions & Waivers:** Which categories exist (scholarship, merit, staff ward, etc.), fixed vs percentage rules, required supporting documents, and approval authority.
- **Refunds & Reversals:** Refund eligibility rules (withdrawal deadlines, deductions), distinction between cashier reversal vs approved refund, and approval chain.
- **Installments & Late Fees:** Whether installment plans are permitted, standard installment counts/due dates, grace periods, and any late-fee policy.
- **Official Receipt Metadata:** Verified college address, registration/affiliation text, GSTIN (if applicable), bank details (if to be displayed), and authorized signatory details. *(Currently omitted intentionally rather than fabricated.)*
- **Role Separation:** Whether a dedicated `BURSAR` / `ACCOUNTS_OFFICER` role or dual-control approval is required separate from `SYSTEM_ADMIN` / `ACADEMIC_ADMIN`.

## 3. Data Onboarding & Provenance (Blocks Bulk Import)
- **Verified Master Data Files:** Official CSV/Excel rosters for current Students (with real PRNs, roll numbers, guardian contacts, and active enrolments), Faculty/Staff (with verified designations and employee IDs), and academic structures.
- **Historical Finance Cutover:** Whether historical invoices and receipts will be imported or only opening balances going forward.
- **Photograph Consent & Storage Policy:** Policy for collecting, storing, and displaying student and faculty photographs inside the ERP and portals.

## 4. Academic Calendar & Year Rollover
- **Official Academic Year Dates:** Exact start/end dates for each active and upcoming academic year and term.
- **Division Naming & Reuse:** Whether divisions (e.g., `Division A`) are defined fresh per academic year or reused across years.

## 5. Placements, Facilities & Support (Blocks Modules G.1 / G.2)
- **Placements Scope:** Eligibility criteria, placement coordinator role, required recruiter/drive/offer tracking fields, and whether students self-apply in the portal.
- **Facilities Scope:** Actual list of kitchens, labs, classrooms, capacities, asset categories, and who receives/resolves maintenance requests.
- **Help & Support Scope:** Ticket categories, escalation ownership (IT vs Admin vs Registrar), and any expected response-time guidelines.

## 6. Production Hosting & Infrastructure
- **Database Hosting:** Target PostgreSQL provider and backup/retention policy.
- **Production Auth Infrastructure:** Shared store (e.g., Redis/Upstash) for multi-instance login rate limiting.
- **Operational Migration Authorization:** Explicit sign-off window to apply formal migrations to live/operational databases.
