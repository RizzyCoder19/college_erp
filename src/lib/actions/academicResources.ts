"use server";

import path from "path";
import fs from "fs";
import crypto from "crypto";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/guards";
import { Result } from "@/lib/dal/types";

// ============================================================================
// TYPES & CONSTANTS
// ============================================================================

export type AcademicResourceCategory =
  | "ASSIGNMENT"
  | "NOTES"
  | "IMPORTANT_QUESTIONS"
  | "SYLLABUS"
  | "PAPER_PATTERN"
  | "ANNOUNCEMENT";

export type AcademicResourceStatus = "DRAFT" | "PUBLISHED";

export interface AcademicResourceDTO {
  id: string;
  category: AcademicResourceCategory;
  status: AcademicResourceStatus;
  title: string;
  description: string;
  unitOrTopic: string | null;
  dueDate: string | null; // ISO date string (YYYY-MM-DD) for assignments
  academicYearCode: string;
  teachingAssignmentId: string;
  subjectId: string;
  subjectCode: string;
  subjectTitle: string;
  programmeId: string;
  programmeCode: string;
  semesterId: string;
  semesterNumber: number;
  divisionId: string | null;
  divisionName: string;
  authorStaffId: string;
  authorName: string;
  fileName: string | null;
  fileMimeType: string | null;
  fileSizeBytes: number | null;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
}

interface StoredAcademicResourceRecord extends AcademicResourceDTO {
  storageKey: string | null;
}

const MAX_RESOURCE_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

const ALLOWED_EXTENSIONS = new Set([".pdf", ".docx", ".pptx", ".jpg", ".jpeg", ".png", ".txt"]);

function getResourceStorageRoot(): string {
  const customRoot = process.env.RESOURCE_STORAGE_ROOT;
  const base = customRoot
    ? path.resolve(customRoot)
    : path.resolve(process.cwd(), "storage/private_documents/academic_resources");
  if (!fs.existsSync(base)) {
    fs.mkdirSync(base, { recursive: true });
  }
  return base;
}

function getIndexPath(): string {
  return path.join(getResourceStorageRoot(), "_index.json");
}

function readAllRecords(): StoredAcademicResourceRecord[] {
  const indexPath = getIndexPath();
  if (!fs.existsSync(indexPath)) return [];
  try {
    const raw = fs.readFileSync(indexPath, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAllRecords(records: StoredAcademicResourceRecord[]): void {
  const indexPath = getIndexPath();
  const tmpPath = `${indexPath}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(records, null, 2), "utf8");
  fs.renameSync(tmpPath, indexPath);
}

function stripPrivateFields(rec: StoredAcademicResourceRecord): AcademicResourceDTO {
  const { storageKey: _unused, ...publicDto } = rec;
  void _unused;
  return publicDto;
}

function resolveSafeFilePath(storageKey: string): string {
  if (!storageKey || storageKey.includes("\0") || path.isAbsolute(storageKey)) {
    throw new Error("Invalid storage key.");
  }
  const root = path.resolve(getResourceStorageRoot());
  const resolved = path.resolve(root, storageKey);
  const rel = path.relative(root, resolved);
  if (rel.startsWith("..") || path.isAbsolute(rel) || rel === "") {
    throw new Error("Path traversal detected.");
  }
  return resolved;
}

function validateResourceFile(
  buffer: Buffer,
  originalFileName: string
): Result<{ mimeType: string; safeName: string; ext: string }> {
  if (!buffer || buffer.length === 0) {
    return { success: false, error: "Uploaded file is empty (0 bytes).", code: "EMPTY_FILE" };
  }
  if (buffer.length > MAX_RESOURCE_FILE_SIZE) {
    return { success: false, error: "File size exceeds 10 MB limit.", code: "FILE_TOO_LARGE" };
  }
  const ext = path.extname(originalFileName || "").toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return {
      success: false,
      error: `Unsupported file type '${ext}'. Allowed: PDF, DOCX, PPTX, JPG, PNG, TXT.`,
      code: "UNSUPPORTED_FORMAT",
    };
  }

  // Magic byte verification
  let mimeType = "";
  if (buffer.length >= 5 && buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46 && buffer[4] === 0x2d) {
    mimeType = "application/pdf";
  } else if (buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04 && (ext === ".docx" || ext === ".pptx")) {
    mimeType =
      ext === ".docx"
        ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        : "application/vnd.openxmlformats-officedocument.presentationml.presentation";
  } else if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    mimeType = "image/jpeg";
  } else if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    mimeType = "image/png";
  } else if (ext === ".txt") {
    mimeType = "text/plain; charset=utf-8";
  } else {
    return {
      success: false,
      error: "File content does not match the declared extension signature.",
      code: "INVALID_SIGNATURE",
    };
  }

  const base = path.basename(originalFileName, ext).slice(0, 80).replace(/[^a-zA-Z0-9_\-. ]/g, "_").trim() || "resource";
  return { success: true, data: { mimeType, safeName: `${base}${ext}`, ext } };
}

// ============================================================================
// FACULTY ACTIONS (STRICTLY SESSION-OWNED TEACHING ASSIGNMENTS)
// ============================================================================

export async function listFacultyAcademicResourcesAction(): Promise<Result<AcademicResourceDTO[]>> {
  const user = await getCurrentUser();
  if (!user) return { success: false, error: "Authentication required.", code: "UNAUTHORIZED" };
  if (user.role !== "FACULTY_MEMBER" || !user.staffId) {
    return { success: false, error: "Faculty authorization required.", code: "FORBIDDEN" };
  }

  const records = readAllRecords()
    .filter((r) => r.authorStaffId === user.staffId)
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .map(stripPrivateFields);

  return { success: true, data: records };
}

export async function createFacultyAcademicResourceAction(
  formData: FormData
): Promise<Result<AcademicResourceDTO>> {
  const user = await getCurrentUser();
  if (!user) return { success: false, error: "Authentication required.", code: "UNAUTHORIZED" };
  if (user.role !== "FACULTY_MEMBER" || !user.staffId) {
    return { success: false, error: "Faculty authorization required.", code: "FORBIDDEN" };
  }

  const teachingAssignmentId = String(formData.get("teachingAssignmentId") || "").trim();
  const category = String(formData.get("category") || "").trim() as AcademicResourceCategory;
  const statusRaw = String(formData.get("status") || "DRAFT").trim().toUpperCase();
  const status: AcademicResourceStatus = statusRaw === "PUBLISHED" ? "PUBLISHED" : "DRAFT";
  const title = String(formData.get("title") || "").trim();
  const description = String(formData.get("description") || "").trim();
  const unitOrTopic = String(formData.get("unitOrTopic") || "").trim() || null;
  const dueDate = String(formData.get("dueDate") || "").trim() || null;
  const academicYearCode = String(formData.get("academicYearCode") || "2026-27").trim();

  const validCategories: AcademicResourceCategory[] = [
    "ASSIGNMENT",
    "NOTES",
    "IMPORTANT_QUESTIONS",
    "SYLLABUS",
    "PAPER_PATTERN",
    "ANNOUNCEMENT",
  ];
  if (!validCategories.includes(category)) {
    return { success: false, error: "Invalid resource category.", code: "VALIDATION_ERROR" };
  }
  if (!title || title.length < 3) {
    return { success: false, error: "Title must be at least 3 characters.", code: "VALIDATION_ERROR" };
  }
  if (!description || description.length < 5) {
    return { success: false, error: "Instructions or description is required.", code: "VALIDATION_ERROR" };
  }

  // Verify faculty owns this teaching assignment on the server
  const assignment = await prisma.teachingAssignment.findUnique({
    where: { id: teachingAssignmentId },
    include: {
      staff: { select: { id: true, fullName: true } },
      division: { select: { id: true, name: true } },
      subject: {
        include: {
          semester: { include: { programme: { select: { id: true, code: true } } } },
        },
      },
    },
  });

  if (!assignment || assignment.staffId !== user.staffId) {
    return {
      success: false,
      error: "Access denied. You may only publish resources to your own assigned classes.",
      code: "FORBIDDEN",
    };
  }

  let storageKey: string | null = null;
  let fileName: string | null = null;
  let fileMimeType: string | null = null;
  let fileSizeBytes: number | null = null;

  const uploaded = formData.get("file");
  if (uploaded && typeof uploaded === "object" && "arrayBuffer" in uploaded && (uploaded as File).size > 0) {
    const fileObj = uploaded as File;
    const buffer = Buffer.from(await fileObj.arrayBuffer());
    const validation = validateResourceFile(buffer, fileObj.name);
    if (!validation.success || !validation.data) {
      return { success: false, error: validation.error || "Invalid file.", code: validation.code || "INVALID_FILE" };
    }
    const key = `${crypto.randomUUID()}${validation.data.ext}`;
    const safePath = resolveSafeFilePath(key);
    fs.writeFileSync(safePath, buffer);
    storageKey = key;
    fileName = validation.data.safeName;
    fileMimeType = validation.data.mimeType;
    fileSizeBytes = buffer.length;
  }

  const nowIso = new Date().toISOString();
  const record: StoredAcademicResourceRecord = {
    id: crypto.randomUUID(),
    category,
    status,
    title,
    description,
    unitOrTopic,
    dueDate,
    academicYearCode,
    teachingAssignmentId: assignment.id,
    subjectId: assignment.subjectId,
    subjectCode: assignment.subject.code,
    subjectTitle: assignment.subject.title,
    programmeId: assignment.subject.semester.programme.id,
    programmeCode: assignment.subject.semester.programme.code,
    semesterId: assignment.subject.semesterId,
    semesterNumber: assignment.subject.semester.semesterNumber,
    divisionId: assignment.divisionId,
    divisionName: assignment.division?.name || "Cohort-Wide",
    authorStaffId: user.staffId,
    authorName: assignment.staff.fullName,
    fileName,
    fileMimeType,
    fileSizeBytes,
    storageKey,
    createdAt: nowIso,
    updatedAt: nowIso,
    publishedAt: status === "PUBLISHED" ? nowIso : null,
  };

  const all = readAllRecords();
  all.push(record);
  writeAllRecords(all);

  return { success: true, data: stripPrivateFields(record) };
}

export async function updateFacultyResourceStatusAction(
  resourceId: string,
  status: AcademicResourceStatus
): Promise<Result<AcademicResourceDTO>> {
  const user = await getCurrentUser();
  if (!user) return { success: false, error: "Authentication required.", code: "UNAUTHORIZED" };
  if (user.role !== "FACULTY_MEMBER" || !user.staffId) {
    return { success: false, error: "Faculty authorization required.", code: "FORBIDDEN" };
  }

  const all = readAllRecords();
  const idx = all.findIndex((r) => r.id === resourceId);
  if (idx === -1) return { success: false, error: "Resource not found.", code: "NOT_FOUND" };
  if (all[idx].authorStaffId !== user.staffId) {
    return { success: false, error: "Access denied. You do not own this resource.", code: "FORBIDDEN" };
  }

  const nowIso = new Date().toISOString();
  all[idx] = {
    ...all[idx],
    status,
    updatedAt: nowIso,
    publishedAt: status === "PUBLISHED" ? all[idx].publishedAt || nowIso : null,
  };
  writeAllRecords(all);
  return { success: true, data: stripPrivateFields(all[idx]) };
}

export async function updateFacultyAcademicResourceAction(
  resourceId: string,
  input: {
    title: string;
    description: string;
    unitOrTopic?: string | null;
    dueDate?: string | null;
    status?: AcademicResourceStatus;
  }
): Promise<Result<AcademicResourceDTO>> {
  const user = await getCurrentUser();
  if (!user) return { success: false, error: "Authentication required.", code: "UNAUTHORIZED" };
  if (user.role !== "FACULTY_MEMBER" || !user.staffId) {
    return { success: false, error: "Faculty authorization required.", code: "FORBIDDEN" };
  }

  const all = readAllRecords();
  const idx = all.findIndex((r) => r.id === resourceId);
  if (idx === -1) return { success: false, error: "Resource not found.", code: "NOT_FOUND" };
  if (all[idx].authorStaffId !== user.staffId) {
    return { success: false, error: "Access denied. You do not own this resource.", code: "FORBIDDEN" };
  }

  const nowIso = new Date().toISOString();
  const nextStatus = input.status ?? all[idx].status;
  all[idx] = {
    ...all[idx],
    title: input.title.trim() || all[idx].title,
    description: input.description.trim() || all[idx].description,
    unitOrTopic: input.unitOrTopic !== undefined ? (input.unitOrTopic?.trim() || null) : all[idx].unitOrTopic,
    dueDate: input.dueDate !== undefined ? (input.dueDate?.trim() || null) : all[idx].dueDate,
    status: nextStatus,
    updatedAt: nowIso,
    publishedAt: nextStatus === "PUBLISHED" ? all[idx].publishedAt || nowIso : null,
  };
  writeAllRecords(all);
  return { success: true, data: stripPrivateFields(all[idx]) };
}

export async function deleteFacultyAcademicResourceAction(
  resourceId: string
): Promise<Result<{ deleted: boolean }>> {
  const user = await getCurrentUser();
  if (!user) return { success: false, error: "Authentication required.", code: "UNAUTHORIZED" };
  if (user.role !== "FACULTY_MEMBER" || !user.staffId) {
    return { success: false, error: "Faculty authorization required.", code: "FORBIDDEN" };
  }

  const all = readAllRecords();
  const idx = all.findIndex((r) => r.id === resourceId);
  if (idx === -1) return { success: false, error: "Resource not found.", code: "NOT_FOUND" };
  if (all[idx].authorStaffId !== user.staffId) {
    return { success: false, error: "Access denied. You do not own this resource.", code: "FORBIDDEN" };
  }

  const [removed] = all.splice(idx, 1);
  if (removed.storageKey) {
    try {
      const p = resolveSafeFilePath(removed.storageKey);
      if (fs.existsSync(p)) fs.unlinkSync(p);
    } catch {
      // ignore missing file cleanup
    }
  }
  writeAllRecords(all);
  return { success: true, data: { deleted: true } };
}

// ============================================================================
// STUDENT ACTIONS (STRICTLY ENROLMENT-SCOPED, PUBLISHED ONLY)
// ============================================================================

export async function listStudentLearningResourcesAction(): Promise<Result<AcademicResourceDTO[]>> {
  const user = await getCurrentUser();
  if (!user) return { success: false, error: "Authentication required.", code: "UNAUTHORIZED" };
  if (user.role !== "STUDENT_VIEWER" || !user.studentId) {
    return { success: false, error: "Student authorization required.", code: "FORBIDDEN" };
  }

  const enrolments = await prisma.enrolment.findMany({
    where: { studentId: user.studentId, status: "ENROLLED" },
    select: { programmeId: true, semesterId: true, divisionId: true },
  });

  if (enrolments.length === 0) {
    return { success: true, data: [] };
  }

  const visible = readAllRecords()
    .filter((r) => {
      if (r.status !== "PUBLISHED") return false;
      return enrolments.some(
        (e) =>
          e.programmeId === r.programmeId &&
          e.semesterId === r.semesterId &&
          (r.divisionId === null || r.divisionId === e.divisionId)
      );
    })
    .sort((a, b) => new Date(b.publishedAt || b.updatedAt).getTime() - new Date(a.publishedAt || a.updatedAt).getTime())
    .map(stripPrivateFields);

  return { success: true, data: visible };
}

// ============================================================================
// AUTHORIZED DOWNLOAD RESOLVER (FOR /api/resources/[id]/download)
// ============================================================================

export async function resolveAuthorizedResourceFile(
  resourceId: string
): Promise<Result<{ buffer: Buffer; fileName: string; mimeType: string }>> {
  const user = await getCurrentUser();
  if (!user) return { success: false, error: "Authentication required.", code: "UNAUTHORIZED" };

  const rec = readAllRecords().find((r) => r.id === resourceId);
  if (!rec) return { success: false, error: "Resource not found.", code: "NOT_FOUND" };

  let authorized = false;
  if (user.role === "FACULTY_MEMBER" && user.staffId === rec.authorStaffId) {
    authorized = true;
  } else if (user.role === "SYSTEM_ADMIN" || user.role === "ACADEMIC_ADMIN") {
    authorized = true;
  } else if (user.role === "STUDENT_VIEWER" && user.studentId && rec.status === "PUBLISHED") {
    const enrolled = await prisma.enrolment.findFirst({
      where: {
        studentId: user.studentId,
        status: "ENROLLED",
        programmeId: rec.programmeId,
        semesterId: rec.semesterId,
        ...(rec.divisionId ? { divisionId: rec.divisionId } : {}),
      },
      select: { id: true },
    });
    authorized = Boolean(enrolled);
  }

  if (!authorized) {
    return { success: false, error: "Access denied.", code: "FORBIDDEN" };
  }
  if (!rec.storageKey || !rec.fileName || !rec.fileMimeType) {
    return { success: false, error: "No file attached to this resource.", code: "NOT_FOUND" };
  }

  const safePath = resolveSafeFilePath(rec.storageKey);
  if (!fs.existsSync(safePath)) {
    return { success: false, error: "Stored file not found.", code: "NOT_FOUND" };
  }

  const buffer = fs.readFileSync(safePath);
  return {
    success: true,
    data: { buffer, fileName: rec.fileName, mimeType: rec.fileMimeType },
  };
}
