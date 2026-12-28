"""Standalone financial correctness tests. No ERP database or client is opened."""
import argparse
import csv
import hashlib
import io
import json
import os
from pathlib import Path
import queue
import sqlite3
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing

import g5556_sqlite_prototype as prior

ROOT = Path(__file__).resolve().parents[1]
TEMP = Path(tempfile.gettempdir()).resolve()
WORK = DB = None
EVIDENCE = []
MAX = 2**63 - 1
PROTECTED = prior.PROTECTED
EXTRA = """
CREATE TABLE payment_request(
 actor TEXT NOT NULL, operation TEXT NOT NULL, key TEXT NOT NULL,
 fingerprint TEXT NOT NULL, receipt TEXT NOT NULL REFERENCES receipt(id) ON DELETE RESTRICT,
 PRIMARY KEY(actor,operation,key));
CREATE TABLE contention_probe(id INTEGER PRIMARY KEY, value INTEGER NOT NULL);
INSERT INTO contention_probe VALUES(1,0);
CREATE TABLE prisma_probe(id TEXT PRIMARY KEY, amount BIGINT NOT NULL);
"""


def guarded():
    if WORK is None or DB is None or WORK.parent != TEMP or not WORK.name.startswith("campusos-g5557-sqlite-"):
        raise RuntimeError("Invalid disposable workspace")
    if WORK.is_relative_to(ROOT) or ROOT.is_relative_to(WORK):
        raise RuntimeError("Workspace overlaps repository")
    for p in (WORK, DB):
        if p.resolve(strict=True) != p or p.is_symlink() or getattr(p.lstat(), "st_file_attributes", 0) & 0x400:
            raise RuntimeError("Unexpected link")
    if DB.parent != WORK or DB.stat().st_nlink != 1:
        raise RuntimeError("Unexpected database identity")
    for p in PROTECTED:
        if DB == p.resolve() or (p.exists() and os.path.samefile(DB, p)):
            raise RuntimeError("Protected database")
    return DB


def connect(timeout=1):
    p = guarded()
    c = sqlite3.connect(p.as_uri() + "?mode=rw", uri=True, timeout=timeout, isolation_level=None)
    try:
        c.execute("PRAGMA foreign_keys=ON")
        if c.execute("PRAGMA foreign_keys").fetchone() != (1,):
            raise RuntimeError("Foreign keys disabled")
        if Path(c.execute("PRAGMA database_list").fetchone()[2]).resolve() != p:
            raise RuntimeError("Unexpected SQLite path")
        return c
    except BaseException:
        c.close()
        raise


def record(name, **data):
    EVIDENCE.append({"test": name, **data})


def fixture(tag):
    with closing(connect()) as c:
        prior.issue(c, tag)
    return tag


def snapshot(inv):
    with closing(connect()) as c:
        row = c.execute("SELECT total,status FROM invoice WHERE id=?", (inv,)).fetchone()
        receipts = c.execute("SELECT id,amount FROM receipt WHERE invoice=? ORDER BY id", (inv,)).fetchall()
        audits = c.execute("SELECT operation FROM audit WHERE entity=? ORDER BY operation", (inv,)).fetchall()
        req = c.execute("SELECT key,receipt FROM payment_request WHERE receipt IN (SELECT id FROM receipt WHERE invoice=?) ORDER BY key", (inv,)).fetchall()
        return {"invoice": row, "receipts": receipts, "audit": audits, "requests": req,
                "outstanding": None if row is None else row[0] - sum(r[1] for r in receipts)}


def fingerprint(inv, amount, ref):
    data = json.dumps({"invoice": inv, "amountPaise": str(amount), "reference": ref},
                      sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(data.encode()).hexdigest()


def payment(c, inv, amount, key, ref, hook=lambda stage: None):
    prior.amount(amount)
    if not amount:
        raise ValueError("zero payment")
    fp = fingerprint(inv, amount, ref)
    hook("before_begin")
    with prior.transaction(c):
        hook("after_begin")
        old = c.execute("SELECT fingerprint,receipt FROM payment_request WHERE actor=? AND operation=? AND key=?",
                        ("SYN-ACTOR", "PAY", key)).fetchone()
        if old:
            if old[0] != fp:
                raise ValueError("payload mismatch")
            return old[1]
        row = c.execute("SELECT total,status,sealed FROM invoice WHERE id=?", (inv,)).fetchone()
        paid = c.execute("SELECT coalesce(sum(amount),0) FROM receipt WHERE invoice=?", (inv,)).fetchone()[0]
        if not row or not row[2] or row[1] in ("CANCELLED", "PAID") or amount > row[0]-paid:
            raise ValueError("ineligible payment")
        hook("after_validation")
        c.execute("INSERT INTO receipt VALUES(?,?,?,?,?,?)", (ref, ref, inv, amount, prior.STAMP, "SYN-CASH"))
        hook("after_receipt")
        c.execute("UPDATE invoice SET status=? WHERE id=?", ("PAID" if paid+amount == row[0] else "PARTIALLY_PAID", inv))
        c.execute("INSERT INTO audit VALUES(?,?,?,?,?,?,?)", (ref+"-audit", "SYN-ACTOR", "PAY", inv, "SUCCESS", prior.STAMP, "{}"))
        hook("after_audit")
        c.execute("INSERT INTO payment_request VALUES(?,?,?,?,?)", ("SYN-ACTOR", "PAY", key, fp, ref))
        hook("before_commit")
    hook("after_commit")
    return ref


def pay(inv, amount, key, ref):
    with closing(connect()) as c:
        return payment(c, inv, amount, key, ref)


def error_info(e):
    return {"message": str(e), "code": getattr(e, "sqlite_errorcode", None),
            "name": getattr(e, "sqlite_errorname", None)}


def money_decimal(s):
    # Strict decimal INR input. More than two decimals requires an explicit policy.
    import re
    if not isinstance(s, str) or not re.fullmatch(r"(0|[1-9][0-9]*)(\.[0-9]{1,2})?", s):
        raise ValueError("invalid decimal")
    whole, _, fraction = s.partition(".")
    return prior.amount(int(whole)*100 + int((fraction+"00")[:2]))


class Edge(unittest.TestCase):
    def test_payment_replay(self):
        inv = fixture("replay")
        first = pay(inv, 4000, "replay-key", "replay-ref")
        before = snapshot(inv)
        self.assertEqual(first, "replay-ref")
        self.assertEqual(pay(inv, 4000, "replay-key", "replay-ref"), first)
        self.assertEqual(snapshot(inv), before)
        self.assertEqual(before["invoice"], (10000, "PARTIALLY_PAID"))
        self.assertEqual(before["outstanding"], 6000)
        self.assertEqual(before["receipts"], [("replay-ref", 4000)])
        self.assertEqual(len(before["requests"]), 1)
        self.assertEqual(before["audit"].count(("PAY",)), 1)
        with self.assertRaisesRegex(ValueError, "payload mismatch"):
            pay(inv, 4001, "replay-key", "replay-ref")
        self.assertEqual(snapshot(inv), before)
        pay(inv, 6000, "separate-key", "separate-ref")
        final = snapshot(inv)
        self.assertEqual(final["invoice"], (10000, "PAID"))
        self.assertEqual(final["outstanding"], 0)
        self.assertEqual(len(final["receipts"]), 2)
        record("payment_replay", first=before, final=final)

    def test_rollback_and_lost_response(self):
        inv = fixture("rollback")
        before = snapshot(inv)
        def fail(stage):
            if stage == "before_commit":
                raise RuntimeError("injected")
        with closing(connect()) as c:
            with self.assertRaisesRegex(RuntimeError, "injected"):
                payment(c, inv, 1000, "rollback-key", "rollback-ref", fail)
        self.assertEqual(snapshot(inv), before)
        pay(inv, 1000, "rollback-key", "rollback-ref")  # discard response
        committed = snapshot(inv)
        with closing(connect()) as c:
            result = c.execute("SELECT receipt FROM payment_request WHERE actor='SYN-ACTOR' AND operation='PAY' AND key='rollback-key'").fetchone()
        self.assertEqual(result, ("rollback-ref",))
        self.assertEqual(pay(inv, 1000, "rollback-key", "rollback-ref"), result[0])
        self.assertEqual(snapshot(inv), committed)
        self.assertEqual(committed["outstanding"], 9000)
        record("rollback_and_lost_response", initial=before, committed=committed)

    def race(self, mode, duplicate):
        inv = fixture("race-"+mode+("-dup" if duplicate else "-over"))
        with closing(connect()) as c:
            self.assertEqual(c.execute("PRAGMA journal_mode="+mode).fetchone()[0], mode.lower())
        barrier = threading.Barrier(2)
        def run(i):
            with closing(connect(3)) as c:
                barrier.wait(timeout=5)
                try:
                    return ("ok", payment(c, inv, 8000, inv+"-key"+("0" if duplicate else str(i)),
                                           inv+"-ref"+("0" if duplicate else str(i))))
                except (ValueError, sqlite3.Error) as e:
                    return ("rejected", error_info(e))
        with ThreadPoolExecutor(2) as pool:
            results = list(pool.map(run, range(2)))
        final = snapshot(inv)
        self.assertEqual(len(final["receipts"]), 1, results)
        self.assertEqual(final["receipts"][0][1], 8000)
        self.assertEqual(final["outstanding"], 2000)
        self.assertEqual(final["invoice"][1], "PARTIALLY_PAID")
        self.assertEqual(len(final["requests"]), 1)
        self.assertEqual(final["audit"].count(("PAY",)), 1)
        self.assertEqual(sum(r[0] == "ok" for r in results), 2 if duplicate else 1)
        if duplicate:
            self.assertEqual(results[0][1], results[1][1])
        record("race", mode=mode, duplicate=duplicate, outcomes=results, final=final)

    def test_delete_races(self):
        self.race("DELETE", True)
        self.race("DELETE", False)

    def test_wal_races(self):
        self.race("WAL", True)
        self.race("WAL", False)

    def test_cancel_payment_ordering(self):
        for mode in ("DELETE", "WAL"):
            for first in ("pay", "cancel"):
                inv = fixture("ordered-"+mode+"-"+first)
                with closing(connect()) as a:
                    a.execute("PRAGMA journal_mode="+mode)
                    a.execute("BEGIN IMMEDIATE")
                    if first == "cancel":
                        a.execute("UPDATE invoice SET status='CANCELLED' WHERE id=?", (inv,))
                        prior.audit(a, inv, "CANCEL")
                    else:
                        a.execute("INSERT INTO receipt VALUES(?,?,?,?,?,?)", (inv,inv,inv,10000,prior.STAMP,"SYN-CASH"))
                        a.execute("UPDATE invoice SET status='PAID' WHERE id=?", (inv,))
                        prior.audit(a, inv, "PAY-ORDERED")
                    started = threading.Event()
                    def competitor():
                        with closing(connect(3)) as b:
                            started.set()
                            try:
                                if first == "cancel":
                                    payment(b, inv, 10000, inv+"-key", inv+"-ref")
                                else:
                                    prior.cancel(b, inv)
                                return "unexpected success"
                            except ValueError as e:
                                return str(e)
                    with ThreadPoolExecutor(1) as pool:
                        f = pool.submit(competitor)
                        self.assertTrue(started.wait(5))
                        a.execute("COMMIT")
                        outcome = f.result(timeout=5)
                final = snapshot(inv)
                self.assertIn("ineligible", outcome)
                self.assertEqual(final["invoice"][1], "CANCELLED" if first == "cancel" else "PAID")
                self.assertEqual(len(final["receipts"]), 0 if first == "cancel" else 1)
                self.assertEqual(final["outstanding"], 10000 if first == "cancel" else 0)
                record("ordered_race", mode=mode, first=first, outcome=outcome, final=final)

    def test_forced_timeout(self):
        for mode in ("DELETE", "WAL"):
            inv = fixture("timeout-"+mode)
            before = snapshot(inv)
            with closing(connect()) as a, closing(connect(.12)) as b:
                a.execute("PRAGMA journal_mode="+mode)
                a.execute("BEGIN IMMEDIATE")
                start = time.monotonic()
                with self.assertRaises(sqlite3.OperationalError) as caught:
                    payment(b, inv, 1000, inv+"-key", inv+"-ref")
                elapsed = time.monotonic()-start
                self.assertEqual(caught.exception.sqlite_errorcode, sqlite3.SQLITE_BUSY)
                self.assertFalse(b.in_transaction)
                self.assertEqual(snapshot(inv), before)
                a.execute("ROLLBACK")
                payment(b, inv, 1000, inv+"-key", inv+"-ref")
            final = snapshot(inv)
            self.assertEqual(final["outstanding"], 9000)
            self.assertEqual(len(final["receipts"]), 1)
            record("forced_timeout", mode=mode, error=error_info(caught.exception),
                   seconds=round(elapsed, 3), retries=1, final=final)

    def test_wal_upgrade(self):
        with closing(connect()) as a, closing(connect()) as b:
            self.assertEqual(a.execute("PRAGMA journal_mode=WAL").fetchone()[0], "wal")
            a.execute("BEGIN")
            old = a.execute("SELECT value FROM contention_probe WHERE id=1").fetchone()[0]
            b.execute("BEGIN IMMEDIATE")
            b.execute("UPDATE contention_probe SET value=value+1 WHERE id=1")
            b.execute("COMMIT")
            with self.assertRaises(sqlite3.OperationalError) as caught:
                a.execute("UPDATE contention_probe SET value=value+1 WHERE id=1")
            self.assertEqual(caught.exception.sqlite_errorcode, sqlite3.SQLITE_BUSY_SNAPSHOT)
            self.assertTrue(a.in_transaction)
            a.execute("ROLLBACK")
            a.execute("BEGIN IMMEDIATE")
            a.execute("UPDATE contention_probe SET value=value+1 WHERE id=1")
            a.execute("COMMIT")
            self.assertEqual(a.execute("SELECT value FROM contention_probe WHERE id=1").fetchone()[0], old+2)
            record("wal_upgrade", error=error_info(caught.exception), final=old+2, retries=1)

    def test_concurrent_issuance(self):
        for mode in ("DELETE", "WAL"):
            tag = "issue-race-"+mode
            with closing(connect()) as c:
                c.execute("PRAGMA journal_mode="+mode)
                prior.seed(c, tag)
            barrier = threading.Barrier(2)
            def run(_):
                with closing(connect(3)) as c:
                    barrier.wait(timeout=5)
                    try:
                        return ("ok", prior.issue(c, tag))
                    except sqlite3.IntegrityError as e:
                        return ("rejected", error_info(e))
            with ThreadPoolExecutor(2) as pool:
                outcomes = list(pool.map(run, range(2)))
            self.assertEqual(sum(x[0] == "ok" for x in outcomes), 1)
            final = snapshot(tag)
            self.assertEqual(final["invoice"], (10000, "PENDING"))
            self.assertEqual(final["audit"], [("ISSUE",)])
            record("concurrent_issuance", mode=mode, outcomes=outcomes, final=final)

    def test_crash_recovery(self):
        for mode in ("DELETE", "WAL"):
            for stage in ("before_begin", "after_begin", "after_validation", "after_receipt",
                          "after_audit", "before_commit", "after_commit"):
                inv = fixture("crash-"+mode+"-"+stage)
                with closing(connect()) as c:
                    c.execute("PRAGMA journal_mode="+mode)
                before = snapshot(inv)
                guarded()
                proc = subprocess.Popen([sys.executable, str(Path(__file__).resolve()), "--child",
                                         str(WORK), str(DB), inv, stage],
                                        stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
                lines = queue.Queue()
                def read_ready():
                    lines.put(proc.stdout.readline())
                reader = threading.Thread(target=read_ready, daemon=True)
                reader.start()
                try:
                    ready = lines.get(timeout=15).strip()
                    self.assertEqual(ready, "READY "+stage)
                finally:
                    proc.kill()
                    _, stderr = proc.communicate(timeout=10)
                with closing(connect()) as c:
                    self.assertEqual(c.execute("PRAGMA integrity_check").fetchone(), ("ok",))
                    self.assertEqual(c.execute("PRAGMA foreign_key_check").fetchall(), [])
                final = snapshot(inv)
                if stage == "after_commit":
                    self.assertEqual(final["outstanding"], 6000)
                    self.assertEqual(len(final["receipts"]), 1)
                    self.assertEqual(len(final["requests"]), 1)
                    self.assertEqual(final["audit"].count(("PAY",)), 1)
                    self.assertEqual(pay(inv, 4000, inv+"-key", inv+"-ref"), inv+"-ref")
                    self.assertEqual(snapshot(inv), final)
                else:
                    self.assertEqual(final, before, stderr)
                record("process_termination", mode=mode, stage=stage, initial=before,
                       final=final, exit_code=proc.returncode, stderr=stderr)

    def test_exact_money(self):
        for n in (0, 1, 100, 12345678, 2**53-1, 2**53, 2**53+1, MAX):
            self.assertEqual(prior.parse_wire(json.loads(json.dumps(prior.wire(n)))), n)
            self.assertEqual(money_decimal(prior.rupees(n)), n)
            self.assertEqual(prior.add(n, 0), n)
        for value in ("1.001", "-1", "01", "1e3", "NaN", "", "1.", " 1"):
            with self.assertRaises(ValueError):
                money_decimal(value)
        self.assertEqual(money_decimal("1.01"), 101)
        self.assertEqual(prior.multiply(123, 3), 369)
        for fn in (lambda: prior.amount(-1), lambda: prior.amount(MAX+1),
                   lambda: prior.add(MAX, 1), lambda: prior.multiply(MAX, 2)):
            with self.assertRaises(ValueError):
                fn()
        stream = io.StringIO(newline="")
        csv.writer(stream).writerow(['Synthetic, "fee"\nline', str(MAX), "INR"])
        stream.seek(0)
        self.assertEqual(next(csv.reader(stream)), ['Synthetic, "fee"\nline', str(MAX), "INR"])
        record("exact_money", maximum=str(MAX), formatted=prior.rupees(MAX), boundaries="passed")


def child(args):
    global WORK, DB
    WORK, DB = Path(args[0]), Path(args[1])
    inv, stage = args[2:]
    def pause(s):
        if s == stage:
            print("READY "+s, flush=True)
            time.sleep(60)
            raise RuntimeError("Parent did not terminate child")
    with closing(connect()) as c:
        payment(c, inv, 4000, inv+"-key", inv+"-ref", pause)


PRISMA_SCHEMA = """
generator client {
  provider = "prisma-client-js"
  output = "./generated"
}
datasource db {
  provider = "sqlite"
  url = env("G557_DATABASE_URL")
}
model Probe {
  id String @id
  amount BigInt
  @@map("prisma_probe")
}
model Invoice {
  id String @id
  number String @unique
  student String
  structure String
  total BigInt
  due String
  status String
  version BigInt?
  issued String?
  sealed String?
  billing String?
  lines Line[]
  @@map("invoice")
}
model Line {
  id String @id
  invoice String
  source String?
  name String
  description String?
  qty BigInt
  unit BigInt
  total BigInt
  position BigInt
  parent Invoice @relation(fields: [invoice], references: [id])
  @@map("line")
}
model Audit {
  id String @id
  actor String
  operation String
  entity String
  outcome String
  stamp String
  metadata String
  @@map("audit")
}
"""

PRISMA_TEST = r"""
const assert = require('node:assert/strict');
const path = require('node:path');
const { PrismaClient, Prisma } = require('./generated');
const db = new PrismaClient();
const log = [];
async function main() {
  const actual = await db.$queryRawUnsafe('PRAGMA database_list');
  assert.equal(path.resolve(actual[0].file), path.resolve(process.env.G557_EXPECTED_PATH));
  const fk = await db.$queryRawUnsafe('PRAGMA foreign_keys');
  assert.equal(Number(fk[0].foreign_keys), 1);
  log.push({version: Prisma.prismaVersion, database: actual[0].file, foreignKeys: 1});
  for (const n of [0n, 1n, 9007199254740993n, 9223372036854775807n]) {
    await db.probe.create({data: {id: n.toString(), amount: n}});
    const row = await db.probe.findUniqueOrThrow({where:{id:n.toString()}});
    assert.equal(row.amount, n);
  }
  await assert.rejects(() => db.probe.create({data:{id:'overflow',amount:9223372036854775808n}}));
  assert.equal(await db.probe.findUnique({where:{id:'overflow'}}), null);
  assert.throws(() => JSON.stringify({amount:1n}), TypeError);
  assert.equal(JSON.parse(JSON.stringify({currency:'INR',amountPaise:9223372036854775807n.toString()})).amountPaise, '9223372036854775807');
  await assert.rejects(() => db.$transaction(async tx => {
    await tx.probe.create({data:{id:'rollback',amount:1n}});
    throw Error('injected rollback');
  }));
  assert.equal(await db.probe.findUnique({where:{id:'rollback'}}), null);
  const original = await db.invoice.findUniqueOrThrow({where:{id:'replay'}});
  await assert.rejects(() => db.invoice.update({where:{id:'replay'},data:{total:1n}}));
  await assert.rejects(() => db.line.create({data:{id:'prisma-extra',invoice:'replay',name:'Synthetic',qty:1n,unit:1n,total:1n,position:1n}}));
  await assert.rejects(() => db.invoice.delete({where:{id:'replay'}}));
  assert.equal((await db.invoice.findUniqueOrThrow({where:{id:'replay'}})).total, original.total);
  await assert.rejects(() => db.line.create({data:{id:'prisma-orphan',invoice:'absent',name:'Synthetic',qty:1n,unit:1n,total:1n,position:1n}}));
  async function issue(tx, fail) {
    await tx.invoice.create({data:{id:'prisma-issue',number:'SYN-prisma-issue',
      student:'prisma-issue',structure:'prisma-issue',total:100n,due:'2026-12-31',
      status:'PENDING',version:1n,issued:'2026-01-01',billing:'SYNTHETIC'}});
    await tx.line.create({data:{id:'prisma-line',invoice:'prisma-issue',
      name:'Synthetic',qty:1n,unit:100n,total:100n,position:0n}});
    await tx.invoice.update({where:{id:'prisma-issue'},data:{sealed:'2026-01-01'}});
    await tx.audit.create({data:{id:'prisma-audit',actor:'SYN-ACTOR',operation:'ISSUE',
      entity:'prisma-issue',outcome:'SUCCESS',stamp:'2026-01-01',metadata:'{}'}});
    if (fail) throw Error('injected after seal and audit');
  }
  await assert.rejects(() => db.$transaction(tx => issue(tx,true)));
  assert.equal(await db.invoice.findUnique({where:{id:'prisma-issue'}}), null);
  assert.equal(await db.line.findUnique({where:{id:'prisma-line'}}), null);
  assert.equal(await db.audit.findUnique({where:{id:'prisma-audit'}}), null);
  await db.$transaction(tx => issue(tx,false));
  assert.equal((await db.invoice.findUniqueOrThrow({where:{id:'prisma-issue'}})).sealed,'2026-01-01');
  assert.equal(await db.audit.count({where:{entity:'prisma-issue'}}),1);
  const second = new PrismaClient();
  try {
    const outcomes = await Promise.allSettled([db,second].map(client =>
      client.probe.create({data:{id:'concurrent',amount:1n}})));
    assert.equal(outcomes.filter(x=>x.status==='fulfilled').length,1);
    assert.equal(await db.probe.count({where:{id:'concurrent'}}),1);
    log.push({concurrent:outcomes.map(x=>x.status==='fulfilled'?'committed':x.reason.code)});
  } finally { await second.$disconnect(); }
  await db.$disconnect();
  const reopened = new PrismaClient();
  try {
    assert.equal((await reopened.probe.findUniqueOrThrow({where:{id:'9223372036854775807'}})).amount,9223372036854775807n);
  } finally { await reopened.$disconnect(); }
  console.log(JSON.stringify({result:'PASS',log}));
}
main().catch(async e => { console.error(e); await db.$disconnect(); process.exitCode=1; });
"""


def prisma_test():
    p = guarded()
    schema = WORK / "schema.prisma"
    schema.write_text(PRISMA_SCHEMA, encoding="utf-8")
    (WORK / "prisma-test.cjs").write_text(PRISMA_TEST, encoding="utf-8")
    env = os.environ.copy()
    env.update(G557_DATABASE_URL=p.as_uri().replace("file:///", "file:"), G557_EXPECTED_PATH=str(p),
               PRISMA_GENERATE_SKIP_AUTOINSTALL="1", NODE_PATH=str(ROOT / "node_modules"))
    # Resolve the already-installed client from the temporary schema directory.
    # The generator output remains an explicit path under WORK.
    if os.name == "nt":
        link = subprocess.run(["cmd", "/c", "mklink", "/J", str(WORK / "node_modules"),
                               str(ROOT / "node_modules")], capture_output=True, encoding="utf-8", errors="replace")
        if link.returncode:
            raise RuntimeError("Temporary dependency junction failed: "+link.stderr)
    else:
        (WORK / "node_modules").symlink_to(ROOT / "node_modules", target_is_directory=True)
    cli = ROOT / "node_modules/prisma/build/index.js"
    gen = subprocess.run(["node", str(cli), "generate", "--schema", str(schema)], cwd=WORK,
                         env=env, capture_output=True, encoding="utf-8", errors="replace", timeout=120)
    record("prisma_generate", exit=gen.returncode, stdout=gen.stdout, stderr=gen.stderr)
    if gen.returncode:
        raise RuntimeError("Prisma generation failed: "+gen.stderr+gen.stdout)
    guarded()
    run = subprocess.run(["node", str(WORK / "prisma-test.cjs")], cwd=WORK, env=env,
                         capture_output=True, encoding="utf-8", errors="replace", timeout=120)
    record("prisma_test", exit=run.returncode, stdout=run.stdout, stderr=run.stderr)
    if run.returncode:
        raise RuntimeError("Prisma test failed: "+run.stderr+run.stdout)


def main():
    global WORK, DB
    parser = argparse.ArgumentParser()
    parser.add_argument("--child", nargs=4)
    args = parser.parse_args()
    if args.child:
        child(args.child)
        return
    if TEMP.is_relative_to(ROOT) or ROOT.is_relative_to(TEMP):
        raise RuntimeError("Temporary root overlaps repository")
    WORK = Path(tempfile.mkdtemp(prefix="campusos-g5557-sqlite-")).resolve()
    DB = WORK / "prototype.db"
    fd = os.open(DB, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    os.close(fd)
    with closing(connect()) as c:
        c.executescript(prior.SCHEMA + EXTRA)
        prior.seed(c, "prisma-issue")
        print("DATABASE", DB, "SQLITE", sqlite3.sqlite_version, flush=True)
        print("INITIAL", {"journal": c.execute("PRAGMA journal_mode").fetchone()[0],
                          "foreign_keys": c.execute("PRAGMA foreign_keys").fetchone()[0]}, flush=True)
    result = unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(Edge))
    prisma_ok = False
    try:
        prisma_test()
        prisma_ok = True
    except (RuntimeError, OSError, subprocess.SubprocessError) as e:
        print("PRISMA FAILED", ascii(str(e)), flush=True)
        record("prisma_failure", error=str(e))
    with closing(connect()) as c:
        integrity = c.execute("PRAGMA integrity_check").fetchall()
        fk = c.execute("PRAGMA foreign_key_check").fetchall()
        print("FINAL", json.dumps({"integrity": integrity, "foreign_keys": fk,
              "counts": {t: c.execute("SELECT count(*) FROM "+t).fetchone()[0]
                         for t in ("invoice", "line", "receipt", "audit", "payment_request")}}), flush=True)
    (WORK / "evidence.json").write_text(json.dumps(EVIDENCE, indent=2), encoding="utf-8")
    print("EVIDENCE", WORK / "evidence.json", flush=True)
    sys.exit(not (result.wasSuccessful() and prisma_ok and integrity == [("ok",)] and not fk))


if __name__ == "__main__":
    main()
