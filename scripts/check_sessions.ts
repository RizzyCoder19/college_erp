import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient({
  datasources: { db: { url: "file:G:/rpihm-campusos/prisma/isolated_test.db" } },
});

async function run() {
  const sessions = await prisma.session.findMany({
    where: { revokedAt: null, expiresAt: { gt: new Date() } },
    include: { user: true },
  });
  console.log("Active sessions in isolated_test.db:", sessions.length);
  for (const s of sessions) {
    console.log("User:", s.user.email, "Role:", s.user.role, "Expires:", s.expiresAt, "TokenHash:", s.tokenHash);
  }
}

run().finally(() => prisma.$disconnect());
