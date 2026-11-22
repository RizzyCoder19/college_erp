import { execSync } from 'node:child_process';
import { existsSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

async function run() {
  const freshDb = path.resolve('prisma/fresh_migration_test.db');
  if (existsSync(freshDb)) {
    unlinkSync(freshDb);
  }

  const dbUrl = `file:${freshDb.replace(/\\/g, '/')}`;
  console.log('Running fresh isolated migration test on:', dbUrl);

  try {
    // Run prisma migrate deploy
    const output = execSync('npx prisma migrate deploy', {
      env: { ...process.env, DATABASE_URL: dbUrl },
      encoding: 'utf-8',
    });
    console.log('Prisma migrate deploy output:\n', output);

    // Connect and verify schema & index
    const prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });
    
    // 1. Query applied migrations
    const migrations: any = await prisma.$queryRawUnsafe('SELECT id, migration_name, finished_at FROM _prisma_migrations ORDER BY finished_at ASC');
    console.log('Applied migrations:');
    console.table(migrations);

    // 2. Query index definition from sqlite_master
    const indexInfo: any = await prisma.$queryRawUnsafe("SELECT name, sql FROM sqlite_master WHERE type = 'index' AND name = 'idx_institutional_notice_latest'");
    console.log('Index in sqlite_master:');
    console.log(indexInfo);

    if (!indexInfo || indexInfo.length === 0) {
      throw new Error('idx_institutional_notice_latest was not created by migration!');
    }

    // 3. Insert prerequisite user fixture for foreign key integrity
    await prisma.$executeRawUnsafe(`
      INSERT INTO "UserAccount" (
        "id", "email", "passwordHash", "salt", "fullName", "role", "isActive", "createdAt", "updatedAt"
      ) VALUES (
        'admin-dummy', 'admin@test.local', 'hash', 'salt123', 'Admin', 'SYSTEM_ADMIN', 1, datetime('now'), datetime('now')
      )
    `);

    // 4. Test functional behavior of expression index
    // Insert root notice v1
    await prisma.$executeRawUnsafe(`
      INSERT INTO "InstitutionalNotice" (
        "id", "academicYearCode", "title", "content", "category", "priority", "targetAudience",
        "version", "isLatest", "status", "authorUserId", "authorNameSnapshot", "updatedAt"
      ) VALUES (
        'root-1', '2026-27', 'Test Title', 'Test Content', 'ADMINISTRATIVE', 'NORMAL', 'CAMPUS_WIDE',
        1, 1, 'PUBLISHED', 'admin-dummy', 'Admin', datetime('now')
      )
    `);
    console.log('Successfully inserted root notice v1 with isLatest=1');

    // Insert revision v2 with isLatest=1 pointing to root-1 -> MUST COLLIDE!
    let collided = false;
    try {
      await prisma.$executeRawUnsafe(`
        INSERT INTO "InstitutionalNotice" (
          "id", "academicYearCode", "title", "content", "category", "priority", "targetAudience",
          "version", "isLatest", "rootNoticeId", "status", "authorUserId", "authorNameSnapshot", "updatedAt"
        ) VALUES (
          'rev-2', '2026-27', 'Test Title', 'Test Content', 'ADMINISTRATIVE', 'NORMAL', 'CAMPUS_WIDE',
          2, 1, 'root-1', 'PUBLISHED', 'admin-dummy', 'Admin', datetime('now')
        )
      `);
    } catch (err: any) {
      collided = err.message.includes('UNIQUE constraint failed') || err.message.includes('unique constraint');
      console.log('Collision verified as expected:', err.message);
    }

    if (!collided) {
      throw new Error('Expected unique constraint collision on idx_institutional_notice_latest, but insert succeeded!');
    }

    // Insert independent root notice v1 with isLatest=1 -> MUST SUCCEED (independent chain)
    await prisma.$executeRawUnsafe(`
      INSERT INTO "InstitutionalNotice" (
        "id", "academicYearCode", "title", "content", "category", "priority", "targetAudience",
        "version", "isLatest", "status", "authorUserId", "authorNameSnapshot", "updatedAt"
      ) VALUES (
        'root-2', '2026-27', 'Test Title 2', 'Test Content 2', 'ADMINISTRATIVE', 'NORMAL', 'CAMPUS_WIDE',
        1, 1, 'PUBLISHED', 'admin-dummy', 'Admin', datetime('now')
      )
    `);
    console.log('Successfully inserted independent root notice root-2 with isLatest=1');

    await prisma.$disconnect();
    console.log('\n=== ALL FRESH MIGRATION & INDEX VALIDATION TESTS PASSED CLEANLY! ===\n');
  } finally {
    // Wait for Prisma query engine process to release file handle on Windows
    await new Promise((r) => setTimeout(r, 1000));
    try {
      if (existsSync(freshDb)) {
        unlinkSync(freshDb);
        console.log('Cleaned up fresh_migration_test.db');
      }
    } catch (e: any) {
      console.log('Note: deferred file cleanup on Windows:', e.message);
    }
  }
}

run().catch((e) => {
  console.error('Test failed:', e);
  process.exit(1);
});
