import { PrismaClient } from "@prisma/client";

async function applyToDb(dbPath) {
  const prisma = new PrismaClient({
    datasources: { db: { url: `file:${dbPath}` } }
  });

  const triggers = [
    `CREATE TRIGGER IF NOT EXISTS "trig_prevent_update_division_lifecycle_audit"
     BEFORE UPDATE ON "AssessmentDivisionLifecycleAudit"
     BEGIN
       SELECT RAISE(ABORT, 'AssessmentDivisionLifecycleAudit records are immutable and cannot be updated.');
     END;`,
    `CREATE TRIGGER IF NOT EXISTS "trig_prevent_delete_division_lifecycle_audit"
     BEFORE DELETE ON "AssessmentDivisionLifecycleAudit"
     BEGIN
       SELECT RAISE(ABORT, 'AssessmentDivisionLifecycleAudit records are immutable and cannot be deleted.');
     END;`,
    `CREATE TRIGGER IF NOT EXISTS "trig_prevent_update_assessment_revision_audit"
     BEFORE UPDATE ON "AssessmentRevisionAudit"
     BEGIN
       SELECT RAISE(ABORT, 'AssessmentRevisionAudit records are immutable and cannot be updated.');
     END;`,
    `CREATE TRIGGER IF NOT EXISTS "trig_prevent_delete_assessment_revision_audit"
     BEFORE DELETE ON "AssessmentRevisionAudit"
     BEGIN
       SELECT RAISE(ABORT, 'AssessmentRevisionAudit records are immutable and cannot be deleted.');
     END;`,
    `CREATE TRIGGER IF NOT EXISTS "trig_prevent_update_academic_policy_audit"
     BEFORE UPDATE ON "AcademicPolicyAudit"
     BEGIN
       SELECT RAISE(ABORT, 'AcademicPolicyAudit records are immutable and cannot be updated.');
     END;`,
    `CREATE TRIGGER IF NOT EXISTS "trig_prevent_delete_academic_policy_audit"
     BEFORE DELETE ON "AcademicPolicyAudit"
     BEGIN
       SELECT RAISE(ABORT, 'AcademicPolicyAudit records are immutable and cannot be deleted.');
     END;`,
    `CREATE TRIGGER IF NOT EXISTS "trig_prevent_update_governance_audit_log"
     BEFORE UPDATE ON "GovernanceAuditLog"
     BEGIN
       SELECT RAISE(ABORT, 'GovernanceAuditLog records are immutable and cannot be updated.');
     END;`,
    `CREATE TRIGGER IF NOT EXISTS "trig_prevent_delete_governance_audit_log"
     BEFORE DELETE ON "GovernanceAuditLog"
     BEGIN
       SELECT RAISE(ABORT, 'GovernanceAuditLog records are immutable and cannot be deleted.');
     END;`,
    `CREATE TRIGGER IF NOT EXISTS "trig_prevent_update_locked_governance_decision"
     BEFORE UPDATE ON "GovernanceDecision"
     WHEN OLD.isLocked = 1
     BEGIN
       SELECT RAISE(ABORT, 'Locked GovernanceDecision records are immutable and cannot be updated.');
     END;`,
    `CREATE TRIGGER IF NOT EXISTS "trig_prevent_delete_locked_governance_decision"
     BEFORE DELETE ON "GovernanceDecision"
     WHEN OLD.isLocked = 1
     BEGIN
       SELECT RAISE(ABORT, 'Locked GovernanceDecision records are immutable and cannot be deleted.');
     END;`,
    `CREATE TRIGGER IF NOT EXISTS "trig_prevent_update_academic_master_audit"
     BEFORE UPDATE ON "AcademicMasterAudit"
     BEGIN
       SELECT RAISE(ABORT, 'AcademicMasterAudit records are immutable and cannot be updated.');
     END;`,
    `CREATE TRIGGER IF NOT EXISTS "trig_prevent_delete_academic_master_audit"
     BEFORE DELETE ON "AcademicMasterAudit"
     BEGIN
       SELECT RAISE(ABORT, 'AcademicMasterAudit records are immutable and cannot be deleted.');
     END;`,
    `CREATE TRIGGER IF NOT EXISTS "trig_prevent_update_finance_audit_log"
     BEFORE UPDATE ON "FinanceAuditLog"
     BEGIN
       SELECT RAISE(ABORT, 'FinanceAuditLog records are immutable and cannot be updated.');
     END;`,
    `CREATE TRIGGER IF NOT EXISTS "trig_prevent_delete_finance_audit_log"
     BEFORE DELETE ON "FinanceAuditLog"
     BEGIN
       SELECT RAISE(ABORT, 'FinanceAuditLog records are immutable and cannot be deleted.');
     END;`
  ];

  for (const t of triggers) {
    await prisma.$executeRawUnsafe(t);
  }
  console.log(`Triggers applied successfully to ${dbPath}`);
  await prisma.$disconnect();
}

async function main() {
  await applyToDb("G:/rpihm-campusos/prisma/isolated_dev.db");
  await applyToDb("G:/rpihm-campusos/prisma/isolated_test.db");
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
