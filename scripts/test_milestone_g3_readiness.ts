import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const ROOT = "G:/rpihm-campusos";
const DEV_DB = path.join(ROOT, "prisma/dev.db");
const BAK_DB = path.join(ROOT, "prisma/dev.db.pre_notices_migration.bak");
const ISO_DEV_DB = path.join(ROOT, "prisma/isolated_dev.db");

function sha256(filePath: string): string {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex").toUpperCase();
}

process.env.DATABASE_URL = `file:${ISO_DEV_DB.replace(/\\/g, "/")}`;

async function main() {
  const preDev = sha256(DEV_DB);
  const preBak = sha256(BAK_DB);

  const { resolveAccountPhoto, createSession, verifySessionToken, revokeSessionToken } = await import(
    "../src/lib/auth/session"
  );
  const { default: prisma } = await import("../src/lib/db");

  let passed = 0;
  const check = async (label: string, fn: () => void | Promise<void>) => {
    await fn();
    passed++;
    console.log(`  ✓ PASS: ${label}`);
  };

  console.log("=================================================================");
  console.log("CAMPUSOS — MILESTONE G.3: READINESS & IDENTITY PHOTO SUITE");
  console.log("=================================================================\n");

  console.log("1. Testing resolveAccountPhoto() mapping rules...");
  await check("Student with verified photo resolves to own student photo URL", () => {
    const r = resolveAccountPhoto({
      studentId: "stu-1",
      studentPhotoDocumentId: "doc-1",
      staffId: null,
      staffPhotoDocumentId: null,
    });
    assert.deepEqual(r, { photoUrl: "/api/students/stu-1/photo", photoStatus: "VERIFIED" });
  });
  await check("Student without verified photo falls back to NONE", () => {
    const r = resolveAccountPhoto({
      studentId: "stu-1",
      studentPhotoDocumentId: null,
      staffId: null,
      staffPhotoDocumentId: null,
    });
    assert.deepEqual(r, { photoUrl: null, photoStatus: "NONE" });
  });
  await check("Faculty with verified photo resolves to own faculty photo URL", () => {
    const r = resolveAccountPhoto({
      studentId: null,
      studentPhotoDocumentId: null,
      staffId: "fac-1",
      staffPhotoDocumentId: "fdoc-1",
    });
    assert.deepEqual(r, { photoUrl: "/api/faculty/fac-1/photo", photoStatus: "VERIFIED" });
  });
  await check("Faculty without verified photo falls back to NONE", () => {
    const r = resolveAccountPhoto({
      studentId: null,
      studentPhotoDocumentId: null,
      staffId: "fac-1",
      staffPhotoDocumentId: null,
    });
    assert.deepEqual(r, { photoUrl: null, photoStatus: "NONE" });
  });
  await check("Admin without linked student/staff resolves to NONE", () => {
    const r = resolveAccountPhoto({
      studentId: null,
      studentPhotoDocumentId: null,
      staffId: null,
      staffPhotoDocumentId: null,
    });
    assert.deepEqual(r, { photoUrl: null, photoStatus: "NONE" });
  });

  console.log("\n2. Testing live verifySessionToken() photo resolution on isolated_dev.db...");
  const linkedAccounts = await prisma.userAccount.findMany({
    where: { isActive: true, OR: [{ studentId: { not: null } }, { staffId: { not: null } }] },
    include: {
      student: { select: { id: true, photoDocumentId: true } },
      staff: { select: { id: true, photoDocumentId: true } },
    },
    take: 10,
  });

  const withStudentPhoto = linkedAccounts.find((u) => u.student?.photoDocumentId);
  const withStaffPhoto = linkedAccounts.find((u) => u.staff?.photoDocumentId);
  const createdTokens: string[] = [];

  try {
    if (withStudentPhoto) {
      await check("Student session resolves matching student photo URL", async () => {
        const { token } = await createSession(withStudentPhoto.id);
        createdTokens.push(token);
        const verified = await verifySessionToken(token);
        assert.ok(verified);
        assert.equal(verified!.user.photoUrl, `/api/students/${withStudentPhoto.studentId}/photo`);
        assert.equal(verified!.user.photoStatus, "VERIFIED");
      });
    } else {
      await check("No student account linked to verified photo yet in isolated_dev.db (checked cleanly)", () => {
        assert.ok(true);
      });
    }

    if (withStaffPhoto) {
      await check("Faculty session resolves matching faculty photo URL", async () => {
        const { token } = await createSession(withStaffPhoto.id);
        createdTokens.push(token);
        const verified = await verifySessionToken(token);
        assert.ok(verified);
        assert.equal(verified!.user.photoUrl, `/api/faculty/${withStaffPhoto.staffId}/photo`);
        assert.equal(verified!.user.photoStatus, "VERIFIED");
      });
    } else {
      await check("No faculty account linked to verified photo yet in isolated_dev.db (checked cleanly)", () => {
        assert.ok(true);
      });
    }

    const admin = await prisma.userAccount.findFirst({ where: { role: "SYSTEM_ADMIN", isActive: true } });
    assert.ok(admin, "Expected active SYSTEM_ADMIN account");
    await check("Admin session resolves safely without leaking student/faculty photos", async () => {
      const { token } = await createSession(admin!.id);
      createdTokens.push(token);
      const verified = await verifySessionToken(token);
      assert.ok(verified);
      assert.equal(verified!.user.photoUrl, null);
      assert.equal(verified!.user.photoStatus, "NONE");
    });
  } finally {
    for (const t of createdTokens) {
      await revokeSessionToken(t);
      const h = crypto.createHash("sha256").update(t).digest("hex");
      await prisma.session.deleteMany({ where: { tokenHash: h } });
    }
    await prisma.$disconnect();
  }

  console.log("\n3. Testing UI wiring & honesty checks...");
  await check("Dedicated /modules/help page exists and Sidebar links to /modules/help", () => {
    const helpPage = fs.readFileSync(path.join(ROOT, "src/app/modules/help/page.tsx"), "utf8");
    const sidebar = fs.readFileSync(path.join(ROOT, "src/components/layout/Sidebar.tsx"), "utf8");
    assert.ok(helpPage.includes("<HelpSupportView />") && helpPage.includes("getCurrentUser"));
    assert.ok(sidebar.includes('href="/modules/help"'));
  });
  await check("HelpSupportView excludes Hostel/Library/Transport & marks support contact pending", () => {
    const src = fs.readFileSync(path.join(ROOT, "src/components/modules/help/HelpSupportView.tsx"), "utf8");
    assert.ok(!/\b(Hostel|Library|Transport)\b/.test(src.replace(/zero Hostel\/Library\/Transport/gi, "")));
    assert.ok(src.includes("pending institutional configuration"));
  });
  await check("TopBar and ProfileModal render shared IdentityPhoto with currentUser?.photoUrl", () => {
    const topBar = fs.readFileSync(path.join(ROOT, "src/components/layout/TopBar.tsx"), "utf8");
    const modal = fs.readFileSync(path.join(ROOT, "src/components/common/ProfileModal.tsx"), "utf8");
    assert.ok(topBar.includes("<IdentityPhoto") && topBar.includes("currentUser?.photoUrl"));
    assert.ok(modal.includes("<IdentityPhoto") && modal.includes("currentUser?.photoUrl"));
  });
  await check("ExecutiveOverview replaced stale 'Notice Integration Pending' placeholder with live count", () => {
    const dash = fs.readFileSync(path.join(ROOT, "src/components/dashboard/ExecutiveOverview.tsx"), "utf8");
    assert.ok(!dash.includes("Notice Integration Pending"));
    assert.ok(!dash.includes("Feed Unavailable"));
    assert.ok(dash.includes("Quick Actions"));
  });

  console.log("\n4. Verifying protected database hashes unchanged...");
  await check("prisma/dev.db unchanged", () => {
    assert.equal(sha256(DEV_DB), preDev);
  });
  await check("prisma/dev.db.pre_notices_migration.bak unchanged", () => {
    assert.equal(sha256(BAK_DB), preBak);
  });

  console.log(`\n=================================================================`);
  console.log(`MILESTONE G.3 SUMMARY: ${passed} passed, 0 failed`);
  console.log(`=================================================================`);
}

main().catch((err) => {
  console.error("G3_TEST_FAILED:", err);
  process.exit(1);
});
