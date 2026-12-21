process.env.DATABASE_URL = "file:G:/rpihm-campusos/prisma/isolated_dev.db";

async function seedIsolatedPolicies() {
  const { default: prisma } = await import("../src/lib/db");
  const { PolicyRepository } = await import("../src/lib/dal/policyRepository");

  try {
    const admin = await prisma.userAccount.findFirst({
      where: { role: "SYSTEM_ADMIN" },
      select: { id: true, role: true, fullName: true },
    });
    const hod = await prisma.userAccount.findFirst({
      where: { role: "ACADEMIC_ADMIN" },
      select: { id: true, role: true, fullName: true },
    });

    if (!admin) {
      console.log("No SYSTEM_ADMIN found in isolated_dev.db; skipping policy seed.");
      return;
    }

    await PolicyRepository.ensurePrototypeTemplateSeeded(admin.id);

    const existingDraft = await prisma.academicPolicy.findFirst({
      where: { code: "ATKT-ATTENDANCE-2026" },
    });

    if (!existingDraft) {
      const currentAy = await prisma.academicYear.findFirst({
        where: { isCurrent: true },
        select: { id: true },
      });

      await PolicyRepository.createPolicy(
        {
          code: "ATKT-ATTENDANCE-2026",
          title: "Proposed AY 2026-27 ATKT & Attendance Eligibility Regulation",
          category: "ATKT_PROGRESSION",
          academicYearId: currentAy?.id ?? null,
          description:
            "Draft institutional regulation proposing 75% theory / 85% practical attendance eligibility and max 2 backlog ATKT progression for Academic Council review.",
          rationale: "Submitted by HOD for Academic Council review and Principal ratification.",
          isPrototype: true,
          initialStatus: "PROPOSED",
          config: {
            separatePassingHeads: true,
            componentWeightsEnabled: true,
            atktMaxFailedSubjects: 2,
            publicationAuthorityRole: "SYSTEM_ADMIN_ONLY",
            cumulativeCgpaEnabled: true,
            graceMarksRule: "NONE",
            graceMarksParam: 0,
            minTheoryAttendancePct: 75,
            minPracticalAttendancePct: 85,
            policyVersion: "UNRATIFIED-ATKT-2026-DRAFT-V1",
          },
        },
        hod
          ? { id: hod.id, role: hod.role, fullName: hod.fullName }
          : { id: admin.id, role: admin.role, fullName: admin.fullName }
      );
    }

    const total = await prisma.academicPolicy.count();
    console.log(`Isolated dev AcademicPolicy count: ${total}`);
  } finally {
    await prisma.$disconnect();
  }
}

seedIsolatedPolicies().catch((err) => {
  console.error(err);
  process.exit(1);
});
