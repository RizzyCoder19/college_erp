import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: "file:G:/rpihm-campusos/prisma/isolated_test.db",
    },
  },
});

async function main() {
  const ay = await prisma.academicYear.findUnique({
    where: { id: "031782c1-a5c8-46a1-8c19-83797c67cefa" },
    include: {
      _count: {
        select: {
          enrolments: true,
          terms: true,
          examSessions: true,
          feeStructures: true,
        },
      },
    },
  });
  console.log("SYN-AY26-1795583289853 details:", JSON.stringify(ay, null, 2));
}

main()
  .catch((e) => console.error(e))
  .finally(async () => {
    await prisma.$disconnect();
  });
