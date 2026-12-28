import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";
import { ImportAuthorizationError } from "@/lib/services/importAuthorizationService";
import { approveImportJob, ImportLifecycleError, queueApprovedImportJob, requestImportCancellation, requestIndependentImportApproval } from "@/lib/services/importJobLifecycle";
import { getImportWorkspaceJob, toImportWorkspaceJob } from "@/lib/services/importWorkspaceService";
import { readBoundedJsonBody } from "@/lib/services/boundedJsonBody";

async function actor(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  return token ? (await verifySessionToken(token))?.user.id ?? null : null;
}
function failure(error: unknown) {
  if (error instanceof ImportAuthorizationError || (error instanceof ImportLifecycleError && error.code === "IMPORT_AUTHORIZATION_FAILED")) return NextResponse.json({ error: "IMPORT_FORBIDDEN" }, { status: 403, headers: { "Cache-Control": "no-store" } });
  if (error instanceof ImportLifecycleError) return NextResponse.json({ error: error.code }, { status: error.code === "IMPORT_NOT_FOUND" ? 404 : 409, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json({ error: "IMPORT_REQUEST_FAILED" }, { status: 500, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: NextRequest, context: { params: Promise<{ jobId: string }> }) {
  try {
    const actorId = await actor(request);
    if (!actorId) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers: { "Cache-Control": "no-store" } });
    const { jobId } = await context.params;
    return NextResponse.json({ job: await getImportWorkspaceJob(actorId, jobId) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return failure(error); }
}

export async function POST(request: NextRequest, context: { params: Promise<{ jobId: string }> }) {
  try {
    const actorId = await actor(request);
    if (!actorId) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers: { "Cache-Control": "no-store" } });
    const body = await readBoundedJsonBody(request, 4_096);
    if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "INVALID_REQUEST_BODY" }, { status: 400, headers: { "Cache-Control": "no-store" } });
    if (Number(request.headers.get("content-length") ?? "0") > 4_096) return NextResponse.json({ error: "REQUEST_TOO_LARGE" }, { status: 413, headers: { "Cache-Control": "no-store" } });
    const payload = body as Record<string, unknown>;
    const { jobId } = await context.params;
    let job;
    if (payload.action === "approve" && typeof payload.previewFingerprint === "string") job = await approveImportJob({ actorId, jobId, expectedPreviewFingerprint: payload.previewFingerprint });
    else if (payload.action === "request-approval") job = await requestIndependentImportApproval(actorId, jobId);
    else if (payload.action === "queue") job = await queueApprovedImportJob(actorId, jobId);
    else if (payload.action === "cancel") job = await requestImportCancellation(actorId, jobId);
    else return NextResponse.json({ error: "UNSUPPORTED_ACTION" }, { status: 400, headers: { "Cache-Control": "no-store" } });
    return NextResponse.json({ job: toImportWorkspaceJob(job, actorId) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return failure(error); }
}
