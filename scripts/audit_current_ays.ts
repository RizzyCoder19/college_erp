import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: "file:G:/rpihm-campusos/prisma/isolated_test.db",
    },
  },
});

async function main() {
  const currentAYs = await prisma.academicYear.findMany({
    where: { isCurrent: true },
    orderBy: { createdAt: "asc" },
  });

  console.log(`TOTAL CURRENT ACADEMIC YEARS: ${currentAYs.length}`);
  currentAYs.forEach((ay, idx) => {
    console.log(
      `${idx + 1}. ID: ${ay.id} | Code: ${ay.code} | Name: ${ay.name} | Dates: ${ay.startDate.toISOString().slice(0, 10)}..${ay.endDate.toISOString().slice(0, 10)} | isCurrent: ${ay.isCurrent}`
    );
  });

  const totalAYs = await prisma.academicYear.count();
  console.log(`TOTAL ALL ACADEMIC YEARS: ${totalAYs}`);
}

main()
  .catch((e) => console.error(e))
  .finally(async () => {
    await prisma.$disconnect();
  });
