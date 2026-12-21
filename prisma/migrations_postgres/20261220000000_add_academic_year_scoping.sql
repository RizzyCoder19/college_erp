-- Milestone F.1: Add nullable AcademicYear scoping FKs and enforce single current year (PostgreSQL Equivalent)
-- Reference SQL for PostgreSQL cutover. NOT YET RUNTIME-VERIFIED against a live PostgreSQL instance.
-- Nullable FKs preserve ambiguous historical rows without fabricating provenance.

-- AlterTable: TeachingAssignment
ALTER TABLE "TeachingAssignment"
  ADD COLUMN IF NOT EXISTS "academicYearId" TEXT REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX IF NOT EXISTS "TeachingAssignment_academicYearId_idx" ON "TeachingAssignment"("academicYearId");

-- AlterTable: TimetableEntry
ALTER TABLE "TimetableEntry"
  ADD COLUMN IF NOT EXISTS "academicYearId" TEXT REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX IF NOT EXISTS "TimetableEntry_academicYearId_idx" ON "TimetableEntry"("academicYearId");

-- AlterTable: AttendanceSession
ALTER TABLE "AttendanceSession"
  ADD COLUMN IF NOT EXISTS "academicYearId" TEXT REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX IF NOT EXISTS "AttendanceSession_academicYearId_idx" ON "AttendanceSession"("academicYearId");

-- Enforce at most ONE current institutional academic year at the database level
-- Note: PostgreSQL requires boolean TRUE (SQLite uses integer 1).
CREATE UNIQUE INDEX IF NOT EXISTS "idx_single_current_academic_year"
  ON "AcademicYear" ("isCurrent")
  WHERE "isCurrent" = TRUE;
