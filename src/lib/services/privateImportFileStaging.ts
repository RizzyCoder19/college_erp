import { createHash, randomBytes } from "node:crypto";
import { open, lstat, mkdir, realpath, unlink, link } from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createReadStream } from "node:fs";
import prisma from "@/lib/db";
import { authorizeImportJobAction } from "@/lib/services/importAuthorizationService";
import { findImportJob, markImportUploaded, markImportUploadFailed, revokeStagedImportFile } from "@/lib/services/importJobLifecycle";

const DEFAULT_MAX_BYTES = 50 * 1024 * 1024;
const DEFAULT_MAX_ROWS = 25_000;
const MAX_CSV_FIELD_CHARS = 65_536;
const MAX_CSV_COLUMNS = 256;
const KEY_RE = /^[a-f0-9]{64}$/;

export type StageCode = "INVALID_FILENAME" | "INVALID_EXTENSION" | "INVALID_MIME" | "EMPTY_FILE" | "FILE_TOO_LARGE" | "INVALID_UTF8" | "UNSUPPORTED_CONTENT" | "INVALID_CSV" | "INVALID_HEADER" | "ROW_LIMIT" | "STORAGE_UNAVAILABLE" | "JOB_NOT_UPLOADABLE" | "FILE_INTEGRITY_FAILED";
export class ImportStagingError extends Error {
  constructor(readonly code: StageCode, message: string = code) { super(message); this.name = "ImportStagingError"; }
}
export interface CsvValidation { header: string[]; dataRows: number; }
export interface StagedFileResult { jobId: string; status: "UPLOADED"; fileName: string; byteLength: number; sha256: string; format: "CSV"; header: string[]; dataRows: number; }

function positiveInt(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : fallback;
}
export function importFileLimits() {
  return { maxBytes: positiveInt(process.env.CAMPUSOS_IMPORT_MAX_FILE_BYTES, DEFAULT_MAX_BYTES), maxRows: positiveInt(process.env.CAMPUSOS_IMPORT_MAX_ROWS, DEFAULT_MAX_ROWS) };
}
function displayName(raw: string): string {
  if (!raw || raw.length > 255 || /[\u0000-\u001f\u007f]/.test(raw) || raw.includes("/") || raw.includes("\\") || raw.includes("..")) throw new ImportStagingError("INVALID_FILENAME");
  if (path.basename(raw) !== raw || !raw.toLowerCase().endsWith(".csv")) throw new ImportStagingError("INVALID_EXTENSION");
  return raw.trim();
}
function validateMime(value: string): void {
  const mime = value.split(";", 1)[0].trim().toLowerCase();
  if (mime !== "text/csv" && mime !== "application/csv" && mime !== "application/vnd.ms-excel") throw new ImportStagingError("INVALID_MIME");
}
function rootCandidate(): string {
  const configured = process.env.CAMPUSOS_IMPORT_STORAGE_DIR;
  if (process.env.NODE_ENV === "production" && !configured) throw new ImportStagingError("STORAGE_UNAVAILABLE");
  return path.resolve(configured || path.join(process.cwd(), "..", "campusos-private-import-staging"));
}
async function privateRoot(): Promise<string> {
  const root = rootCandidate();
  const repo = path.resolve(process.cwd());
  if (root.toLowerCase().startsWith(`${repo.toLowerCase()}${path.sep}`) || root.toLowerCase() === path.join(repo, "public").toLowerCase() || root.toLowerCase().includes(`${path.sep}.next${path.sep}static`)) throw new ImportStagingError("STORAGE_UNAVAILABLE");
  try {
    const info = await lstat(root);
    if (!info.isDirectory() || info.isSymbolicLink()) throw new ImportStagingError("STORAGE_UNAVAILABLE");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    await mkdir(root, { recursive: false, mode: 0o700 });
  }
  const resolved = await realpath(root);
  if (resolved !== root) throw new ImportStagingError("STORAGE_UNAVAILABLE");
  if (process.platform === "win32") hardenWindowsAcl(resolved, true);
  const info = await lstat(resolved);
  if (!info.isDirectory() || info.isSymbolicLink()) throw new ImportStagingError("STORAGE_UNAVAILABLE");
  return resolved;
}
function hardenWindowsAcl(target: string, directory: boolean): void {
  if (process.platform !== "win32") return;
  try {
    const account = execFileSync("whoami", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    const current = `${account}:${directory ? "(OI)(CI)" : ""}F`;
    const system = `*S-1-5-18:${directory ? "(OI)(CI)" : ""}F`;
    const admins = `*S-1-5-32-544:${directory ? "(OI)(CI)" : ""}F`;
    execFileSync("icacls", [target, "/inheritance:r", "/grant:r", current, system, admins], { stdio: "ignore" });
  } catch { throw new ImportStagingError("STORAGE_UNAVAILABLE", "Private storage ACL could not be established."); }
}
function filePath(root: string, key: string): string {
  if (!KEY_RE.test(key)) throw new ImportStagingError("FILE_INTEGRITY_FAILED");
  const result = path.resolve(root, `${key}.csv`);
  if (path.dirname(result) !== root) throw new ImportStagingError("FILE_INTEGRITY_FAILED");
  return result;
}

/** Incremental structural CSV validator; retains only header cells and one current field. */
export class StreamingCsvValidator {
  private quoted = false;
  private afterQuote = false;
  private field = "";
  private fields: string[] = [];
  private header: string[] | null = null;
  private rows = 0;
  private pendingCR = false;
  private sawAny = false;
  constructor(private readonly maxRows: number) {}
  private finishField() {
    if (this.field.length > MAX_CSV_FIELD_CHARS) throw new ImportStagingError("INVALID_CSV");
    this.fields.push(this.field); this.field = "";
    if (this.fields.length > MAX_CSV_COLUMNS) throw new ImportStagingError("INVALID_CSV");
  }
  private finishRecord() {
    this.finishField();
    const blank = this.fields.length === 1 && this.fields[0] === "";
    if (!blank) {
      if (this.header === null) {
        const normalized = this.fields.map((v) => v.trim().normalize("NFKC").toLocaleLowerCase("en-US"));
        if (normalized.some((v) => !v) || new Set(normalized).size !== normalized.length) throw new ImportStagingError("INVALID_HEADER");
        this.header = this.fields.map((v) => v.trim());
      } else {
        if (this.fields.length !== this.header.length) throw new ImportStagingError("INVALID_CSV");
        this.rows++;
        if (this.rows > this.maxRows) throw new ImportStagingError("ROW_LIMIT");
      }
    }
    this.fields = [];
  }
  push(text: string) {
    if (text) this.sawAny = true;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (this.pendingCR) { this.pendingCR = false; if (ch === "\n") continue; }
      if (this.quoted) {
        if (ch === '"') { this.quoted = false; this.afterQuote = true; }
        else { this.field += ch; if (this.field.length > MAX_CSV_FIELD_CHARS) throw new ImportStagingError("INVALID_CSV"); }
        continue;
      }
      if (this.afterQuote) {
        if (ch === '"') { this.field += '"'; this.quoted = true; this.afterQuote = false; continue; }
        if (ch === ",") { this.finishField(); this.afterQuote = false; continue; }
        if (ch === "\n" || ch === "\r") { this.finishRecord(); this.afterQuote = false; if (ch === "\r") this.pendingCR = true; continue; }
        throw new ImportStagingError("INVALID_CSV");
      }
      if (ch === '"') {
        if (this.field.length !== 0) throw new ImportStagingError("INVALID_CSV");
        this.quoted = true; continue;
      }
      if (ch === ",") { this.finishField(); continue; }
      if (ch === "\n" || ch === "\r") { this.finishRecord(); if (ch === "\r") this.pendingCR = true; continue; }
      this.field += ch;
      if (this.field.length > MAX_CSV_FIELD_CHARS) throw new ImportStagingError("INVALID_CSV");
    }
  }
  finish(): CsvValidation {
    if (this.quoted) throw new ImportStagingError("INVALID_CSV");
    if (!this.sawAny) throw new ImportStagingError("EMPTY_FILE");
    if (this.field.length || this.fields.length || this.afterQuote) this.finishRecord();
    if (!this.header || this.rows < 1) throw new ImportStagingError("EMPTY_FILE");
    return { header: this.header, dataRows: this.rows };
  }
}

function inspectContent(chunk: Uint8Array) {
  if (chunk.includes(0)) throw new ImportStagingError("UNSUPPORTED_CONTENT");
}

export async function stageImportCsv(input: { actorId: string; jobId: string; fileName: string; contentType: string; body: ReadableStream<Uint8Array> | null }): Promise<StagedFileResult> {
  const name = displayName(input.fileName);
  validateMime(input.contentType);
  if (!input.body) throw new ImportStagingError("EMPTY_FILE");
  const job = await findImportJob(input.jobId);
  await authorizeImportJobAction(input.actorId, job, "VIEW");
  if (job.status !== "UPLOADING" || job.sourceStorageKey || job.approvedFingerprint) throw new ImportStagingError("JOB_NOT_UPLOADABLE");
  const root = await privateRoot();
  const key = randomBytes(32).toString("hex");
  const target = filePath(root, key);
  const temporary = `${target}.part`;
  const limits = importFileLimits();
  const validator = new StreamingCsvValidator(limits.maxRows);
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const hash = createHash("sha256");
  const prefix: number[] = [];
  let length = 0;
  let handle: Awaited<ReturnType<typeof open>> | null = null;
  let complete = false;
  try {
    handle = await open(temporary, "wx", 0o600);
    const reader = input.body.getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value?.byteLength) continue;
        length += value.byteLength;
        if (length > limits.maxBytes) throw new ImportStagingError("FILE_TOO_LARGE");
        inspectContent(value);
        for (const byte of value.subarray(0, Math.max(0, 8 - prefix.length))) prefix.push(byte);
        hash.update(value);
        let offset = 0;
        while (offset < value.byteLength) {
          const written = await handle.write(value, offset, value.byteLength - offset);
          offset += written.bytesWritten;
        }
        let decoded: string;
        try { decoded = decoder.decode(value, { stream: true }); } catch { throw new ImportStagingError("INVALID_UTF8"); }
        if (decoded.charCodeAt(0) === 0xfeff) decoded = decoded.slice(1);
        validator.push(decoded);
      }
      let tail: string;
      try { tail = decoder.decode(); } catch { throw new ImportStagingError("INVALID_UTF8"); }
      validator.push(tail);
      if (length === 0) throw new ImportStagingError("EMPTY_FILE");
    } finally { reader.releaseLock(); }
    const csv = validator.finish();
    const magic = Buffer.from(prefix).toString("hex");
    if (magic.startsWith("504b0304") || magic.startsWith("25504446") || magic.startsWith("d0cf11e0a1b11ae1")) throw new ImportStagingError("UNSUPPORTED_CONTENT");
    await handle.sync(); await handle.close(); handle = null;
    const staged = await lstat(temporary);
    if (!staged.isFile() || staged.isSymbolicLink() || staged.size !== length) throw new ImportStagingError("FILE_INTEGRITY_FAILED");
    await link(temporary, target);
    hardenWindowsAcl(target, false);
    await unlink(temporary);
    const digest = hash.digest("hex");
    const updated = await markImportUploaded({ actorId: input.actorId, jobId: input.jobId, sourceStorageKey: key, fileSha256: digest, fileByteLength: length, sourceFileName: name, sourceFileFormat: "CSV", validatedDataRows: csv.dataRows });
    complete = true;
    return { jobId: updated.id, status: "UPLOADED", fileName: updated.sourceFileName, byteLength: length, sha256: digest, format: "CSV", header: csv.header, dataRows: csv.dataRows };
  } catch (error) {
    if (handle) await handle.close().catch(() => undefined);
    await unlink(temporary).catch(() => undefined);
    await unlink(target).catch(() => undefined);
    if (error instanceof ImportStagingError) {
      const latest = await findImportJob(job.id).catch(() => null);
      // A competing upload may have won the UPLOADING compare-and-swap. Never
      // invalidate that successful association from the losing request.
      if (latest?.status === "UPLOADING") await markImportUploadFailed(input.actorId, job.id, error.code).catch(() => undefined);
      throw error;
    }
    throw new ImportStagingError("STORAGE_UNAVAILABLE");
  } finally { if (!complete) { await unlink(temporary).catch(() => undefined); } }
}

export async function getStagedImportFileStatus(actorId: string, jobId: string) {
  const job = await findImportJob(jobId);
  await authorizeImportJobAction(actorId, job, "VIEW");
  if (["UPLOADED", "VALIDATING", "PREVIEW_READY", "AWAITING_APPROVAL", "APPROVED"].includes(job.status) && job.sourceStorageKey && job.fileSha256) {
    try {
      const root = await privateRoot(); const target = filePath(root, job.sourceStorageKey); const info = await lstat(target);
      if (!info.isFile() || info.isSymbolicLink() || info.size !== job.fileByteLength) throw new Error("integrity");
      hardenWindowsAcl(target, false);
      const file = await open(target, "r"); const hash = createHash("sha256");
      try { for await (const chunk of file.createReadStream()) hash.update(chunk); } finally { await file.close(); }
      if (hash.digest("hex") !== job.fileSha256) throw new Error("integrity");
    } catch {
      const staleKey = job.sourceStorageKey;
      await markImportUploadFailed(actorId, job.id, "FILE_INTEGRITY_FAILED");
      if (staleKey && KEY_RE.test(staleKey)) await unlink(filePath(await privateRoot(), staleKey)).catch(() => undefined);
      return { jobId: job.id, status: "UPLOAD_FAILED" as const, fileName: job.sourceFileName, fileByteLength: 0, format: null, validationCode: "FILE_INTEGRITY_FAILED" };
    }
  }
  return { jobId: job.id, status: job.status, fileName: job.sourceFileName, fileByteLength: job.fileByteLength, format: job.sourceFileFormat, validationCode: job.uploadValidationCode };
}

export async function deleteStagedImportFile(actorId: string, jobId: string) {
  return removeStagedFile(actorId, jobId, undefined);
}
async function removeStagedFile(actorId: string, jobId: string, forcedTerminal: "CANCELLED" | "EXPIRED" | undefined) {
  const job = await findImportJob(jobId);
  const key = job.sourceStorageKey;
  const terminal = forcedTerminal ?? (job.status === "UPLOAD_FAILED" || job.status === "VALIDATION_FAILED" ? "EXPIRED" : "CANCELLED");
  const updated = await revokeStagedImportFile(actorId, jobId, terminal);
  if (key && KEY_RE.test(key)) {
    try { const root = await privateRoot(); const target = filePath(root, key); hardenWindowsAcl(target, false); await unlink(target); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw new ImportStagingError("STORAGE_UNAVAILABLE"); }
  }
  return { jobId: updated.id, status: updated.status, deleted: Boolean(key) };
}

export async function expireStagedImportFile(actorId: string, jobId: string) { return removeStagedFile(actorId, jobId, "EXPIRED"); }

export async function stagingStorageExists(key: string) {
  const root = await privateRoot();
  try { const info = await lstat(filePath(root, key)); return info.isFile() && !info.isSymbolicLink(); }
  catch { return false; }
}

/** Server-only reader: authorization and an lstat check happen before exposing a stream to another server module. */
export async function openAuthorizedStagedImportFile(actorId: string, jobId: string) {
  const job = await findImportJob(jobId);
  await authorizeImportJobAction(actorId, job, "VIEW");
  if (!job.sourceStorageKey || !job.fileSha256 || !["UPLOADED", "PREVIEW_READY", "AWAITING_APPROVAL", "APPROVED"].includes(job.status)) throw new ImportStagingError("JOB_NOT_UPLOADABLE");
  const root = await privateRoot();
  const target = filePath(root, job.sourceStorageKey);
  const info = await lstat(target);
  if (!info.isFile() || info.isSymbolicLink() || info.size !== job.fileByteLength) throw new ImportStagingError("FILE_INTEGRITY_FAILED");
  hardenWindowsAcl(target, false);
  return { job, stream: createReadStream(target, { flags: "r" }) };
}

/** Internal worker reader. It derives authority from the persisted job owner and never accepts client scope. */
export async function openStagedImportFileForWorker(jobId: string) {
  const job = await findImportJob(jobId);
  if (!["QUEUED", "PROCESSING", "RETRY_WAIT", "CANCEL_REQUESTED"].includes(job.status)) throw new ImportStagingError("JOB_NOT_UPLOADABLE");
  await authorizeImportJobAction(job.requestedByUserId, job, "PROCESS");
  if (!job.sourceStorageKey || !job.fileSha256) throw new ImportStagingError("FILE_INTEGRITY_FAILED");
  const target = filePath(await privateRoot(), job.sourceStorageKey);
  const info = await lstat(target);
  if (!info.isFile() || info.isSymbolicLink() || info.size !== job.fileByteLength) throw new ImportStagingError("FILE_INTEGRITY_FAILED");
  hardenWindowsAcl(target, false);
  return { job, stream: createReadStream(target, { flags: "r" }) };
}

export async function stagingDatabaseProbe() { return prisma.$queryRaw<Array<{ file: string }>>`PRAGMA database_list`; }
