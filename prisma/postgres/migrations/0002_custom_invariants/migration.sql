-- SQLite migration 20261220180000 nullable-key uniqueness semantics.
CREATE UNIQUE INDEX "idx_ta_unique_staff_subject_ay_null_div" ON "TeachingAssignment" ("staffId", "subjectId", "academicYearId") WHERE "divisionId" IS NULL AND "academicYearId" IS NOT NULL;
CREATE UNIQUE INDEX "idx_ta_unique_staff_subject_div_null_ay" ON "TeachingAssignment" ("staffId", "subjectId", "divisionId") WHERE "divisionId" IS NOT NULL AND "academicYearId" IS NULL;
CREATE UNIQUE INDEX "idx_ta_unique_staff_subject_null_div_null_ay" ON "TeachingAssignment" ("staffId", "subjectId") WHERE "divisionId" IS NULL AND "academicYearId" IS NULL;
-- SQLite migrations 20261118224500 and 20261220000000.
CREATE UNIQUE INDEX "idx_institutional_notice_latest" ON "InstitutionalNotice" (COALESCE("rootNoticeId", "id")) WHERE "isLatest" = true;
CREATE UNIQUE INDEX "idx_single_current_academic_year" ON "AcademicYear" ("isCurrent") WHERE "isCurrent" = true;
-- SQLite migration 20261125000000 CHECK constraints, absent from the Prisma datamodel.
ALTER TABLE "AssessmentDivisionSubmission" ADD CONSTRAINT "assessment_division_status_check" CHECK ("status" IN ('DRAFT', 'SUBMITTED', 'MODERATED', 'APPROVED'));
ALTER TABLE "AssessmentDivisionLifecycleAudit" ADD CONSTRAINT "assessment_division_action_check" CHECK ("action" IN ('INIT_BATCH', 'SAVE_DRAFT', 'SUBMIT', 'MODERATE', 'APPROVE', 'REOPEN'));
ALTER TABLE "AssessmentSubmissionIdempotency" ADD CONSTRAINT "assessment_submission_operation_check" CHECK ("operationType" IN ('SAVE_DRAFT', 'SUBMIT_MARKS', 'MODERATE_MARKS', 'APPROVE_DIVISION', 'REOPEN_DIVISION'));
ALTER TABLE "AssessmentSubmissionIdempotency" ADD CONSTRAINT "assessment_submission_response_check" CHECK ("responseStatus" = 'SUCCESS');

-- Historical SQLite lookup indexes retained for query-plan parity.
CREATE INDEX "InstitutionalDeletionRequest_reviewerId_idx" ON "InstitutionalDeletionRequest" ("reviewerId");
CREATE INDEX "InstitutionalDeletionRequest_targetRecordId_idx" ON "InstitutionalDeletionRequest" ("targetRecordId");

-- SQLite migration 20261227133000 supplies DB defaults in addition to Prisma @updatedAt.
ALTER TABLE "SupportTicket" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "AdmissionApplicant" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "AdmissionApplication" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "LeaveRequest" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;

-- =============================================================================
-- RPIHM CampusOS — PostgreSQL Append-Only & Immutability Trigger Equivalents
-- =============================================================================
-- Separate from SQLite-specific triggers in scripts/apply_isolated_triggers.mjs.
-- Apply after PostgreSQL Prisma migrations are deployed.
-- NOT YET RUNTIME-VERIFIED against a live PostgreSQL instance (local env is SQLite).

CREATE OR REPLACE FUNCTION campusos_prevent_immutable_audit_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION '% records are append-only/immutable and cannot be %d.', TG_TABLE_NAME, LOWER(TG_OP);
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION campusos_prevent_locked_decision_mutation()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD."isLocked" = TRUE THEN
    RAISE EXCEPTION 'Locked GovernanceDecision records are immutable and cannot be %d.', LOWER(TG_OP);
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1-2. AssessmentDivisionLifecycleAudit
DROP TRIGGER IF EXISTS trig_prevent_update_division_lifecycle_audit ON "AssessmentDivisionLifecycleAudit";
CREATE TRIGGER trig_prevent_update_division_lifecycle_audit
  BEFORE UPDATE ON "AssessmentDivisionLifecycleAudit"
  FOR EACH ROW EXECUTE FUNCTION campusos_prevent_immutable_audit_mutation();

DROP TRIGGER IF EXISTS trig_prevent_delete_division_lifecycle_audit ON "AssessmentDivisionLifecycleAudit";
CREATE TRIGGER trig_prevent_delete_division_lifecycle_audit
  BEFORE DELETE ON "AssessmentDivisionLifecycleAudit"
  FOR EACH ROW EXECUTE FUNCTION campusos_prevent_immutable_audit_mutation();

-- 3-4. AssessmentRevisionAudit
DROP TRIGGER IF EXISTS trig_prevent_update_assessment_revision_audit ON "AssessmentRevisionAudit";
CREATE TRIGGER trig_prevent_update_assessment_revision_audit
  BEFORE UPDATE ON "AssessmentRevisionAudit"
  FOR EACH ROW EXECUTE FUNCTION campusos_prevent_immutable_audit_mutation();

DROP TRIGGER IF EXISTS trig_prevent_delete_assessment_revision_audit ON "AssessmentRevisionAudit";
CREATE TRIGGER trig_prevent_delete_assessment_revision_audit
  BEFORE DELETE ON "AssessmentRevisionAudit"
  FOR EACH ROW EXECUTE FUNCTION campusos_prevent_immutable_audit_mutation();

-- 5-6. AcademicPolicyAudit
DROP TRIGGER IF EXISTS trig_prevent_update_academic_policy_audit ON "AcademicPolicyAudit";
CREATE TRIGGER trig_prevent_update_academic_policy_audit
  BEFORE UPDATE ON "AcademicPolicyAudit"
  FOR EACH ROW EXECUTE FUNCTION campusos_prevent_immutable_audit_mutation();

DROP TRIGGER IF EXISTS trig_prevent_delete_academic_policy_audit ON "AcademicPolicyAudit";
CREATE TRIGGER trig_prevent_delete_academic_policy_audit
  BEFORE DELETE ON "AcademicPolicyAudit"
  FOR EACH ROW EXECUTE FUNCTION campusos_prevent_immutable_audit_mutation();

-- 7-8. GovernanceAuditLog
DROP TRIGGER IF EXISTS trig_prevent_update_governance_audit_log ON "GovernanceAuditLog";
CREATE TRIGGER trig_prevent_update_governance_audit_log
  BEFORE UPDATE ON "GovernanceAuditLog"
  FOR EACH ROW EXECUTE FUNCTION campusos_prevent_immutable_audit_mutation();

DROP TRIGGER IF EXISTS trig_prevent_delete_governance_audit_log ON "GovernanceAuditLog";
CREATE TRIGGER trig_prevent_delete_governance_audit_log
  BEFORE DELETE ON "GovernanceAuditLog"
  FOR EACH ROW EXECUTE FUNCTION campusos_prevent_immutable_audit_mutation();

-- 9-10. GovernanceDecision (Locked records)
DROP TRIGGER IF EXISTS trig_prevent_update_locked_governance_decision ON "GovernanceDecision";
CREATE TRIGGER trig_prevent_update_locked_governance_decision
  BEFORE UPDATE ON "GovernanceDecision"
  FOR EACH ROW WHEN (OLD."isLocked" = TRUE)
  EXECUTE FUNCTION campusos_prevent_locked_decision_mutation();

DROP TRIGGER IF EXISTS trig_prevent_delete_locked_governance_decision ON "GovernanceDecision";
CREATE TRIGGER trig_prevent_delete_locked_governance_decision
  BEFORE DELETE ON "GovernanceDecision"
  FOR EACH ROW WHEN (OLD."isLocked" = TRUE)
  EXECUTE FUNCTION campusos_prevent_locked_decision_mutation();

-- 11-12. AcademicMasterAudit
DROP TRIGGER IF EXISTS trig_prevent_update_academic_master_audit ON "AcademicMasterAudit";
CREATE TRIGGER trig_prevent_update_academic_master_audit
  BEFORE UPDATE ON "AcademicMasterAudit"
  FOR EACH ROW EXECUTE FUNCTION campusos_prevent_immutable_audit_mutation();

DROP TRIGGER IF EXISTS trig_prevent_delete_academic_master_audit ON "AcademicMasterAudit";
CREATE TRIGGER trig_prevent_delete_academic_master_audit
  BEFORE DELETE ON "AcademicMasterAudit"
  FOR EACH ROW EXECUTE FUNCTION campusos_prevent_immutable_audit_mutation();

-- 13-14. FinanceAuditLog
DROP TRIGGER IF EXISTS trig_prevent_update_finance_audit_log ON "FinanceAuditLog";
CREATE TRIGGER trig_prevent_update_finance_audit_log
  BEFORE UPDATE ON "FinanceAuditLog"
  FOR EACH ROW EXECUTE FUNCTION campusos_prevent_immutable_audit_mutation();

DROP TRIGGER IF EXISTS trig_prevent_delete_finance_audit_log ON "FinanceAuditLog";
CREATE TRIGGER trig_prevent_delete_finance_audit_log
  BEFORE DELETE ON "FinanceAuditLog"
  FOR EACH ROW EXECUTE FUNCTION campusos_prevent_immutable_audit_mutation();
