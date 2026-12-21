import { PrismaClient } from "@prisma/client";
import crypto from "crypto";

const prisma = new PrismaClient({
  datasources: { db: { url: "file:G:/rpihm-campusos/prisma/isolated_test.db" } },
});

function hashSessionToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

async function prepareAuthTokens() {
  const facUser = await prisma.userAccount.findFirst({ where: { role: "FACULTY_MEMBER" } });
  const hodUser = await prisma.userAccount.findFirst({ where: { role: "ACADEMIC_ADMIN" } });
  const adminUser = await prisma.userAccount.findFirst({ where: { role: "SYSTEM_ADMIN" } });
  const studentUser = await prisma.userAccount.findFirst({ where: { role: "STUDENT_VIEWER" } });

  const tokens = {
    faculty: "1111111111111111111111111111111111111111111111111111111111111111",
    hod: "2222222222222222222222222222222222222222222222222222222222222222",
    admin: "3333333333333333333333333333333333333333333333333333333333333333",
    student: "4444444444444444444444444444444444444444444444444444444444444444",
  };

  const users = [
    { role: "FACULTY_MEMBER", user: facUser, token: tokens.faculty },
    { role: "ACADEMIC_ADMIN", user: hodUser, token: tokens.hod },
    { role: "SYSTEM_ADMIN", user: adminUser, token: tokens.admin },
    { role: "STUDENT_VIEWER", user: studentUser, token: tokens.student },
  ];

  for (const item of users) {
    if (!item.user) {
      console.log("Missing user for role:", item.role);
      continue;
    }
    const tokenHash = hashSessionToken(item.token);
    await prisma.session.upsert({
      where: { tokenHash },
      update: { expiresAt: new Date(Date.now() + 86400000), revokedAt: null },
      create: {
        tokenHash,
        userId: item.user.id,
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    console.log(`Ready: ${item.role} -> ${item.user.fullName} (${item.user.email}) token: ${item.token}`);
  }
}

prepareAuthTokens()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
