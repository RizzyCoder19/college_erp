import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { verifySessionToken } from "@/lib/auth/session";

const SCREENSHOT_DIR = path.resolve(process.cwd(), "docs", "design-audit-g34", "screenshots");
const SAFE_FILENAME_RE = /^g36[01]_[a-z0-9_]+\.png$/i;

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  const token = req.cookies.get("rpihm_session_token")?.value;
  if (!token) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  const session = await verifySessionToken(token);
  if (!session) {
    return NextResponse.json({ error: "Invalid session" }, { status: 401 });
  }

  const { filename } = await context.params;
  if (!SAFE_FILENAME_RE.test(filename)) {
    return NextResponse.json({ error: "Invalid screenshot name" }, { status: 400 });
  }

  const targetPath = path.resolve(SCREENSHOT_DIR, filename);
  if (!targetPath.startsWith(SCREENSHOT_DIR + path.sep) || !fs.existsSync(targetPath)) {
    return NextResponse.json({ error: "Screenshot not found" }, { status: 404 });
  }

  const buf = fs.readFileSync(targetPath);
  return new NextResponse(buf, {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "no-store",
    },
  });
}
