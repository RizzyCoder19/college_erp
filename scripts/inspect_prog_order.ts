process.env.DATABASE_URL = "file:G:/rpihm-campusos/prisma/isolated_test.db";

import { PrismaClient } from "@prisma/client";
import { AcademicRepository } from "../src/lib/dal/academicRepository";

const prisma = new PrismaClient({
  datasources: { db: { url: "file:G:/rpihm-campusos/prisma/isolated_test.db" } },
});

async function main() {
  const progsRes = await AcademicRepository.getProgrammes();
  if (progsRes.success && progsRes.data) {
    console.log(`Total Programmes: ${progsRes.data.length}`);
    console.log("First 5 programmes in dropdown order (code: asc):");
    for (let i = 0; i < Math.min(10, progsRes.data.length); i++) {
      const p = progsRes.data[i];
      const details = await prisma.programme.findUnique({
        where: { id: p.id },
        include: { semesters: true },
      });
      console.log(`[${i}] ${p.code} — ${p.name} (ID: ${p.id}) | Semesters in DB: ${details?.semesters.length}`);
    }

    // Now check Synthetic Programme Alpha
    const synthA = progsRes.data.filter((p) => p.name.includes("Synthetic Programme Alpha"));
    console.log(`\nSynthetic Programme Alpha instances found in dropdown (${synthA.length}):`);
    for (const p of synthA) {
      const details = await prisma.programme.findUnique({
        where: { id: p.id },
        include: { semesters: true },
      });
      console.log(`- ${p.code} — ${p.name} (ID: ${p.id}) | Semesters: ${details?.semesters.length}`);
      for (const s of details?.semesters || []) {
        console.log(`    Semester ${s.semesterNumber} (ID: ${s.id})`);
      }
    }
  }
}

main().finally(() => prisma.$disconnect());
