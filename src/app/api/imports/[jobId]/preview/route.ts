import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";
import { ImportAuthorizationError } from "@/lib/services/importAuthorizationService";
import { ImportLifecycleError } from "@/lib/services/importJobLifecycle";
import { getImportPreview, ImportPreviewError, validateImportMapping } from "@/lib/services/importPreviewService";

async function actor(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return (await verifySessionToken(token))?.user.id ?? null;
}
function failure(error: unknown) {
  if (error instanceof ImportAuthorizationError || (error instanceof ImportLifecycleError && error.code === "IMPORT_AUTHORIZATION_FAILED")) return NextResponse.json({ error: "IMPORT_FORBIDDEN" }, { status: 403, headers: { "Cache-Control": "no-store" } });
  if (error instanceof ImportPreviewError) return NextResponse.json({ error: error.code, details: error.details }, { status: error.code === "INVALID_MAPPING" ? 400 : error.code === "IMPORT_NOT_FOUND" ? 404 : 409, headers: { "Cache-Control": "no-store" } });
  if (error instanceof ImportLifecycleError && error.code === "IMPORT_NOT_FOUND") return NextResponse.json({ error: "IMPORT_NOT_FOUND" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  if (error instanceof ImportLifecycleError) return NextResponse.json({ error: error.code }, { status: 409, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json({ error: "PREVIEW_FAILED" }, { status: 500, headers: { "Cache-Control": "no-store" } });
}
export async function GET(request: NextRequest, context: { params: Promise<{ jobId: string }> }) {
  try {
    const actorId = await actor(request); if (!actorId) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers: { "Cache-Control": "no-store" } });
    const { jobId } = await context.params;
    const offset = Number(request.nextUrl.searchParams.get("offset") ?? "0");
    return NextResponse.json(await getImportPreview(actorId, jobId, offset), { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return failure(error); }
}
export async function POST(request: NextRequest, context: { params: Promise<{ jobId: string }> }) {
  try {
    const actorId = await actor(request); if (!actorId) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers: { "Cache-Control": "no-store" } });
    const contentType = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
    if (contentType !== "application/json") return NextResponse.json({ error: "JSON_REQUIRED" }, { status: 415, headers: { "Cache-Control": "no-store" } });
    if (!request.body) return NextResponse.json({ error: "MAPPING_REQUIRED" }, { status: 400, headers: { "Cache-Control": "no-store" } });
    const reader = request.body.getReader(); const chunks: Uint8Array[] = []; let size = 0;
    try {
      while (true) {
        const next = await reader.read(); if (next.done) break;
        size += next.value.byteLength;
        if (size > 64 * 1024) return NextResponse.json({ error: "MAPPING_TOO_LARGE" }, { status: 413, headers: { "Cache-Control": "no-store" } });
        chunks.push(next.value);
      }
    } finally { reader.releaseLock(); }
    const bytes = new Uint8Array(size); let offset = 0; for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    let body: unknown;
    try { body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); }
    catch { return NextResponse.json({ error: "INVALID_MAPPING_JSON" }, { status: 400, headers: { "Cache-Control": "no-store" } }); }
    if (!body || typeof body !== "object" || !("mapping" in body)) return NextResponse.json({ error: "MAPPING_REQUIRED" }, { status: 400, headers: { "Cache-Control": "no-store" } });
    const { jobId } = await context.params;
    return NextResponse.json(await validateImportMapping(actorId, jobId, (body as { mapping: unknown }).mapping), { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return failure(error); }
}
