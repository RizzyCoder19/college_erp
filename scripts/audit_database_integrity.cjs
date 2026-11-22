const fs = require("fs");
const crypto = require("crypto");
const { DatabaseSync } = require("node:sqlite");

function getHash(filePath) {
    const buf = fs.readFileSync(filePath);
    return {
        size: buf.length,
        sha256: crypto.createHash("sha256").update(buf).digest("hex")
    };
}

const bakPath = "prisma/dev.db.pre_notices_migration.bak";
const livePath = "prisma/dev.db";

const bakMeta = getHash(bakPath);
const liveMeta = getHash(livePath);

console.log("=== DATABASE FINGERPRINTS ===");
console.log("BACKUP:", bakPath, bakMeta.size, "bytes, SHA256:", bakMeta.sha256);
console.log("LIVE:  ", livePath, liveMeta.size, "bytes, SHA256:", liveMeta.sha256);

const bakDb = new DatabaseSync(bakPath, { readOnly: true });
const liveDb = new DatabaseSync(livePath, { readOnly: true });

const bakIntegrity = bakDb.prepare("PRAGMA integrity_check").all();
const liveIntegrity = liveDb.prepare("PRAGMA integrity_check").all();

console.log("Integrity Backup:", JSON.stringify(bakIntegrity));
console.log("Integrity Live:  ", JSON.stringify(liveIntegrity));

const bakTables = bakDb.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(r => r.name);
const liveTables = liveDb.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(r => r.name);

console.log("Backup table count:", bakTables.length);
console.log("Live table count:  ", liveTables.length);

const addedTables = liveTables.filter(t => !bakTables.includes(t));
const removedTables = bakTables.filter(t => !liveTables.includes(t));

console.log("Added tables:", addedTables);
console.log("Removed tables:", removedTables);

console.log("\n=== _prisma_migrations in Live DB ===");
try {
    const migrations = liveDb.prepare("SELECT id, checksum, finished_at, migration_name, applied_steps_count FROM _prisma_migrations ORDER BY finished_at").all();
    console.table(migrations);
} catch (e) {
    console.error("Error reading _prisma_migrations:", e.message);
}

console.log("\n=== TABLE ROW COUNT AND DATA INTEGRITY COMPARISON ===");
let mismatches = 0;
for (const table of bakTables) {
    const bakCount = bakDb.prepare(`SELECT count(*) as c FROM "${table}"`).get().c;
    const liveCount = liveDb.prepare(`SELECT count(*) as c FROM "${table}"`).get().c;
    
    // Check columns
    const bakCols = bakDb.prepare(`PRAGMA table_info("${table}")`).all().map(c => `${c.cid}:${c.name}:${c.type}:${c.notnull}:${c.dflt_value}:${c.pk}`).join("|");
    const liveCols = liveDb.prepare(`PRAGMA table_info("${table}")`).all().map(c => `${c.cid}:${c.name}:${c.type}:${c.notnull}:${c.dflt_value}:${c.pk}`).join("|");
    const colsMatch = bakCols === liveCols;

    // Check indexes
    const bakIdx = bakDb.prepare(`PRAGMA index_list("${table}")`).all().map(i => `${i.name}:${i.unique}`).sort().join("|");
    const liveIdx = liveDb.prepare(`PRAGMA index_list("${table}")`).all().map(i => `${i.name}:${i.unique}`).sort().join("|");
    const idxMatch = bakIdx === liveIdx;

    // Check foreign keys
    const bakFk = bakDb.prepare(`PRAGMA foreign_key_list("${table}")`).all().map(f => `${f.id}:${f.seq}:${f.table}:${f.from}:${f.to}`).sort().join("|");
    const liveFk = liveDb.prepare(`PRAGMA foreign_key_list("${table}")`).all().map(f => `${f.id}:${f.seq}:${f.table}:${f.from}:${f.to}`).sort().join("|");
    const fkMatch = bakFk === liveFk;
    
    // Check row content hash
    const bakRows = bakDb.prepare(`SELECT * FROM "${table}" ORDER BY rowid`).all();
    const liveRows = liveDb.prepare(`SELECT * FROM "${table}" ORDER BY rowid`).all();
    const bakHash = crypto.createHash("sha256").update(JSON.stringify(bakRows)).digest("hex");
    const liveHash = crypto.createHash("sha256").update(JSON.stringify(liveRows)).digest("hex");
    const dataMatch = bakHash === liveHash;

    if (!colsMatch || !dataMatch || bakCount !== liveCount || !idxMatch || !fkMatch) {
        console.error(`MISMATCH on ${table}: count(${bakCount} vs ${liveCount}), colsMatch=${colsMatch}, idxMatch=${idxMatch}, fkMatch=${fkMatch}, dataMatch=${dataMatch}`);
        mismatches++;
    } else {
        console.log(`Table: ${table.padEnd(28)} | Rows: ${String(bakCount).padStart(4)} | Schema: OK | Indexes: OK | FKs: OK | Content SHA-256 Match: YES`);
    }
}

console.log(`\nOriginal 29 tables comparison finished: ${mismatches} mismatches.`);

console.log("\n=== NEW TABLES IN LIVE DB ===");
for (const table of addedTables) {
    const count = liveDb.prepare(`SELECT count(*) as c FROM "${table}"`).get().c;
    const cols = liveDb.prepare(`PRAGMA table_info("${table}")`).all().map(c => `${c.name} (${c.type}${c.pk ? ' PK' : ''}${c.notnull ? ' NOT NULL' : ''})`);
    const fks = liveDb.prepare(`PRAGMA foreign_key_list("${table}")`).all().map(f => `${f.from} -> ${f.table}(${f.to})`);
    const idx = liveDb.prepare(`PRAGMA index_list("${table}")`).all().map(i => i.name);
    console.log(`\nTable: ${table} (Rows: ${count})`);
    console.log(`  Columns: ${cols.join(", ")}`);
    if (fks.length > 0) console.log(`  Foreign Keys: ${fks.join(", ")}`);
    if (idx.length > 0) console.log(`  Indexes: ${idx.join(", ")}`);
}

bakDb.close();
liveDb.close();
