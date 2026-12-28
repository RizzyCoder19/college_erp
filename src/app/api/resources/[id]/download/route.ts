import { NextRequest, NextResponse } from "next/server";
import { resolveAuthorizedResourceFile } from "@/lib/actions/academicResources";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id || typeof id !== "string") {
    return NextResponse.json({ error: "Invalid resource identifier." }, { status: 400 });
  }

  const res = await resolveAuthorizedResourceFile(id);
  if (!res.success || !res.data) {
    const status =
      res.code === "UNAUTHORIZED"
        ? 401
        : res.code === "FORBIDDEN"
        ? 403
        : 404;
    return NextResponse.json({ error: res.error || "Unable to download resource." }, { status });
  }

  return new NextResponse(new Uint8Array(res.data.buffer), {
    status: 200,
    headers: {
      "Content-Type": res.data.mimeType,
      "Content-Disposition": `attachment; filename="${res.data.fileName.replace(/"/g, "")}"`,
      "Cache-Control": "private, no-store, no-cache, must-revalidate",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
