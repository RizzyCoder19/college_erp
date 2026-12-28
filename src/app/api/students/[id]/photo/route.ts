import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/roles";
import { requireScopedStudent } from "@/lib/auth/programmeScope";
import { getStorageProviderFor } from "@/lib/storage";

/**
 * Secure, authorization-aware student profile photograph delivery.
 * - Never exposes public unauthenticated URLs.
 * - Serves ONLY VERIFIED photographs by default.
 * - Admin preview (?preview=true&docId=...) requires VERIFY_STUDENT_DOCUMENTS.
 * - Private caching headers prevent cross-account cache sharing.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: studentId } = await context.params;

    const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    if (!token) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const session = await verifySessionToken(token);
    if (!session || !session.user) {
      return NextResponse.json({ error: "Invalid or expired session." }, { status: 401 });
    }
    const user = session.user;
    if (user.role === "ACADEMIC_ADMIN" && !(await requireScopedStudent(user, studentId)).success) {
      return NextResponse.json({ error: "Access denied." }, { status: 403 });
    }

    const isSelfStudent = user.role === "STUDENT_VIEWER" && Boolean(user.studentId) && user.studentId === studentId;
    const isAuthorizedAdmin = hasPermission(user.role, "VERIFY_STUDENT_DOCUMENTS");

    if (!isSelfStudent && !isAuthorizedAdmin) {
      return NextResponse.json({ error: "Access denied." }, { status: 403 });
    }

    const wantsPreview = request.nextUrl.searchParams.get("preview") === "true";
    const previewDocId = request.nextUrl.searchParams.get("docId");

    let doc: {
      id: string;
      studentId: string;
      category: string;
      status: string;
      mimeType: string;
      fileSize: number;
      storageKey: string;
      storageProvider: string;
    } | null = null;

    if (wantsPreview && previewDocId && isAuthorizedAdmin) {
      doc = await prisma.studentDocument.findUnique({
        where: { id: previewDocId },
        select: {
          id: true,
          studentId: true,
          category: true,
          status: true,
          mimeType: true,
          fileSize: true,
          storageKey: true,
          storageProvider: true,
        },
      });
      if (!doc || doc.studentId !== studentId || doc.category !== "PHOTOGRAPH") {
        return NextResponse.json({ error: "Photograph not available." }, { status: 404 });
      }
    } else {
      const student = await prisma.student.findUnique({
        where: { id: studentId },
        select: {
          id: true,
          photoDocument: {
            select: {
              id: true,
              studentId: true,
              category: true,
              status: true,
              mimeType: true,
              fileSize: true,
              storageKey: true,
              storageProvider: true,
            },
          },
        },
      });
      doc = student?.photoDocument ?? null;
      if (!doc || doc.category !== "PHOTOGRAPH" || doc.status !== "VERIFIED") {
        return NextResponse.json({ error: "No verified photograph available." }, { status: 404 });
      }
    }

    let buffer: Buffer | null = null;
    try {
      const storage = getStorageProviderFor(doc.storageProvider);
      buffer = await storage.readDocument(doc.storageKey);
    } catch (storageErr) {
      console.error(
        "[STUDENT_PHOTO_STORAGE_ERROR]",
        storageErr instanceof Error ? storageErr.message : "Unknown storage error"
      );
      return NextResponse.json(
        { error: "Photograph storage is temporarily unavailable." },
        { status: 503 }
      );
    }

    if (!buffer) {
      return NextResponse.json({ error: "No verified photograph available." }, { status: 404 });
    }

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": doc.mimeType,
        "Content-Length": String(buffer.length),
        "Content-Disposition": "inline",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-cache, no-store, must-revalidate",
        "Pragma": "no-cache",
        "Expires": "0",
      },
    });
  } catch (err) {
    console.error("[STUDENT_PHOTO_ROUTE_ERROR]", err instanceof Error ? err.message : "Unknown error");
    return NextResponse.json({ error: "Unable to retrieve photograph at this time." }, { status: 500 });
  }
}
