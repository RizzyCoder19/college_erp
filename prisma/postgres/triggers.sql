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
