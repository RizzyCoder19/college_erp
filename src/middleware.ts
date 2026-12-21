import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import {
  isExcludedModule,
  isSupportedModule,
  hasModuleAccess,
} from "@/lib/auth/roles";

const SESSION_COOKIE_NAME = "rpihm_session_token";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow access to login, static assets, images, internal endpoints, and public files
  if (
    pathname === "/login" ||
    pathname === "/_not-found" ||
    pathname === "/forbidden" ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/images") ||
    pathname.startsWith("/api") ||
    pathname === "/favicon.ico"
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;

  // If no session token or invalid length, immediately redirect to /login
  if (!token || typeof token !== "string" || token.length !== 64) {
    const loginUrl = new URL("/login", request.url);
    return NextResponse.redirect(loginUrl);
  }

  // Allow all authenticated roles to access the Help & Support Center (/modules/help)
  if (pathname === "/modules/help") {
    return NextResponse.next();
  }

  // 1. Enforce pre-stream authorization and 404/403 semantics for /modules/*
  if (pathname.startsWith("/modules/")) {
    const parts = pathname.split("/").filter(Boolean);
    const slug = parts[1];

    // If accessing /modules/[slug] with an excluded or unknown slug -> actual HTTP 404
    if (!slug || isExcludedModule(slug) || !isSupportedModule(slug)) {
      const notFoundUrl = new URL("/_not-found", request.url);
      return NextResponse.rewrite(notFoundUrl, { status: 404 });
    }

    // Supported module slug: verify user role pre-stream before page streaming starts
    try {
      const verifyUrl = new URL("/api/auth/verify-role", request.url);
      const verifyRes = await fetch(verifyUrl.toString(), {
        headers: {
          cookie: `${SESSION_COOKIE_NAME}=${token}`,
        },
      });

      if (!verifyRes.ok) {
        const loginUrl = new URL("/login", request.url);
        return NextResponse.redirect(loginUrl);
      }

      const authData = await verifyRes.json();
      if (!authData.success || !authData.role) {
        const loginUrl = new URL("/login", request.url);
        return NextResponse.redirect(loginUrl);
      }

      // Check role-specific module access
      if (!hasModuleAccess(authData.role, slug)) {
        // Students and faculty: unauthorized administrative modules are concealed as actual 404
        if (authData.role === "STUDENT_VIEWER" || authData.role === "FACULTY_MEMBER") {
          const notFoundUrl = new URL("/_not-found", request.url);
          return NextResponse.rewrite(notFoundUrl, { status: 404 });
        }

        // Administrative roles lacking access (e.g. ACADEMIC_ADMIN accessing system-only settings) -> actual 403 Forbidden
        const forbiddenUrl = new URL("/forbidden", request.url);
        const forbiddenRes = await fetch(forbiddenUrl.toString());
        const forbiddenHtml = await forbiddenRes.text();
        return new Response(forbiddenHtml, {
          status: 403,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
          },
        });
      }
    } catch (err) {
      console.error("Middleware module authorization error:", err);
      // Fail closed: deny unauthorized streaming
      const loginUrl = new URL("/login", request.url);
      return NextResponse.redirect(loginUrl);
    }
  }

  // 2. Enforce portal route semantics (direct and nested paths)
  const isFacultyPortal = pathname === "/portal/faculty" || pathname.startsWith("/portal/faculty/");
  const isStudentPortal = pathname === "/portal/student" || pathname.startsWith("/portal/student/");

  if (isFacultyPortal || isStudentPortal) {
    try {
      const verifyUrl = new URL("/api/auth/verify-role", request.url);
      const verifyRes = await fetch(verifyUrl.toString(), {
        headers: {
          cookie: `${SESSION_COOKIE_NAME}=${token}`,
        },
      });

      if (!verifyRes.ok) {
        const loginUrl = new URL("/login", request.url);
        return NextResponse.redirect(loginUrl);
      }

      const authData = await verifyRes.json();
      if (!authData.success || !authData.role) {
        const loginUrl = new URL("/login", request.url);
        return NextResponse.redirect(loginUrl);
      }

      const role = authData.role;

      // Administrators navigating to self-service portals:
      // Self-service portals are role-specific student/faculty workspaces requiring personal dossier records.
      // Administrators visiting these routes are seamlessly guided to their respective administrative workspaces
      // without artificial 403/404 denial:
      if (role === "SYSTEM_ADMIN" || role === "ACADEMIC_ADMIN") {
        if (isFacultyPortal) {
          return NextResponse.redirect(new URL("/modules/faculty", request.url));
        }
        if (isStudentPortal) {
          return NextResponse.redirect(new URL("/modules/students", request.url));
        }
      }

      // Faculty attempting to access student portal (direct or nested) -> genuine pre-stream HTTP 404
      // Conceals unauthorized student portal resource and renders Yeti 404 experience
      if (isStudentPortal && role !== "STUDENT_VIEWER") {
        const notFoundUrl = new URL("/_not-found", request.url);
        return NextResponse.rewrite(notFoundUrl, { status: 404 });
      }

      // Student attempting to access faculty portal (direct or nested) -> genuine pre-stream HTTP 404
      // Conceals unauthorized faculty portal resource and renders Yeti 404 experience
      if (isFacultyPortal && role !== "FACULTY_MEMBER") {
        const notFoundUrl = new URL("/_not-found", request.url);
        return NextResponse.rewrite(notFoundUrl, { status: 404 });
      }

      // Authorized portal access -> HTTP 200
      return NextResponse.next();
    } catch (err) {
      console.error("Middleware portal authorization error:", err);
      // Fail closed: deny unauthorized streaming
      const loginUrl = new URL("/login", request.url);
      return NextResponse.redirect(loginUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|images/).*)",
  ],
};