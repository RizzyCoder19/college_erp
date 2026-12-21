import fs from "fs";
import crypto from "crypto";

console.log("Observation Time:", new Date().toISOString());
for (const f of ["prisma/dev.db", "prisma/dev.db.pre_notices_migration.bak"]) {
  const buf = fs.readFileSync(f);
  const hash = crypto.createHash("sha256").update(buf).digest("hex");
  console.log(`${f} | SHA-256: ${hash} | Size: ${buf.length} bytes`);
}
