const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    const list = await prisma.$queryRawUnsafe('PRAGMA database_list');
    console.log('Resolved database path via Prisma:', list);
    await prisma.$disconnect();
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
