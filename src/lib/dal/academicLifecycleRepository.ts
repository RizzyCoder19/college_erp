import prisma from "@/lib/db";
import { Prisma } from "@prisma/client";
import { Result } from "./types";

export type AcademicEntityStatus = "ACTIVE" | "INACTIVE" | "ARCHIVED";
export type AcademicEntityType =
  | "AcademicYear"
  | "Department"
  | "Programme"
  | "Semester"
  | "Subject"
  | "Division";

export type AcademicAuditAction =
  | "CREATE"
  | "UPDATE"
  | "ACTIVATE"
  | "DEACTIVATE"
  | "ARCHIVE"
  | "REACTIVATE"
  | "DELETE";

export interface AcademicAuditActor {
  id: string;
  role: string;
}

export interface AcademicMasterAuditItem {
  id: string;
  actorId: string;
  actorName: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  entityLabel: string | null;
  beforeJson: string | null;
  afterJson: string | null;
  correlationId: string | null;
  createdAt: Date;
}

export interface AcademicMasterAuditFilter {
  entityType?: string;
  action?: string;
  actorId?: string;
  fromDate?: string;
  toDate?: string;
  page?: number;
  pageSize?: number;
}

const VALID_STATUSES: ReadonlySet<AcademicEntityStatus> = new Set([
  "ACTIVE",
  "INACTIVE",
  "ARCHIVED",
]);

const ALLOWED_TRANSITIONS: Record<AcademicEntityStatus, Record<AcademicEntityStatus, AcademicAuditAction | null>> = {
  ACTIVE: { ACTIVE: null, INACTIVE: "DEACTIVATE", ARCHIVED: "ARCHIVE" },
  INACTIVE: { ACTIVE: "ACTIVATE", INACTIVE: null, ARCHIVED: "ARCHIVE" },
  ARCHIVED: { ACTIVE: "REACTIVATE", INACTIVE: null, ARCHIVED: null },
};

export async function recordMasterAuditTx(
  tx: Prisma.TransactionClient,
  params: {
    actor: AcademicAuditActor;
    action: AcademicAuditAction;
    entityType: AcademicEntityType;
    entityId: string;
    entityLabel?: string | null;
    before?: Record<string, unknown> | null;
    after?: Record<string, unknown> | null;
    correlationId?: string | null;
  }
) {
  return tx.academicMasterAudit.create({
    data: {
      actorId: params.actor.id,
      actorRole: params.actor.role,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      entityLabel: params.entityLabel ?? null,
      beforeJson: params.before ? JSON.stringify(params.before) : null,
      afterJson: params.after ? JSON.stringify(params.after) : null,
      correlationId: params.correlationId ?? null,
    },
  });
}

export class AcademicLifecycleRepository {
  /**
   * Transitions an academic master-data entity between ACTIVE, INACTIVE, and ARCHIVED
   * atomically with an AcademicMasterAudit record.
   */
  static async transitionStatus(
    entityType: AcademicEntityType,
    id: string,
    targetStatus: AcademicEntityStatus,
    actor: AcademicAuditActor
  ): Promise<Result<{ id: string; entityType: AcademicEntityType; status: AcademicEntityStatus; archivedAt: Date | null }>> {
    if (!VALID_STATUSES.has(targetStatus)) {
      return { success: false, error: `Invalid lifecycle status "${targetStatus}".`, code: "INVALID_STATUS" };
    }

    try {
      return await prisma.$transaction(async (tx) => {
        let currentStatus: AcademicEntityStatus | null = null;
        let label = id;
        let beforeExtra: Record<string, unknown> = {};
        let afterExtra: Record<string, unknown> = {};

        if (entityType === "AcademicYear") {
          const row = await tx.academicYear.findUnique({ where: { id } });
          if (!row) return { success: false, error: "Academic year not found.", code: "NOT_FOUND" };
          currentStatus = row.status as AcademicEntityStatus;
          label = row.code;
          if (row.isCurrent && targetStatus === "INACTIVE") {
            return {
              success: false,
              error: `Cannot deactivate the current institutional academic year (${row.code}). Set another ACTIVE year as current first.`,
              code: "CANNOT_DEACTIVATE_CURRENT_YEAR",
            };
          }
          if (row.isCurrent && targetStatus === "ARCHIVED") {
            return {
              success: false,
              error: `Cannot archive the current institutional academic year (${row.code}). Set another ACTIVE year as current first.`,
              code: "CANNOT_ARCHIVE_CURRENT_YEAR",
            };
          }
          beforeExtra = { isCurrent: row.isCurrent };
          afterExtra = { isCurrent: row.isCurrent };
        } else if (entityType === "Department") {
          const row = await tx.department.findUnique({ where: { id } });
          if (!row) return { success: false, error: "Department not found.", code: "NOT_FOUND" };
          currentStatus = row.status as AcademicEntityStatus;
          label = row.code;
        } else if (entityType === "Programme") {
          const row = await tx.programme.findUnique({ where: { id }, include: { department: true } });
          if (!row) return { success: false, error: "Programme not found.", code: "NOT_FOUND" };
          if (targetStatus === "ACTIVE" && row.department.status === "ARCHIVED") {
            return {
              success: false,
              error: `Cannot reactivate programme "${row.code}" while parent department "${row.department.code}" is ARCHIVED.`,
              code: "PARENT_ARCHIVED",
            };
          }
          currentStatus = row.status as AcademicEntityStatus;
          label = row.code;
        } else if (entityType === "Semester") {
          const row = await tx.semester.findUnique({ where: { id }, include: { programme: true } });
          if (!row) return { success: false, error: "Semester not found.", code: "NOT_FOUND" };
          if (targetStatus === "ACTIVE" && row.programme.status === "ARCHIVED") {
            return {
              success: false,
              error: `Cannot reactivate Semester ${row.semesterNumber} while parent programme "${row.programme.code}" is ARCHIVED.`,
              code: "PARENT_ARCHIVED",
            };
          }
          currentStatus = row.status as AcademicEntityStatus;
          label = `${row.programme.code} Sem ${row.semesterNumber}`;
        } else if (entityType === "Subject") {
          const row = await tx.subject.findUnique({
            where: { id },
            include: { semester: { include: { programme: true } } },
          });
          if (!row) return { success: false, error: "Subject not found.", code: "NOT_FOUND" };
          if (targetStatus === "ACTIVE" && row.semester.status === "ARCHIVED") {
            return {
              success: false,
              error: `Cannot reactivate subject "${row.code}" while parent Semester ${row.semester.semesterNumber} is ARCHIVED.`,
              code: "PARENT_ARCHIVED",
            };
          }
          currentStatus = row.status as AcademicEntityStatus;
          label = row.code;
        } else if (entityType === "Division") {
          const row = await tx.division.findUnique({
            where: { id },
            include: { semester: { include: { programme: true } } },
          });
          if (!row) return { success: false, error: "Division not found.", code: "NOT_FOUND" };
          if (targetStatus === "ACTIVE" && row.semester.status === "ARCHIVED") {
            return {
              success: false,
              error: `Cannot reactivate division "${row.name}" while parent Semester ${row.semester.semesterNumber} is ARCHIVED.`,
              code: "PARENT_ARCHIVED",
            };
          }
          currentStatus = row.status as AcademicEntityStatus;
          label = `${row.semester.programme.code} Sem ${row.semester.semesterNumber} ${row.name}`;
        }

        if (!currentStatus) {
          return { success: false, error: "Unsupported entity type.", code: "INVALID_ENTITY_TYPE" };
        }

        const auditAction = ALLOWED_TRANSITIONS[currentStatus]?.[targetStatus];
        if (!auditAction) {
          return {
            success: false,
            error: `Invalid lifecycle transition for ${entityType}: ${currentStatus} -> ${targetStatus}.`,
            code: "INVALID_TRANSITION",
          };
        }

        const nextArchivedAt = targetStatus === "ARCHIVED" ? new Date() : null;

        if (entityType === "AcademicYear") {
          await tx.academicYear.update({
            where: { id },
            data: {
              status: targetStatus,
              archivedAt: nextArchivedAt,
              ...(targetStatus === "ARCHIVED" ? { isCurrent: false } : {}),
            },
          });
        } else if (entityType === "Department") {
          await tx.department.update({ where: { id }, data: { status: targetStatus, archivedAt: nextArchivedAt } });
        } else if (entityType === "Programme") {
          await tx.programme.update({ where: { id }, data: { status: targetStatus, archivedAt: nextArchivedAt } });
        } else if (entityType === "Semester") {
          await tx.semester.update({ where: { id }, data: { status: targetStatus, archivedAt: nextArchivedAt } });
        } else if (entityType === "Subject") {
          await tx.subject.update({ where: { id }, data: { status: targetStatus, archivedAt: nextArchivedAt } });
        } else if (entityType === "Division") {
          await tx.division.update({ where: { id }, data: { status: targetStatus, archivedAt: nextArchivedAt } });
        }

        await recordMasterAuditTx(tx, {
          actor,
          action: auditAction,
          entityType,
          entityId: id,
          entityLabel: label,
          before: { status: currentStatus, ...beforeExtra },
          after: { status: targetStatus, archivedAt: nextArchivedAt?.toISOString() ?? null, ...afterExtra },
        });

        return {
          success: true,
          data: { id, entityType, status: targetStatus, archivedAt: nextArchivedAt },
        };
      });
    } catch (error: unknown) {
      return {
        success: false,
        error: error instanceof Error ? error.message : "Failed to transition lifecycle status.",
      };
    }
  }

  /**
   * Queries persistent AcademicMasterAudit history with filters & pagination.
   */
  static async getAudits(filter: AcademicMasterAuditFilter = {}): Promise<
    Result<{
      items: AcademicMasterAuditItem[];
      total: number;
      page: number;
      pageSize: number;
    }>
  > {
    try {
      const page = Math.max(1, Math.floor(filter.page ?? 1));
      const pageSize = Math.min(100, Math.max(1, Math.floor(filter.pageSize ?? 25)));
      const where: Prisma.AcademicMasterAuditWhereInput = {};

      if (filter.entityType && filter.entityType !== "ALL") {
        where.entityType = filter.entityType;
      }
      if (filter.action && filter.action !== "ALL") {
        where.action = filter.action;
      }
      if (filter.actorId && filter.actorId !== "ALL") {
        where.actorId = filter.actorId;
      }
      if (filter.fromDate || filter.toDate) {
        where.createdAt = {};
        if (filter.fromDate) where.createdAt.gte = new Date(filter.fromDate);
        if (filter.toDate) {
          const end = new Date(filter.toDate);
          end.setHours(23, 59, 59, 999);
          where.createdAt.lte = end;
        }
      }

      const [rows, total] = await Promise.all([
        prisma.academicMasterAudit.findMany({
          where,
          include: {
            actor: { select: { id: true, fullName: true, email: true } },
          },
          orderBy: { createdAt: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        prisma.academicMasterAudit.count({ where }),
      ]);

      return {
        success: true,
        data: {
          items: rows.map((r) => ({
            id: r.id,
            actorId: r.actorId,
            actorName: r.actor.fullName,
            actorEmail: r.actor.email,
            actorRole: r.actorRole,
            action: r.action,
            entityType: r.entityType,
            entityId: r.entityId,
            entityLabel: r.entityLabel ?? null,
            beforeJson: r.beforeJson ?? null,
            afterJson: r.afterJson ?? null,
            correlationId: r.correlationId ?? null,
            createdAt: r.createdAt,
          })),
          total,
          page,
          pageSize,
        },
      };
    } catch (error: unknown) {
      return {
        success: false,
        error: error instanceof Error ? error.message : "Failed to load academic master audits.",
      };
    }
  }
}
