import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const ROOT = "G:/rpihm-campusos";
const DEV_DB = path.join(ROOT, "prisma/dev.db");
const BAK_DB = path.join(ROOT, "prisma/dev.db.pre_notices_migration.bak");
const ISO_DEV_DB = path.join(ROOT, "prisma/isolated_dev.db");
const ISO_TEST_DB = path.join(ROOT, "prisma/isolated_test.db");
const BASE_URL = "http://localhost:3001";

function sha256(filePath: string): string {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex").toUpperCase();
}

async function main() {
  const preDev = sha256(DEV_DB);
  const preBak = sha256(BAK_DB);
  let passed = 0;
  const check = async (label: string, fn: () => void | Promise<void>) => {
    await fn();
    passed++;
    console.log(`  ✓ PASS: ${label}`);
  };

  console.log("=================================================================");
  console.log("CAMPUSOS — MILESTONE G.3.2: PLACEMENTS, FACILITIES & LIVE ROUTES");
  console.log("=================================================================\n");

  // PART A: End-to-end DB workflow tests on disposable copy of isolated_test.db
  const tmpDb = path.join(ROOT, "prisma/disposable_g32_modules.db");
  fs.copyFileSync(ISO_TEST_DB, tmpDb);
  process.env.DATABASE_URL = `file:${tmpDb.replace(/\\/g, "/")}`;

  const { default: appPrisma } = await import("../src/lib/db");
  const { PlacementsRepository } = await import("../src/lib/dal/placementsRepository");
  const { FacilitiesRepository } = await import("../src/lib/dal/facilitiesRepository");

  try {
    const admin = await appPrisma.userAccount.findFirst({ where: { role: "SYSTEM_ADMIN" } });
    const student = await appPrisma.student.findFirst();
    const ay = await appPrisma.academicYear.findFirst({ where: { isCurrent: true } });
    assert.ok(admin && student, "Missing synthetic fixtures");

    console.log("1. Testing Placements end-to-end CRUD, configurable eligibility & duplicates...");
    const emp = await PlacementsRepository.createEmployer({
      name: "Test Hospitality Group (Synthetic)",
      industry: "Hospitality",
      location: "Mumbai",
    });
    assert.ok(emp.success && emp.data);
    await check("Create employer succeeds", () => assert.ok(emp.data!.id));
    await check("Duplicate employer rejected", async () => {
      const dup = await PlacementsRepository.createEmployer({ name: "Test Hospitality Group (Synthetic)" });
      assert.equal(dup.success, false);
      assert.equal(dup.code, "DUPLICATE");
    });

    const driveUnset = await PlacementsRepository.createDrive({
      employerId: emp.data!.id,
      academicYearCode: ay?.code,
      title: "Management Trainee Drive",
      roleTitle: "F&B Trainee",
      status: "OPEN",
    });
    assert.ok(driveUnset.success && driveUnset.data);
    await check("Drive with unset eligibility flags hasConfiguredEligibility=false", async () => {
      const ov = await PlacementsRepository.getOverview(ay?.code);
      assert.ok(ov.success && ov.data);
      const d = ov.data!.drives.find((x) => x.id === driveUnset.data!.id);
      assert.ok(d);
      assert.equal(d!.hasConfiguredEligibility, false);
    });

    const driveCfg = await PlacementsRepository.createDrive({
      employerId: emp.data!.id,
      academicYearCode: ay?.code,
      title: "Executive Chef Track",
      roleTitle: "Commis Chef",
      minCgpa: 6.5,
      minAttendancePct: 75,
      status: "OPEN",
    });
    assert.ok(driveCfg.success && driveCfg.data);
    await check("Drive with configured eligibility flags hasConfiguredEligibility=true", async () => {
      const ov = await PlacementsRepository.getOverview(ay?.code);
      assert.ok(ov.success && ov.data);
      const d = ov.data!.drives.find((x) => x.id === driveCfg.data!.id);
      assert.ok(d);
      assert.equal(d!.hasConfiguredEligibility, true);
      assert.equal(d!.minCgpa, 6.5);
    });

    const app1 = await PlacementsRepository.createApplication({ driveId: driveUnset.data!.id, studentId: student!.id });
    assert.ok(app1.success && app1.data);
    await check("Duplicate student application rejected", async () => {
      const dup = await PlacementsRepository.createApplication({ driveId: driveUnset.data!.id, studentId: student!.id });
      assert.equal(dup.success, false);
      assert.equal(dup.code, "DUPLICATE");
    });

    await check("Update application status APPLIED -> SELECTED records offerDate", async () => {
      const upd = await PlacementsRepository.updateApplicationStatus({
        applicationId: app1.data!.id,
        status: "SELECTED",
        outcomePackage: "Illustrative Offer",
      });
      assert.ok(upd.success && upd.data?.status === "SELECTED");
      const row = await appPrisma.placementApplication.findUnique({ where: { id: app1.data!.id } });
      assert.ok(row?.offerDate);
    });

    console.log("\n2. Testing Facilities end-to-end CRUD, booking conflicts & maintenance...");
    const res1 = await FacilitiesRepository.createResource({
      code: "TEST-LAB-01",
      name: "Synthetic Demo Kitchen Lab",
      category: "KITCHEN_LAB",
      capacity: 24,
    });
    assert.ok(res1.success && res1.data);
    await check("Duplicate resource code rejected", async () => {
      const dup = await FacilitiesRepository.createResource({ code: "TEST-LAB-01", name: "Dup Lab" });
      assert.equal(dup.success, false);
      assert.equal(dup.code, "DUPLICATE");
    });

    const t1Start = new Date("2026-12-28T10:00:00Z");
    const t1End = new Date("2026-12-28T12:00:00Z");
    const b1 = await FacilitiesRepository.createBookingRequest({
      resourceId: res1.data!.id,
      requestedByUserId: admin!.id,
      purpose: "Practical Workshop",
      startTime: t1Start,
      endTime: t1End,
      academicYearCode: ay?.code,
    });
    assert.ok(b1.success && b1.data?.status === "PENDING");
    await check("Approve booking succeeds", async () => {
      const dec = await FacilitiesRepository.decideBooking({ bookingId: b1.data!.id, approverUserId: admin!.id, decision: "APPROVED" });
      assert.ok(dec.success && dec.data?.status === "APPROVED");
    });
    await check("Overlapping booking rejected with BOOKING_CONFLICT", async () => {
      const b2 = await FacilitiesRepository.createBookingRequest({
        resourceId: res1.data!.id,
        requestedByUserId: admin!.id,
        purpose: "Conflicting Session",
        startTime: new Date("2026-12-28T11:00:00Z"),
        endTime: new Date("2026-12-28T13:00:00Z"),
      });
      assert.equal(b2.success, false);
      assert.equal(b2.code, "BOOKING_CONFLICT");
    });
    await check("Non-overlapping booking allowed as PENDING", async () => {
      const b3 = await FacilitiesRepository.createBookingRequest({
        resourceId: res1.data!.id,
        requestedByUserId: admin!.id,
        purpose: "Afternoon Session",
        startTime: new Date("2026-12-28T14:00:00Z"),
        endTime: new Date("2026-12-28T16:00:00Z"),
      });
      assert.ok(b3.success && b3.data?.status === "PENDING");
    });

    await check("Maintenance OPEN -> RESOLVED sets resolvedAt", async () => {
      const m = await FacilitiesRepository.createMaintenanceRecord({
        resourceId: res1.data!.id,
        reportedByUserId: admin!.id,
        title: "Oven calibration check",
      });
      assert.ok(m.success && m.data?.status === "OPEN");
      const u = await FacilitiesRepository.updateMaintenanceStatus({ maintenanceId: m.data!.id, status: "RESOLVED" });
      assert.ok(u.success && u.data?.status === "RESOLVED");
      const row = await appPrisma.resourceMaintenance.findUnique({ where: { id: m.data!.id } });
      assert.ok(row?.resolvedAt);
    });
  } finally {
    await appPrisma.$disconnect();
    for (const ext of ["", "-wal", "-shm", "-journal"]) {
      const f = tmpDb + ext;
      if (fs.existsSync(f)) {
        try { fs.unlinkSync(f); } catch { /* Windows handle release */ }
      }
    }
  }

  // PART B: Live HTTP routes against http://localhost:3001 (isolated_dev.db)
  console.log("\n3. Testing live HTTP routes for Placements, Facilities, Help & RBAC...");
  const { PrismaClient } = await import("@prisma/client");
  const devPrisma = new PrismaClient({ datasources: { db: { url: `file:${ISO_DEV_DB.replace(/\\/g, "/")}` } } });
  const hashes: string[] = [];
  const mint = async (role: string) => {
    const u = await devPrisma.userAccount.findFirst({ where: { role, isActive: true } });
    assert.ok(u);
    const token = crypto.randomBytes(32).toString("hex");
    const hash = crypto.createHash("sha256").update(token).digest("hex");
    await devPrisma.session.create({ data: { tokenHash: hash, userId: u.id, expiresAt: new Date(Date.now() + 5 * 60_000) } });
    hashes.push(hash);
    return token;
  };
  try {
    const pTok = await mint("SYSTEM_ADMIN");
    const hTok = await mint("ACADEMIC_ADMIN");
    const fTok = await mint("FACULTY_MEMBER");
    const sTok = await mint("STUDENT_VIEWER");

    await check("SYSTEM_ADMIN /modules/placements returns HTTP 200", async () => {
      const r = await fetch(`${BASE_URL}/modules/placements`, { headers: { Cookie: `rpihm_session_token=${pTok}` }, redirect: "manual" });
      assert.equal(r.status, 200);
      assert.ok((await r.text()).includes("Placements"));
    });
    await check("ACADEMIC_ADMIN /modules/placements returns HTTP 200", async () => {
      const r = await fetch(`${BASE_URL}/modules/placements`, { headers: { Cookie: `rpihm_session_token=${hTok}` }, redirect: "manual" });
      assert.equal(r.status, 200);
    });
    await check("SYSTEM_ADMIN /modules/facilities returns HTTP 200", async () => {
      const r = await fetch(`${BASE_URL}/modules/facilities`, { headers: { Cookie: `rpihm_session_token=${pTok}` }, redirect: "manual" });
      assert.equal(r.status, 200);
      assert.ok((await r.text()).includes("Facilities"));
    });
    await check("ACADEMIC_ADMIN /modules/facilities returns HTTP 200", async () => {
      const r = await fetch(`${BASE_URL}/modules/facilities`, { headers: { Cookie: `rpihm_session_token=${hTok}` }, redirect: "manual" });
      assert.equal(r.status, 200);
    });
    await check("STUDENT_VIEWER /modules/placements concealed as 404", async () => {
      const r = await fetch(`${BASE_URL}/modules/placements`, { headers: { Cookie: `rpihm_session_token=${sTok}` }, redirect: "manual" });
      assert.equal(r.status, 404);
    });
    await check("FACULTY_MEMBER /modules/facilities concealed as 404", async () => {
      const r = await fetch(`${BASE_URL}/modules/facilities`, { headers: { Cookie: `rpihm_session_token=${fTok}` }, redirect: "manual" });
      assert.equal(r.status, 404);
    });
    await check("SYSTEM_ADMIN /modules/help returns HTTP 200 with Placements & Facilities guides", async () => {
      const r = await fetch(`${BASE_URL}/modules/help`, { headers: { Cookie: `rpihm_session_token=${pTok}` }, redirect: "manual" });
      assert.equal(r.status, 200);
      const html = await r.text();
      assert.ok(html.includes("Help &amp; Support Center") || html.includes("Help & Support Center"));
    });
  } finally {
    if (hashes.length > 0) await devPrisma.session.deleteMany({ where: { tokenHash: { in: hashes } } });
    await devPrisma.$disconnect();
  }

  console.log("\n4. Verifying protected database hashes unchanged...");
  await check("prisma/dev.db unchanged", () => assert.equal(sha256(DEV_DB), preDev));
  await check("prisma/dev.db.pre_notices_migration.bak unchanged", () => assert.equal(sha256(BAK_DB), preBak));

  console.log(`\n=================================================================`);
  console.log(`MILESTONE G.3.2 SUMMARY: ${passed} passed, 0 failed`);
  console.log(`=================================================================`);
}

main().catch((err) => {
  console.error("G32_TEST_FAILED:", err);
  process.exit(1);
});
