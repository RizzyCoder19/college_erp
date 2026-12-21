import { DatabaseSync } from "node:sqlite";
import path from "node:path";

const isolatedDbPath = path.resolve(process.cwd(), "prisma/isolated_test.db");
const db = new DatabaseSync(isolatedDbPath);

db.exec(`
CREATE TABLE IF NOT EXISTS "InstitutionalDeletionRequest" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "entityType" TEXT NOT NULL,
  "targetRecordId" TEXT NOT NULL,
  "targetRecordSummary" TEXT,
  "reason" TEXT NOT NULL,
  "requesterId" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "reviewerId" TEXT,
  "reviewedAt" DATETIME,
  "decisionNote" TEXT,
  "executionSuccess" BOOLEAN,
  "executionOutcome" TEXT,
  FOREIGN KEY ("requesterId") REFERENCES "UserAccount"("id") ON DELETE RESTRICT,
  FOREIGN KEY ("reviewerId") REFERENCES "UserAccount"("id") ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS "InstitutionalDeletionRequest_status_idx" ON "InstitutionalDeletionRequest"("status");
CREATE INDEX IF NOT EXISTS "InstitutionalDeletionRequest_entityType_targetRecordId_idx" ON "InstitutionalDeletionRequest"("entityType", "targetRecordId");
CREATE INDEX IF NOT EXISTS "InstitutionalDeletionRequest_requesterId_idx" ON "InstitutionalDeletionRequest"("requesterId");
`);

db.close();
console.log("InstitutionalDeletionRequest table and indexes verified in isolated_test.db");
