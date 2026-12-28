import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";
import { createImportJob, ImportLifecycleError } from "@/lib/services/importJobLifecycle";
import { ImportAuthorizationError } from "@/lib/services/importAuthorizationService";
import { listImportWorkspaceJobs, toImportWorkspaceJob } from "@/lib/services/importWorkspaceService";
import { readBoundedJsonBody } from "@/lib/services/boundedJsonBody";

async function actor(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  return token ? (await verifySessionToken(token))?.user.id ?? null : null;
}
function failure(error: unknown) {
  if (error instanceof ImportAuthorizationError) return NextResponse.json({ error: "IMPORT_FORBIDDEN" }, { status: 403, headers: { "Cache-Control": "no-store" } });
  if (error instanceof ImportLifecycleError) return NextResponse.json({ error: error.code }, { status: error.code === "IMPORT_INPUT_INVALID" ? 400 : error.code === "IMPORT_NOT_FOUND" ? 404 : 409, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json({ error: "IMPORT_REQUEST_FAILED" }, { status: 500, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: NextRequest) {
  try {
    const actorId = await actor(request);
    if (!actorId) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers: { "Cache-Control": "no-store" } });
    return NextResponse.json({ jobs: await listImportWorkspaceJobs(actorId) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return failure(error); }
}

export async function POST(request: NextRequest) {
  try {
    const actorId = await actor(request);
    if (!actorId) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers: { "Cache-Control": "no-store" } });
    const body = await readBoundedJsonBody(request, 8_192);
    if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "INVALID_REQUEST_BODY" }, { status: 400, headers: { "Cache-Control": "no-store" } });
    if (Number(request.headers.get("content-length") ?? "0") > 8_192) return NextResponse.json({ error: "REQUEST_TOO_LARGE" }, { status: 413, headers: { "Cache-Control": "no-store" } });
    const payload = body as Record<string, unknown>;
    if ((payload.entityType !== "STUDENT" && payload.entityType !== "FACULTY") || typeof payload.fileName !== "string" || typeof payload.idempotencyKey !== "string") {
      return NextResponse.json({ error: "IMPORT_INPUT_INVALID" }, { status: 400, headers: { "Cache-Control": "no-store" } });
    }
    const job = await createImportJob({ actorId, entityType: payload.entityType, sourceFileName: payload.fileName, idempotencyKey: payload.idempotencyKey });
    return NextResponse.json({ job: toImportWorkspaceJob(job, actorId) }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) { return failure(error); }
}
