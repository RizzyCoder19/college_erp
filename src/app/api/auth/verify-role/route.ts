import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

export async function GET(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token || typeof token !== "string" || token.length !== 64) {
    return NextResponse.json(
      { success: false, role: null },
      { status: 401, headers: NO_CACHE_HEADERS }
    );
  }

  const verified = await verifySessionToken(token);
  if (!verified || !verified.user) {
    return NextResponse.json(
      { success: false, role: null },
      { status: 401, headers: NO_CACHE_HEADERS }
    );
  }

  // Return strictly minimal role authorization info required by middleware;
  // internal database identifiers (userId, staffId, studentId) are omitted.
  return NextResponse.json(
    {
      success: true,
      role: verified.user.role,
    },
    {
      status: 200,
      headers: NO_CACHE_HEADERS,
    }
  );
}
