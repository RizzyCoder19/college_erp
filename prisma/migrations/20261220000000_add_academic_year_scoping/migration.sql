-- Milestone F.1: Add nullable AcademicYear scoping FKs and enforce single current year
-- Nullable FKs preserve ambiguous historical rows without fabricating provenance.

-- AlterTable: TeachingAssignment
ALTER TABLE "TeachingAssignment" ADD COLUMN "academicYearId" TEXT REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX IF NOT EXISTS "TeachingAssignment_academicYearId_idx" ON "TeachingAssignment"("academicYearId");

-- AlterTable: TimetableEntry
ALTER TABLE "TimetableEntry" ADD COLUMN "academicYearId" TEXT REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX IF NOT EXISTS "TimetableEntry_academicYearId_idx" ON "TimetableEntry"("academicYearId");

-- AlterTable: AttendanceSession
ALTER TABLE "AttendanceSession" ADD COLUMN "academicYearId" TEXT REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX IF NOT EXISTS "AttendanceSession_academicYearId_idx" ON "AttendanceSession"("academicYearId");

-- Enforce at most ONE current institutional academic year at the database level
CREATE UNIQUE INDEX IF NOT EXISTS "idx_single_current_academic_year"
ON "AcademicYear" ("isCurrent")
WHERE "isCurrent" = 1;
