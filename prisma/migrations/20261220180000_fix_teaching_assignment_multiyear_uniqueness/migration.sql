-- Milestone F.2.0: TeachingAssignment Multi-Year Uniqueness Correction (SQLite)
-- Preserves all existing TeachingAssignment rows and every NULL academicYearId / divisionId.
-- Does NOT modify unrelated tables or backfill historical academicYearId values.

-- Drop old 3-column unique index (prevented same faculty/subject/division across multiple years)
DROP INDEX IF EXISTS "TeachingAssignment_staffId_subjectId_divisionId_key";

-- Case A: Both divisionId and academicYearId present (4-column composite unique index matching Prisma schema)
CREATE UNIQUE INDEX IF NOT EXISTS "TeachingAssignment_staffId_subjectId_divisionId_academicYearId_key"
ON "TeachingAssignment"("staffId", "subjectId", "divisionId", "academicYearId");

-- Case B: Cohort-wide (divisionId IS NULL), academicYearId present
CREATE UNIQUE INDEX IF NOT EXISTS "idx_ta_unique_staff_subject_ay_null_div"
ON "TeachingAssignment"("staffId", "subjectId", "academicYearId")
WHERE "divisionId" IS NULL AND "academicYearId" IS NOT NULL;

-- Case C: Legacy unmapped year (academicYearId IS NULL), divisionId present
CREATE UNIQUE INDEX IF NOT EXISTS "idx_ta_unique_staff_subject_div_null_ay"
ON "TeachingAssignment"("staffId", "subjectId", "divisionId")
WHERE "divisionId" IS NOT NULL AND "academicYearId" IS NULL;

-- Case D: Legacy unmapped year AND cohort-wide (both divisionId and academicYearId NULL)
CREATE UNIQUE INDEX IF NOT EXISTS "idx_ta_unique_staff_subject_null_div_null_ay"
ON "TeachingAssignment"("staffId", "subjectId")
WHERE "divisionId" IS NULL AND "academicYearId" IS NULL;
