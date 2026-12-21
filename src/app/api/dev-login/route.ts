import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, SESSION_TTL_MS } from "@/lib/auth/session";

const TOKEN_HEX_64_REGEX = /^[a-f0-9]{64}$/i;

function isLocalDevRequest(request: NextRequest): boolean {
  if (
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL === "1" ||
    process.env.VERCEL_ENV === "production"
  ) {
    return false;
  }

  const hostHeader = (request.headers.get("host") || request.nextUrl.hostname || "").toLowerCase();
  const hostname = hostHeader.split(":")[0];
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname === "[::1]";
}

function sanitizeRedirectPath(rawRedirect: string | null): string {
  if (!rawRedirect) return "/modules/students";
  const trimmed = rawRedirect.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    /[\r\n\0]/.test(trimmed)
  ) {
    return "/modules/students";
  }
  return trimmed;
}

export async function GET(request: NextRequest) {
  if (!isLocalDevRequest(request)) {
    return new NextResponse(null, { status: 404 });
  }

  const { searchParams } = new URL(request.url);
  const token = searchParams.get("token");

  if (!token || !TOKEN_HEX_64_REGEX.test(token)) {
    return NextResponse.json({ error: "Valid session token is required." }, { status: 400 });
  }

  const safeRedirect = sanitizeRedirectPath(searchParams.get("redirect"));
  const redirectUrl = new URL(safeRedirect, request.url);

  const response = NextResponse.redirect(redirectUrl, 307);
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: false,
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });

  return response;
}

export async function POST() {
  return new NextResponse(null, { status: 404 });
}
