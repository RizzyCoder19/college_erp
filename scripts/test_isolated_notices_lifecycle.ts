// Set test database before any internal modules import prisma
process.env.DATABASE_URL = "file:G:/rpihm-campusos/prisma/isolated_notices_migration_test.db";

import prisma from "../src/lib/db";
import { NoticesService } from "../src/lib/services/noticesService";
import { AuthenticatedUser } from "../src/lib/auth/session";
import assert from "assert";

async function main() {
  console.log("=== TESTING FULL NOTICE LIFECYCLE ON ISOLATED TEST DB ===");
  console.log("Target DB:", process.env.DATABASE_URL);

  // 1. Resolve test actors from isolated DB
  const adminAccount = await prisma.userAccount.findUnique({
    where: { email: "admin.local@sample.rpihm.ac.in" },
    include: { staff: true },
  });
  assert(adminAccount, "admin user found");
  const adminActor: AuthenticatedUser = {
    id: adminAccount.id,
    email: adminAccount.email,
    fullName: adminAccount.fullName,
    role: "SYSTEM_ADMIN",
    staffId: adminAccount.staff?.id ?? null,
    studentId: null,
  };

  const studentAccount = await prisma.userAccount.findUnique({
    where: { email: "khan.umar.26@rpihm.ac.in" },
    include: { student: true },
  });
  assert(studentAccount, "student user found");
  const studentActor: AuthenticatedUser = {
    id: studentAccount.id,
    email: studentAccount.email,
    fullName: studentAccount.fullName,
    role: "STUDENT_VIEWER",
    staffId: null,
    studentId: studentAccount.student?.id ?? null,
  };

  const facultyAccount = await prisma.userAccount.findUnique({
    where: { email: "j.sahaya@sample.rpihm.ac.in" },
    include: { staff: true },
  });
  assert(facultyAccount, "faculty user found");
  const facultyActor: AuthenticatedUser = {
    id: facultyAccount.id,
    email: facultyAccount.email,
    fullName: facultyAccount.fullName,
    role: "FACULTY_MEMBER",
    staffId: facultyAccount.staff?.id ?? null,
    studentId: null,
  };

  console.log("✓ Actors resolved cleanly");

  // 2. Create a notice draft (THE EXACT REPRODUCTION OF THE ERROR!)
  const draftRes = await NoticesService.createDraft(adminActor, {
    title: "Isolated Test Operational Notice Draft",
    content: "This draft verifies that InstitutionalNotice table creation and draft insertion work flawlessly.",
    category: "ADMINISTRATIVE",
    priority: "HIGH",
    targetAudience: "CAMPUS_WIDE",
    requiresAcknowledgement: true,
  });
  assert(draftRes.success, `Draft created successfully: ${draftRes.error}`);
  console.log("✓ Draft created successfully with ID:", draftRes.data?.id);
  const draftId = draftRes.data!.id;

  // 3. Retrieve and inspect saved draft
  const getDraftRes = await NoticesService.getNoticeByIdForAdmin(adminActor, draftId);
  assert(getDraftRes.success, "Retrieved draft by ID");
  assert.strictEqual(getDraftRes.data?.status, "DRAFT", "Draft status is DRAFT");
  assert.strictEqual(getDraftRes.data?.title, "Isolated Test Operational Notice Draft", "Title matches");
  console.log("✓ Draft retrieved and inspected");

  // 4. Edit the draft
  const editRes = await NoticesService.updateDraft(adminActor, draftId, {
    title: "Isolated Test Operational Notice Draft (Updated Title)",
    content: "Updated content verifying edit functionality.",
    category: "ACADEMIC",
    priority: "URGENT",
    targetAudience: "CAMPUS_WIDE",
    requiresAcknowledgement: true,
  });
  assert(editRes.success, "Draft updated successfully");
  assert.strictEqual(editRes.data?.title, "Isolated Test Operational Notice Draft (Updated Title)");
  console.log("✓ Draft edited successfully");

  // 5. Publish notice
  const pubRes = await NoticesService.publishNotice(adminActor, draftId);
  assert(pubRes.success, "Published notice successfully");
  assert(pubRes.data?.noticeNumber?.startsWith("RPIHM/NOTICES/"), `Notice number allocated: ${pubRes.data?.noticeNumber}`);
  assert.strictEqual(pubRes.data?.status, "PUBLISHED");
  console.log("✓ Notice published:", pubRes.data?.noticeNumber);
  const publishedId = pubRes.data!.id;

  // 6. Recipient audience verification
  const studentFeed = await NoticesService.getActiveNoticesForUser(studentActor);
  assert(studentFeed.success, "Student feed retrieved");
  const inStudentFeed = studentFeed.data?.some((n) => n.id === publishedId);
  assert(inStudentFeed, "Published notice appears in student feed");

  const facultyFeed = await NoticesService.getActiveNoticesForUser(facultyActor);
  assert(facultyFeed.success, "Faculty feed retrieved");
  const inFacultyFeed = facultyFeed.data?.some((n) => n.id === publishedId);
  assert(inFacultyFeed, "Published notice appears in faculty feed");
  console.log("✓ Audience feeds verified for Student and Faculty");

  // 7. Open notice as recipient & record read receipt
  const readRes = await NoticesService.recordReadReceipt(studentActor, publishedId);
  assert(readRes.success, "Read receipt recorded");
  console.log("✓ Read receipt recorded");

  // 8. Mandatory acknowledgement behavior
  const ackRes = await NoticesService.acknowledgeNotice(studentActor, publishedId);
  assert(ackRes.success, "Acknowledgement recorded");
  assert(ackRes.data?.acknowledgedAt, "Timestamp present");
  console.log("✓ Acknowledgement recorded");

  // 9. Separate counts in student feed
  const updatedStudentFeed = await NoticesService.getActiveNoticesForUser(studentActor);
  assert(updatedStudentFeed.success);
  const updatedNotice = updatedStudentFeed.data?.find((n) => n.id === publishedId);
  assert(updatedNotice?.isRead, "Notice isRead is true");
  assert(updatedNotice?.isAcknowledged, "Notice isAcknowledged is true");
  console.log("✓ Unread and acknowledgement states verified separately");

  // 10. Revision and superseded behavior
  const revRes = await NoticesService.createRevision(adminActor, publishedId, {
    title: "Isolated Test Operational Notice (Corrigendum)",
    content: "Corrigendum content for revision.",
    revisionReason: "Updated terms of notice",
  });
  assert(revRes.success, "Revision created successfully");
  assert.strictEqual(revRes.data?.version, 2, "Version is 2");
  assert(revRes.data?.noticeNumber?.endsWith("-R2"), "Notice number has -R2 suffix");
  const revId = revRes.data!.id;

  // Predecessor must be superseded
  const predDetails = await NoticesService.getNoticeByIdForAdmin(adminActor, publishedId);
  assert.strictEqual(predDetails.data?.status, "SUPERSEDED", "Predecessor status is SUPERSEDED");
  assert.strictEqual(predDetails.data?.isLatest, false, "Predecessor isLatest is false");
  console.log("✓ Revision and supersede verified cleanly");

  // 11. Archival behavior
  const archRes = await NoticesService.archiveNotice(adminActor, revId, {
    reason: "Official statutory conclusion of notice period",
  });
  assert(archRes.success, "Archived notice successfully");
  assert.strictEqual(archRes.data?.status, "ARCHIVED");
  console.log("✓ Archival with statutory reason verified");

  // 12. Unauthorized role rejection
  const unauthRes = await NoticesService.createDraft(studentActor, {
    title: "Illegal Draft by Student",
    content: "Must be rejected",
    category: "ADMINISTRATIVE",
    priority: "NORMAL",
    targetAudience: "CAMPUS_WIDE",
  });
  assert(!unauthRes.success, "Student creating draft rejected");
  assert.strictEqual(unauthRes.code, "FORBIDDEN");
  console.log("✓ Unauthorized role rejection verified");

  console.log("\n=======================================================");
  console.log("ALL 12 NOTICE LIFECYCLE TESTS PASSED 100% ON ISOLATED DB");
  console.log("=======================================================");

  await prisma.$disconnect();
}

main().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
