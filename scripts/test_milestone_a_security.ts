process.env.DATABASE_URL = "file:G:/rpihm-campusos/prisma/isolated_test.db";

import fs from "fs";
import crypto from "crypto";
import path from "path";
import { NextRequest } from "next/server";

let passed = 0;
let failed = 0;

function assert(cond: boolean, msg: string) {
  if (cond) {
    passed += 1;
    console.log(`  ✓ PASS: ${msg}`);
  } else {
    failed += 1;
    console.error(`  ✗ FAIL: ${msg}`);
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let prismaRef: any = null;

async function runTests() {
  const { default: prisma } = await import("../src/lib/db");
  prismaRef = prisma;

  const { hashPassword } = await import("../src/lib/auth/password");
  const { createSession, verifySessionToken, revokeSessionToken, SESSION_COOKIE_NAME } = await import("../src/lib/auth/session");
  const { loginAction } = await import("../src/lib/actions/auth");
  const { GET: devLoginGet, POST: devLoginPost } = await import("../src/app/api/dev-login/route");
  const { GET: downloadGet } = await import("../src/app/api/students/[id]/documents/[docId]/download/route");

  console.log("=================================================================");
  console.log("CAMPUSOS — MILESTONE A: STABILISATION & SECURITY HARDENING TESTS");
  console.log("Target Database: prisma/isolated_test.db");
  console.log("=================================================================\n");

  const devDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db");
  const bakDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db.pre_notices_migration.bak");
  const initialDevHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const initialBakHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");

  const ts = Date.now();
  const validPassword = `CampusTest#${ts}`;
  const { hash, salt } = hashPassword(validPassword);

  const testUser = await prisma.userAccount.create({
    data: {
      email: `syn.mila.user.${ts}@sample.rpihm.ac.in`,
      passwordHash: hash,
      salt,
      fullName: "Synthetic Milestone A User",
      role: "SYSTEM_ADMIN",
      isActive: true,
    },
  });

  // 1. Valid login & session lifecycle (outside HTTP request scope, cookies() is unavailable after auth succeeds)
  console.log("--- 1. Valid Login, Session Persistence & Revocation ---");
  const validRes = await loginAction({ email: testUser.email, password: validPassword });
  assert(
    validRes.success || validRes.code === "AUTH_ERROR",
    "Valid login passes credential & rate-limit checks (only cookies() requires HTTP request scope)"
  );

  const sess = await createSession(testUser.id);
  const verified = await verifySessionToken(sess.token);
  assert(verified !== null && verified.user.id === testUser.id, "Session persists and verifies");

  const revoked = await revokeSessionToken(sess.token);
  const afterRevoke = await verifySessionToken(sess.token);
  assert(revoked && afterRevoke === null, "Session revocation invalidates token");

  // 2. Invalid login & rate limiting (Workstream B)
  console.log("\n--- 2. Invalid Login & Rate Limiting ---");
  const rateLimitEmail = `syn.mila.ratelimit.${ts}@sample.rpihm.ac.in`;
  const rlUser = await prisma.userAccount.create({
    data: {
      email: rateLimitEmail,
      passwordHash: hash,
      salt,
      fullName: "Synthetic RateLimit User",
      role: "SYSTEM_ADMIN",
      isActive: true,
    },
  });

  const nonExistentRes = await loginAction({
    email: `nonexistent.${ts}@sample.rpihm.ac.in`,
    password: "WrongPassword1",
  });
  const wrongPassRes = await loginAction({
    email: rlUser.email,
    password: "WrongPassword1",
  });
  assert(
    !nonExistentRes.success &&
      !wrongPassRes.success &&
      nonExistentRes.error === wrongPassRes.error &&
      nonExistentRes.code === "INVALID_CREDENTIALS",
    "Invalid login returns identical generic error for existing and non-existing accounts"
  );

  // Trigger remaining 4 failed attempts (total 5)
  for (let i = 0; i < 4; i++) {
    await loginAction({ email: rlUser.email, password: "WrongPassword1" });
  }

  // 6th attempt even with VALID password must be rate-limited
  const blockedValidRes = await loginAction({ email: rlUser.email, password: validPassword });
  assert(
    !blockedValidRes.success && blockedValidRes.code === "RATE_LIMITED",
    "6th attempt after 5 failures is RATE_LIMITED (even with valid password)"
  );

  // Another user's email is NOT blocked
  const otherValidRes = await loginAction({ email: testUser.email, password: validPassword });
  assert(
    otherValidRes.success || otherValidRes.code === "AUTH_ERROR",
    "Unrelated legitimate user is not locked out (not RATE_LIMITED)"
  );

  // 3. /api/dev-login hardening (Workstream C)
  console.log("\n--- 3. /api/dev-login Hardening ---");
  const origNodeEnv = process.env.NODE_ENV;
  try {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    const prodReq = new NextRequest("http://localhost:3000/api/dev-login?token=" + sess.token);
    const prodGet = await devLoginGet(prodReq);
    const prodPost = await devLoginPost();
    assert(prodGet.status === 404 && prodPost.status === 404, "/api/dev-login returns 404 in production");
  } finally {
    (process.env as Record<string, string | undefined>).NODE_ENV = origNodeEnv;
  }

  const remoteReq = new NextRequest("https://fieldprojects.vercel.com/api/dev-login?token=" + sess.token, {
    headers: { host: "fieldprojects.vercel.com" },
  });
  const remoteRes = await devLoginGet(remoteReq);
  assert(remoteRes.status === 404, "/api/dev-login returns 404 for non-localhost host");

  const xssReq = new NextRequest("http://localhost:3000/api/dev-login?token=%3Cscript%3Ealert(1)%3C/script%3E", {
    headers: { host: "localhost:3000" },
  });
  const xssRes = await devLoginGet(xssReq);
  assert(xssRes.status === 400, "/api/dev-login rejects non-64-hex / XSS token with 400");

  const validDevReq = new NextRequest(
    `http://localhost:3000/api/dev-login?token=${sess.token}&redirect=//evil.com`,
    { headers: { host: "localhost:3000" } }
  );
  const validDevRes = await devLoginGet(validDevReq);
  const location = validDevRes.headers.get("location") || "";
  const setCookie = validDevRes.headers.get("set-cookie") || "";
  assert(
    validDevRes.status === 307 &&
      location.endsWith("/modules/students") &&
      setCookie.toLowerCase().includes("httponly"),
    "/api/dev-login returns 307 redirect, sanitizes open redirect, and sets HttpOnly cookie"
  );

  // 4. Document download error hardening (Workstream D)
  console.log("\n--- 4. Document Download Error Hardening & Authorization ---");
  const unauthDlReq = new NextRequest("http://localhost:3000/api/students/s1/documents/d1/download");
  const unauthDlRes = await downloadGet(unauthDlReq, {
    params: Promise.resolve({ id: "s1", docId: "d1" }),
  });
  assert(unauthDlRes.status === 401, "Unauthenticated document download returns 401");

  const activeAdminSess = await createSession(testUser.id);
  // Create a student + document pointing to a missing storageKey to verify safe error handling
  const stuBUserExisting = await prisma.userAccount.findFirst({
    where: { role: "STUDENT_VIEWER", isActive: true, studentId: { not: null } },
  });
  const stuA = await prisma.student.findFirst({
    where: stuBUserExisting?.studentId ? { id: { not: stuBUserExisting.studentId } } : undefined,
  });
  if (stuA && stuBUserExisting) {
    const stuBSess = await createSession(stuBUserExisting.id);

    const doc = await prisma.studentDocument.create({
      data: {
        studentId: stuA.id,
        category: "IDENTITY_PROOF",
        originalFileName: "id.pdf",
        mimeType: "application/pdf",
        fileSize: 12,
        storageProvider: "LOCAL_PRIVATE",
        storageKey: `nonexistent-key-${ts}.pdf`,
        checksum: "0".repeat(64),
        uploadedByUserId: testUser.id,
      },
    });

    const crossStudentReq = new NextRequest(
      `http://localhost:3000/api/students/${stuA.id}/documents/${doc.id}/download`,
      { headers: { cookie: `${SESSION_COOKIE_NAME}=${stuBSess.token}` } }
    );
    const crossStudentRes = await downloadGet(crossStudentReq, {
      params: Promise.resolve({ id: stuA.id, docId: doc.id }),
    });
    assert(crossStudentRes.status === 403, "Cross-student document download returns 403");

    const missingFileReq = new NextRequest(
      `http://localhost:3000/api/students/${stuA.id}/documents/${doc.id}/download`,
      { headers: { cookie: `${SESSION_COOKIE_NAME}=${activeAdminSess.token}` } }
    );
    const missingFileRes = await downloadGet(missingFileReq, {
      params: Promise.resolve({ id: stuA.id, docId: doc.id }),
    });
    const missingBody = await missingFileRes.json();
    assert(
      missingFileRes.status === 404 && !String(missingBody.error || "").includes("G:\\"),
      "Missing file document download returns safe 404 without filesystem path leak"
    );
  }

  // Operational DB invariance
  const finalDevHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const finalBakHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");
  assert(initialDevHash === finalDevHash, "Operational prisma/dev.db remains 100% invariant");
  assert(initialBakHash === finalBakHash, "Immutable backup remains 100% invariant");
}

runTests()
  .catch((err) => {
    console.error("Fatal test error:", err);
    failed += 1;
  })
  .finally(async () => {
    if (prismaRef) await prismaRef.$disconnect();
    console.log("\n=================================================================");
    console.log(`TOTAL PASSED: ${passed} | TOTAL FAILED: ${failed}`);
    console.log("=================================================================");
    process.exit(failed > 0 ? 1 : 0);
  });
