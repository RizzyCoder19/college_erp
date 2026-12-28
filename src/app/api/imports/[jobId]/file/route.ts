import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";
import { deleteStagedImportFile, getStagedImportFileStatus, ImportStagingError, stageImportCsv } from "@/lib/services/privateImportFileStaging";
import { ImportAuthorizationError } from "@/lib/services/importAuthorizationService";
import { ImportLifecycleError } from "@/lib/services/importJobLifecycle";

async function actor(request: NextRequest): Promise<string | null> {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  const verified = await verifySessionToken(token);
  return verified?.user.id ?? null;
}
function errorResponse(error: unknown) {
  if (error instanceof ImportAuthorizationError || (error instanceof ImportLifecycleError && error.code === "IMPORT_AUTHORIZATION_FAILED")) return NextResponse.json({ error: "IMPORT_FORBIDDEN" }, { status: 403, headers: { "Cache-Control": "no-store" } });
  if (error instanceof ImportStagingError) return NextResponse.json({ error: error.code }, { status: error.code === "STORAGE_UNAVAILABLE" ? 503 : 400, headers: { "Cache-Control": "no-store" } });
  if (error instanceof ImportLifecycleError && error.code === "IMPORT_NOT_FOUND") return NextResponse.json({ error: "IMPORT_NOT_FOUND" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  if (error instanceof ImportLifecycleError || error instanceof ImportAuthorizationError) return NextResponse.json({ error: "IMPORT_REQUEST_REJECTED" }, { status: 409, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json({ error: "IMPORT_REQUEST_FAILED" }, { status: 500, headers: { "Cache-Control": "no-store" } });
}
export async function POST(request: NextRequest, context: { params: Promise<{ jobId: string }> }) {
  try {
    const actorId = await actor(request); if (!actorId) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers: { "Cache-Control": "no-store" } });
    const { jobId } = await context.params;
    const fileName = request.headers.get("x-import-filename") ?? "";
    const result = await stageImportCsv({ actorId, jobId, fileName, contentType: request.headers.get("content-type") ?? "", body: request.body });
    return NextResponse.json({ jobId: result.jobId, status: result.status, fileName: result.fileName, byteLength: result.byteLength, format: result.format, header: result.header, dataRows: result.dataRows }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) { return errorResponse(error); }
}
export async function GET(request: NextRequest, context: { params: Promise<{ jobId: string }> }) {
  try {
    const actorId = await actor(request); if (!actorId) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers: { "Cache-Control": "no-store" } });
    const { jobId } = await context.params;
    return NextResponse.json(await getStagedImportFileStatus(actorId, jobId), { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return errorResponse(error); }
}
export async function DELETE(request: NextRequest, context: { params: Promise<{ jobId: string }> }) {
  try {
    const actorId = await actor(request); if (!actorId) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers: { "Cache-Control": "no-store" } });
    const { jobId } = await context.params;
    return NextResponse.json(await deleteStagedImportFile(actorId, jobId), { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return errorResponse(error); }
}
