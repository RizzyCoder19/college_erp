"""Standalone synthetic Prisma payment tests. Run from the repository root."""
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
TEMP = Path(tempfile.gettempdir()).resolve()
PROTECTED = [ROOT / "prisma" / x for x in (
    "dev.db", "isolated_dev.db", "isolated_test.db",
    "g4_1_academic_disposable.db", "g4_8_integration_runtime.db")]


def sha(p):
    h = hashlib.sha256()
    with p.open("rb") as f:
        for chunk in iter(lambda: f.read(1024*1024), b""):
            h.update(chunk)
    return h.hexdigest()


def fingerprints():
    paths = PROTECTED + [ROOT / "prisma/schema.prisma", ROOT / "package.json",
                         ROOT / "package-lock.json"] + list(ROOT.glob(".env*"))
    paths += [p for directory in ("src", "prisma/migrations", "node_modules/.prisma/client")
              for p in (ROOT / directory).rglob("*") if p.is_file()]
    return {str(p.relative_to(ROOT)): sha(p) for p in sorted(paths)}


def guard(work, db):
    if (work.parent != TEMP or not work.name.startswith("campusos-g5558-prisma-")
            or work.is_relative_to(ROOT) or ROOT.is_relative_to(work)
            or db != work / "synthetic.db"):
        raise RuntimeError("Invalid disposable location")
    for p in (work, db):
        if p.resolve(strict=True) != p or p.is_symlink() or getattr(p.lstat(), "st_file_attributes", 0) & 0x400:
            raise RuntimeError("Unexpected link")
    if db.stat().st_nlink != 1 or any(p.exists() and os.path.samefile(p, db) for p in PROTECTED):
        raise RuntimeError("Unexpected database identity")
    return db


def connection(work, db):
    guard(work, db)
    c = sqlite3.connect(db.as_uri()+"?mode=rw", uri=True, isolation_level=None, timeout=1)
    c.execute("PRAGMA foreign_keys=ON")
    if c.execute("PRAGMA foreign_keys").fetchone() != (1,) or Path(c.execute("PRAGMA database_list").fetchone()[2]).resolve() != db:
        c.close()
        raise RuntimeError("Unexpected SQLite connection")
    return c


SCHEMA = """
generator client {
  provider = "prisma-client-js"
  output = "./generated"
}
datasource db {
  provider = "sqlite"
  url = env("G558_DATABASE_URL")
}
model Student {
  id String @id
  invoices Invoice[]
}
model Structure {
  id String @id
  invoices Invoice[]
}
model Invoice {
  id String @id
  studentId String
  structureId String
  total BigInt
  status String
  version Int @default(0)
  student Student @relation(fields:[studentId],references:[id],onDelete:Restrict)
  structure Structure @relation(fields:[structureId],references:[id],onDelete:Restrict)
  receipts Receipt[]
  audits Audit[]
  @@unique([studentId,structureId])
}
model Receipt {
  id String @id
  invoiceId String
  amount BigInt
  invoice Invoice @relation(fields:[invoiceId],references:[id],onDelete:Restrict)
  request PaymentRequest?
}
model PaymentRequest {
  actor String
  operation String
  key String
  fingerprint String
  receiptId String @unique
  receipt Receipt @relation(fields:[receiptId],references:[id],onDelete:Restrict)
  @@id([actor,operation,key])
}
model Audit {
  id String @id
  invoiceId String
  receiptId String?
  operation String
  invoice Invoice @relation(fields:[invoiceId],references:[id],onDelete:Restrict)
}
"""

DDL = """
CREATE TABLE Student(id TEXT PRIMARY KEY NOT NULL);
CREATE TABLE Structure(id TEXT PRIMARY KEY NOT NULL);
CREATE TABLE Invoice(id TEXT PRIMARY KEY NOT NULL,studentId TEXT NOT NULL REFERENCES Student(id) ON DELETE RESTRICT,
 structureId TEXT NOT NULL REFERENCES Structure(id) ON DELETE RESTRICT,
 total BIGINT NOT NULL CHECK(typeof(total)='integer' AND total>0),
 status TEXT NOT NULL CHECK(status IN ('PENDING','PARTIALLY_PAID','PAID','CANCELLED')),
 version INTEGER NOT NULL DEFAULT 0, UNIQUE(studentId,structureId));
CREATE TABLE Receipt(id TEXT PRIMARY KEY NOT NULL,invoiceId TEXT NOT NULL REFERENCES Invoice(id) ON DELETE RESTRICT,
 amount BIGINT NOT NULL CHECK(typeof(amount)='integer' AND amount>0));
CREATE TABLE PaymentRequest(actor TEXT NOT NULL,operation TEXT NOT NULL,key TEXT NOT NULL,
 fingerprint TEXT NOT NULL,receiptId TEXT NOT NULL UNIQUE REFERENCES Receipt(id) ON DELETE RESTRICT,
 PRIMARY KEY(actor,operation,key));
CREATE TABLE Audit(id TEXT PRIMARY KEY NOT NULL,invoiceId TEXT NOT NULL REFERENCES Invoice(id) ON DELETE RESTRICT,
 receiptId TEXT,operation TEXT NOT NULL);
"""

JS = r"""
const {PrismaClient,Prisma} = require('./generated');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const clients = Array.from({length:3},()=>new PrismaClient());
const db = clients[0];
const results = [], retries = [], errors = [];
let seq=0;
const id = () => 'SYN-'+(++seq);
const fingerprint = p => crypto.createHash('sha256').update(JSON.stringify(
  [p.invoice,p.amount.toString()])).digest('hex');
function classify(e) {
  return {code:e.code||null, message:String(e.message).slice(-500),
    meta:e.meta||null, type:e.constructor.name};
}
class Rejection extends Error {}
async function lookup(client,p) {
  const r=await client.paymentRequest.findUnique({where:{actor_operation_key:{
    actor:'SYN-ACTOR',operation:'PAY',key:p.key}}});
  if (!r) return null;
  if(r.fingerprint!==fingerprint(p)) throw new Rejection('payload mismatch');
  return r.receiptId;
}
async function pay(client,p,fail=false) {
  if(typeof p.amount!=='bigint'||p.amount<=0n||p.amount>9223372036854775807n)
    throw new Rejection('invalid amount');
  return client.$transaction(async tx=>{
    const old=await lookup(tx,p);
    if(old) return old;
    // Acquire a write lock before reading the balance. The version change rolls back on rejection.
    const claim=await tx.invoice.updateMany({where:{id:p.invoice,status:{in:['PENDING','PARTIALLY_PAID']}},
      data:{version:{increment:1}}});
    if(claim.count!==1) throw new Rejection('ineligible invoice');
    const inv=await tx.invoice.findUniqueOrThrow({where:{id:p.invoice}});
    const sum=await tx.receipt.aggregate({where:{invoiceId:p.invoice},_sum:{amount:true}});
    const paid=sum._sum.amount||0n;
    if(p.amount>inv.total-paid) throw new Rejection('overpayment');
    const rid=id();
    await tx.receipt.create({data:{id:rid,invoiceId:p.invoice,amount:p.amount}});
    await tx.invoice.update({where:{id:p.invoice},data:{status:paid+p.amount===inv.total?'PAID':'PARTIALLY_PAID'}});
    await tx.audit.create({data:{id:id(),invoiceId:p.invoice,receiptId:rid,operation:'PAY'}});
    await tx.paymentRequest.create({data:{actor:'SYN-ACTOR',operation:'PAY',key:p.key,
      fingerprint:fingerprint(p),receiptId:rid}});
    if(fail) throw Error('injected before commit');
    return rid;
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable,maxWait:5000,timeout:15000});
}
async function cancel(client,invoice) {
  return client.$transaction(async tx=>{
    const r=await tx.invoice.updateMany({where:{id:invoice,status:'PENDING'},data:{status:'CANCELLED',version:{increment:1}}});
    if(r.count!==1) throw new Rejection('ineligible cancellation');
    await tx.audit.create({data:{id:id(),invoiceId:invoice,operation:'CANCEL'}});
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable,maxWait:5000,timeout:15000});
}
async function fixture() {
  const inv=id(), student=id(), structure=id();
  await db.invoice.create({data:{id:inv,total:10000n,status:'PENDING',
    student:{create:{id:student}},structure:{create:{id:structure}}}});
  return inv;
}
async function state(inv) {
  const row=await db.invoice.findUniqueOrThrow({where:{id:inv},include:{receipts:true,audits:true}});
  const req=await db.paymentRequest.findMany({where:{receipt:{invoiceId:inv}}});
  const paid=row.receipts.reduce((a,r)=>a+r.amount,0n);
  return {status:row.status,total:row.total,paid,remaining:row.total-paid,
    receipts:row.receipts, audit:row.audits,requests:req,version:row.version};
}
function valid(s) {
  assert(s.paid>=0n && s.paid<=s.total);
  assert(s.receipts.every(r=>r.amount>0n));
  assert.equal(s.requests.length,s.receipts.length);
  assert.equal(s.audit.filter(a=>a.operation==='PAY').length,s.receipts.length);
  for(const r of s.receipts) {
    assert.equal(s.audit.filter(a=>a.operation==='PAY'&&a.receiptId===r.id).length,1);
    assert.equal(s.requests.filter(q=>q.receiptId===r.id).length,1);
  }
  if(s.status==='CANCELLED') {
    assert.equal(s.paid,0n);
    assert.equal(s.audit.filter(a=>a.operation==='CANCEL').length,1);
  } else assert.equal(s.status,s.paid===0n?'PENDING':s.paid===s.total?'PAID':'PARTIALLY_PAID');
}
const compact = s=>({status:s.status,paid:s.paid,remaining:s.remaining,receipts:s.receipts.length,
  requests:s.requests.length,audit:s.audit.length});
const make = (invoice,amount,key=id())=>({invoice,amount,key});
async function retry(client,p,{attempts=3,delay=40,onFailure=()=>{}}={}) {
  for(let n=1;n<=attempts;n++) {
    try {const result=await pay(client,p); retries.push({key:p.key,attempt:n,outcome:'success'}); return result;}
    catch(e) {
      const info=classify(e);
      // Check the persisted result before retrying any potentially ambiguous database error.
      if(e instanceof Rejection) {retries.push({key:p.key,attempt:n,outcome:'permanent',error:info}); throw e;}
      const committed=await lookup(db,p);
      if(committed) {retries.push({key:p.key,attempt:n,outcome:'resolved',error:info}); return committed;}
      const transient=['P2034','P1008'].includes(e.code);
      const wait=transient&&n<attempts?delay:0;
      retries.push({key:p.key,attempt:n,outcome:transient?'transient':'unclassified',error:info,delayMs:wait});
      await onFailure(n,e);
      if(!transient||n===attempts) throw e;
      await new Promise(r=>setTimeout(r,wait));
    }
  }
}
function compete(ops) {
  let release;
  const barrier=new Promise(r=>release=r);
  const tasks=ops.map(async op=>{await barrier; return op();});
  release();
  return Promise.allSettled(tasks);
}
function outcomes(rows) {
  return rows.map(r=>r.status==='fulfilled'?{ok:true,result:r.value}:
    {ok:false,error:classify(r.reason),business:r.reason instanceof Rejection});
}
async function test(name,fn) {
  try {
    const list=await db.$queryRawUnsafe('PRAGMA database_list');
    assert.equal(fs.realpathSync(list[0].file),fs.realpathSync(process.env.G558_DB));
    const evidence=await fn(); results.push({name,pass:true,evidence});
  }
  catch(e) {results.push({name,pass:false,error:classify(e)});}
}
async function main() {
  const expected=fs.realpathSync(process.env.G558_DB);
  for(const client of clients) {
    const list=await client.$queryRawUnsafe('PRAGMA database_list');
    const fk=await client.$queryRawUnsafe('PRAGMA foreign_keys');
    assert.equal(fs.realpathSync(list[0].file),expected);
    assert.equal(Number(fk[0].foreign_keys),1);
  }
  const journal=await db.$queryRawUnsafe('PRAGMA journal_mode');
  assert.equal(Object.values(journal[0])[0],process.env.G558_JOURNAL.toLowerCase());
  for(const [name,amounts,status] of [
    ['A1',[10000n],'PAID'],['A2',[4000n],'PARTIALLY_PAID'],
    ['A3',[2000n,3000n,5000n],'PAID']]) await test(name,async()=>{
    const inv=await fixture();
    for(const a of amounts) await pay(db,make(inv,a));
    const s=await state(inv); valid(s); assert.equal(s.status,status);
    assert.equal(s.receipts.length,amounts.length);
    assert.equal(s.paid,amounts.reduce((a,b)=>a+b,0n));
    return compact(s);
  });
  await test('A4',async()=>{
    const inv=await fixture(), before=await state(inv);
    await assert.rejects(()=>pay(db,make(inv,10001n)),Rejection);
    assert.deepEqual(await state(inv),before); return compact(before);
  });
  await test('A5-A6',async()=>{
    const inv=await fixture(); await cancel(db,inv); const before=await state(inv);
    await assert.rejects(()=>pay(db,make(inv,1n)),Rejection);
    assert.deepEqual(await state(inv),before); valid(before); return compact(before);
  });
  for(const [name,amounts,existing] of [
    ['B1',[10000n,10000n],0n],['B2',[7000n,7000n],0n],
    ['B3',[4000n,4000n,4000n],0n],['B4',[4000n,4000n],4000n]]) {
    for(let iteration=0;iteration<20;iteration++) await test(name+'-'+iteration,async()=>{
      const inv=await fixture();
      if(existing) await pay(db,make(inv,existing));
      const requests=amounts.map(a=>make(inv,a));
      const rows=await compete(requests.map((p,i)=>()=>retry(clients[i],p)));
      const s=await state(inv); valid(s);
      const accepted=rows.filter(r=>r.status==='fulfilled').length;
      assert.equal(s.receipts.length,accepted+(existing?1:0));
      assert.equal(accepted,name==='B3'?2:1);
      for(const r of rows) if(r.status==='rejected') assert(r.reason instanceof Rejection);
      return {outcomes:outcomes(rows),...compact(s)};
    });
  }
  await test('C1-C3-C5',async()=>{
    const inv=await fixture(), p=make(inv,4000n), first=await pay(db,p);
    const before=await state(inv); assert.equal(await pay(db,p),first);
    assert.deepEqual(await state(inv),before);
    await assert.rejects(()=>pay(db,{...p,amount:4001n}),Rejection);
    await assert.rejects(()=>pay(db,{...p,invoice:'SYN-other'}),Rejection);
    assert.deepEqual(await state(inv),before);
    await pay(db,make(inv,6000n)); const s=await state(inv); valid(s);
    assert.equal(s.status,'PAID'); assert.equal(s.receipts.length,2); return compact(s);
  });
  for(let i=0;i<20;i++) await test('C4-'+i,async()=>{
    const inv=await fixture(), p=make(inv,4000n);
    const rows=await compete(clients.map(c=>()=>retry(c,p)));
    assert(rows.every(r=>r.status==='fulfilled'));
    assert.equal(new Set(rows.map(r=>r.value)).size,1);
    const s=await state(inv); valid(s); assert.equal(s.receipts.length,1);
    return {outcomes:outcomes(rows),...compact(s)};
  });
  await test('C6-C7',async()=>{
    const inv=await fixture(), p=make(inv,1000n), before=await state(inv);
    await assert.rejects(()=>pay(db,p,true),/injected/);
    assert.deepEqual(await state(inv),before);
    await pay(db,p); // Deliberately discard the successful response.
    const recovered=await lookup(clients[1],p), s=await state(inv);
    assert.equal(recovered,s.receipts[0].id); assert.equal(await pay(clients[2],p),recovered);
    assert.deepEqual(await state(inv),s); valid(s); return compact(s);
  });
  for(const first of ['pay','cancel','race']) for(let i=0;i<10;i++) await test('D-'+first+'-'+i,async()=>{
    const inv=await fixture(), p=make(inv,10000n);
    let rows;
    if(first==='race') rows=await compete([()=>retry(clients[1],p),()=>cancel(clients[2],inv)]);
    else if(first==='pay') {
      await pay(clients[1],p);
      rows=await Promise.allSettled([cancel(clients[2],inv)]);
    } else {
      await cancel(clients[2],inv);
      rows=await Promise.allSettled([pay(clients[1],p)]);
    }
    const s=await state(inv); valid(s);
    assert(['PAID','CANCELLED'].includes(s.status));
    assert.equal(rows.filter(r=>r.status==='rejected').length,1);
    for(const r of rows) if(r.status==='rejected') assert(r.reason instanceof Rejection);
    return {outcomes:outcomes(rows),...compact(s)};
  });
  await extraTests();
  const invoices=await db.invoice.findMany({include:{receipts:true,audits:true}});
  let demand=0n,paid=0n;
  for(const inv of invoices) {const s=await state(inv.id); valid(s); demand+=s.total; paid+=s.paid;}
  const checks=await db.$queryRawUnsafe('PRAGMA integrity_check');
  const fk=await db.$queryRawUnsafe('PRAGMA foreign_key_check');
  assert.equal(Object.values(checks[0])[0],'ok'); assert.equal(fk.length,0);
  const report={version:Prisma.prismaVersion, database:expected, journal, tests:results,retries,errors,
    final:{invoices:invoices.length,demand,paid,outstanding:demand-paid,
      receipts:await db.receipt.count(),requests:await db.paymentRequest.count(),audit:await db.audit.count(),
      integrity:checks,foreignKeys:fk}};
  fs.writeFileSync(path.join(path.dirname(expected),'evidence.json'),JSON.stringify(report,(_,v)=>typeof v==='bigint'?v.toString():v,2));
  console.log(JSON.stringify({tests:results.length,passed:results.filter(r=>r.pass).length,
    failed:results.filter(r=>!r.pass).map(r=>r.name),final:report.final},(_,v)=>typeof v==='bigint'?v.toString():v));
  if(results.some(r=>!r.pass)) process.exitCode=1;
}
async function extraTests() {}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>Promise.all(clients.map(c=>c.$disconnect())));
"""

LOCK = r"""
const {DatabaseSync}=require('node:sqlite');
const db=new DatabaseSync(process.argv[1]);
db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=1000; BEGIN IMMEDIATE');
process.stdout.write('READY\\n');
process.stdin.once('data',()=>{db.exec('ROLLBACK');db.close();process.exit(0);});
"""

EXTRA_JS = r"""
async function holdLock() {
  const child=spawn(process.execPath,['-e',LOCK_SOURCE,fs.realpathSync(process.env.G558_DB)],{stdio:['pipe','pipe','pipe']});
  let output='';
  await new Promise((resolve,reject)=>{
    child.stdout.on('data',b=>{output+=b; if(output.includes('READY')) resolve();});
    child.once('exit',code=>reject(Error('lock holder exited '+code)));
    child.once('error',reject);
  });
  return async()=>{
    const done=once(child,'exit'); child.stdin.end('release');
    const [code]=await done; assert.equal(code,0);
  };
}
async function extraTests() {
  await test('E1-E5 lock timeout then fresh retry',async()=>{
    const inv=await fixture(), p=make(inv,1000n), before=await state(inv);
    const release=await holdLock(); let released=false;
    try {
      const result=await retry(clients[1],p,{attempts:2,delay:40,onFailure:async(n,e)=>{
        if(!released){assert.deepEqual(await state(inv),before);await release();released=true;}
      }});
      const s=await state(inv);valid(s);assert.equal(s.receipts.length,1);
      assert.equal(s.receipts[0].id,result);return compact(s);
    } finally {if(!released) await release();}
  });
  await test('E6-E7 bounded retry exhaustion',async()=>{
    const inv=await fixture(), p=make(inv,1000n), before=await state(inv);
    const release=await holdLock();
    try {
      const start=retries.length;
      await assert.rejects(()=>retry(clients[1],p,{attempts:2,delay:40}));
      const attempts=retries.slice(start);
      assert.equal(attempts.length,2); assert(attempts.every(x=>x.outcome==='transient'));
      assert.deepEqual(await state(inv),before);
      return {attempts:attempts.length,...compact(before)};
    } finally {await release();}
  });
  await test('E8 committed replay and permanent rejection',async()=>{
    const inv=await fixture(), p=make(inv,1000n);
    const rid=await retry(db,p), before=await state(inv);
    assert.equal(await retry(clients[1],p),rid);
    const start=retries.length;
    await assert.rejects(()=>retry(clients[1],{...p,amount:2000n}),Rejection);
    assert.equal(retries.length,start+1);
    assert.deepEqual(await state(inv),before);return compact(before);
  });
}
"""


def build(work, db):
    guard(work, db)
    (work / "schema.prisma").write_text(SCHEMA, encoding="utf-8")
    (work / "schema.sql").write_text(DDL, encoding="utf-8")
    (work / "test.cjs").write_text("const LOCK_SOURCE="+json.dumps(LOCK)+";\n"+JS.replace(
        "async function extraTests() {}", EXTRA_JS), encoding="utf-8")
    env = os.environ.copy()
    url = db.as_uri().replace("file:///", "file:")
    env.update(G558_DATABASE_URL=url, DATABASE_URL=url, G558_DB=str(db),
               G558_JOURNAL=os.environ.get("G558_JOURNAL", "DELETE").upper(),
               PRISMA_GENERATE_SKIP_AUTOINSTALL="1", NODE_PATH=str(ROOT / "node_modules"))
    if os.name == "nt":
        subprocess.run(["cmd", "/c", "mklink", "/J", str(work / "node_modules"),
                        str(ROOT / "node_modules")], check=True, capture_output=True)
    else:
        (work / "node_modules").symlink_to(ROOT / "node_modules", target_is_directory=True)
    cli = ROOT / "node_modules/prisma/build/index.js"
    if json.loads((ROOT / "node_modules/prisma/package.json").read_text())["version"] != "5.22.0":
        raise RuntimeError("Prisma version must be 5.22.0")
    gen = subprocess.run(["node", str(cli), "generate", "--schema", str(work / "schema.prisma")],
                         cwd=work, env=env, capture_output=True, encoding="utf-8", errors="replace", timeout=120)
    (work / "generate.log").write_text(gen.stdout+gen.stderr, encoding="utf-8")
    if gen.returncode:
        raise RuntimeError("Prisma generation failed; see generate.log")
    return env


def main():
    before = fingerprints()
    if TEMP.is_relative_to(ROOT) or ROOT.is_relative_to(TEMP):
        raise RuntimeError("Temporary root overlaps repository")
    work = Path(tempfile.mkdtemp(prefix="campusos-g5558-prisma-")).resolve()
    db = work / "synthetic.db"
    with db.open("xb"):
        pass
    c = connection(work, db)
    try:
        mode = os.environ.get("G558_JOURNAL", "DELETE").upper()
        if mode not in ("DELETE", "WAL"):
            raise ValueError("Unsupported journal mode")
        if c.execute("PRAGMA journal_mode="+mode).fetchone()[0] != mode.lower():
            raise RuntimeError("Journal mode not established")
        c.executescript(DDL)
    finally:
        c.close()
    print("DATABASE", db, flush=True)
    env = build(work, db)
    guard(work, db)
    run = subprocess.run(["node", str(work / "test.cjs")], cwd=work, env=env,
                         capture_output=True, encoding="utf-8", errors="replace", timeout=600)
    (work / "run.log").write_text(run.stdout+run.stderr, encoding="utf-8")
    print(run.stdout, run.stderr, flush=True)
    after = fingerprints()
    changes = [p for p in before.keys() | after.keys() if before.get(p) != after.get(p)]
    (work / "fingerprints.json").write_text(json.dumps({"before":before,"after":after,"changed":changes},indent=2),encoding="utf-8")
    print("PROTECTED CHANGES", changes, "EVIDENCE", work / "evidence.json", flush=True)
    return int(run.returncode != 0 or bool(changes))


if __name__ == "__main__":
    sys.exit(main())
