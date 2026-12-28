import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";
import { ImportAuthorizationError } from "@/lib/services/importAuthorizationService";
import { ImportLifecycleError } from "@/lib/services/importJobLifecycle";
import { createImportIssueCsvStream } from "@/lib/services/importIssueExportService";

export async function GET(request: NextRequest, context: { params: Promise<{ jobId: string }> }) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const actorId = token ? (await verifySessionToken(token))?.user.id : null;
  if (!actorId) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  try {
    const { jobId } = await context.params;
    const body = await createImportIssueCsvStream(actorId, jobId);
    return new Response(body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="campusos-import-${jobId}-issues.csv"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof ImportAuthorizationError) return NextResponse.json({ error: "IMPORT_FORBIDDEN" }, { status: 403, headers: { "Cache-Control": "no-store" } });
    if (error instanceof ImportLifecycleError && error.code === "IMPORT_NOT_FOUND") return NextResponse.json({ error: "IMPORT_NOT_FOUND" }, { status: 404, headers: { "Cache-Control": "no-store" } });
    return NextResponse.json({ error: "IMPORT_ERROR_EXPORT_FAILED" }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
