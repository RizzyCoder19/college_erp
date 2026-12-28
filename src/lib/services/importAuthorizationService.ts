import prisma from "@/lib/db";
import { HOD_PROGRAMME_CODES } from "@/lib/auth/programmeScope";
import { hasPermission, type Role } from "@/lib/auth/roles";
import { Prisma, type PrismaClient } from "@prisma/client";

export type ImportEntityType = "STUDENT" | "FACULTY";
export type ImportJobAction = "CREATE" | "VIEW" | "APPROVE" | "CANCEL" | "PROCESS";

export interface ImportScopeSnapshot {
  version: 1;
  unrestricted: boolean;
  programmeIds: string[];
  departmentIds: string[];
}

export interface ImportAuthority {
  actorId: string;
  role: Role;
  entityType: ImportEntityType;
  scope: ImportScopeSnapshot;
}

export interface ImportJobAccessRecord {
  entityType: string;
  requestedByUserId: string;
  approvedByUserId: string | null;
  scopeSnapshotJson: string;
}

export class ImportAuthorizationError extends Error {
  constructor(readonly code: "IMPORT_FORBIDDEN" | "IMPORT_SCOPE_CHANGED" | "IMPORT_ACCOUNT_INACTIVE") {
    super(code);
    this.name = "ImportAuthorizationError";
  }
}

type DbReader = PrismaClient | Prisma.TransactionClient;
const ROLE_VALUES = new Set<Role>([
  "SYSTEM_ADMIN",
  "ACADEMIC_ADMIN",
  "FACULTY_MEMBER",
  "STUDENT_VIEWER",
]);

interface AccountRow { id: string; role: string; isActive: number | boolean; }
interface ProgrammeRow { id: string; departmentId: string; }

function sortedUnique(values: string[]): string[] {
  return [...new Set(values)].sort();
}

export function serializeImportScopeSnapshot(scope: ImportScopeSnapshot): string {
  return JSON.stringify({
    version: 1,
    unrestricted: scope.unrestricted,
    programmeIds: sortedUnique(scope.programmeIds),
    departmentIds: sortedUnique(scope.departmentIds),
  });
}

export function parseImportScopeSnapshot(value: string): ImportScopeSnapshot | null {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object") return null;
    const candidate = parsed as Partial<ImportScopeSnapshot>;
    if (
      candidate.version !== 1 ||
      typeof candidate.unrestricted !== "boolean" ||
      !Array.isArray(candidate.programmeIds) ||
      !candidate.programmeIds.every((item) => typeof item === "string") ||
      !Array.isArray(candidate.departmentIds) ||
      !candidate.departmentIds.every((item) => typeof item === "string")
    ) return null;
    return {
      version: 1,
      unrestricted: candidate.unrestricted,
      programmeIds: sortedUnique(candidate.programmeIds),
      departmentIds: sortedUnique(candidate.departmentIds),
    };
  } catch {
    return null;
  }
}

function snapshotsEqual(left: ImportScopeSnapshot, right: ImportScopeSnapshot): boolean {
  return serializeImportScopeSnapshot(left) === serializeImportScopeSnapshot(right);
}

/** Resolve authority from the persisted account and database scope, never from client role/scope fields. */
export async function resolveImportAuthority(
  actorId: string,
  entityType: ImportEntityType,
  db: DbReader = prisma
): Promise<ImportAuthority> {
  const accounts = await db.$queryRaw<AccountRow[]>`
    SELECT "id", "role", "isActive" FROM "UserAccount" WHERE "id" = ${actorId} LIMIT 1
  `;
  const account = accounts[0];
  if (!account || !Boolean(account.isActive)) throw new ImportAuthorizationError("IMPORT_ACCOUNT_INACTIVE");
  if (!ROLE_VALUES.has(account.role as Role)) throw new ImportAuthorizationError("IMPORT_FORBIDDEN");
  const role = account.role as Role;

  if (entityType === "FACULTY") {
    if (role !== "SYSTEM_ADMIN") throw new ImportAuthorizationError("IMPORT_FORBIDDEN");
    return {
      actorId: account.id,
      role,
      entityType,
      scope: { version: 1, unrestricted: true, programmeIds: [], departmentIds: [] },
    };
  }

  if (!hasPermission(role, "MANAGE_ACADEMICS")) throw new ImportAuthorizationError("IMPORT_FORBIDDEN");
  if (role === "SYSTEM_ADMIN") {
    return {
      actorId: account.id,
      role,
      entityType,
      scope: { version: 1, unrestricted: true, programmeIds: [], departmentIds: [] },
    };
  }

  // Match the existing provisional HOD programme scope. No per-account HOD
  // assignments exist in the current application model.
  const years = await db.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "AcademicYear" WHERE "isCurrent" = TRUE AND "status" = 'ACTIVE' LIMIT 2
  `;
  if (years.length !== 1) throw new ImportAuthorizationError("IMPORT_FORBIDDEN");
  const programmes = await db.$queryRaw<ProgrammeRow[]>`
    SELECT "id", "departmentId" FROM "Programme" WHERE "code" IN (${Prisma.join([...HOD_PROGRAMME_CODES])})
  `;
  return {
    actorId: account.id,
    role,
    entityType,
    scope: {
      version: 1,
      unrestricted: false,
      programmeIds: sortedUnique(programmes.map((row) => row.id)),
      departmentIds: sortedUnique(programmes.map((row) => row.departmentId)),
    },
  };
}

export async function authorizeImportJobAction(
  actorId: string,
  job: ImportJobAccessRecord,
  action: Exclude<ImportJobAction, "CREATE">,
  db: DbReader = prisma
): Promise<ImportAuthority> {
  if (job.entityType !== "STUDENT" && job.entityType !== "FACULTY") {
    throw new ImportAuthorizationError("IMPORT_FORBIDDEN");
  }
  const authority = await resolveImportAuthority(actorId, job.entityType, db);
  const isOwner = job.requestedByUserId === actorId;
  const isApprover = job.approvedByUserId === actorId;
  if (authority.role !== "SYSTEM_ADMIN" && !isOwner && !(action === "VIEW" && isApprover)) {
    throw new ImportAuthorizationError("IMPORT_FORBIDDEN");
  }

  const storedScope = parseImportScopeSnapshot(job.scopeSnapshotJson);
  if (!storedScope) throw new ImportAuthorizationError("IMPORT_SCOPE_CHANGED");
  const initiator = await resolveImportAuthority(job.requestedByUserId, job.entityType, db);
  if (!snapshotsEqual(storedScope, initiator.scope)) throw new ImportAuthorizationError("IMPORT_SCOPE_CHANGED");
  if (action === "APPROVE" && job.approvedByUserId && job.approvedByUserId !== actorId) {
    throw new ImportAuthorizationError("IMPORT_FORBIDDEN");
  }
  return authority;
}
