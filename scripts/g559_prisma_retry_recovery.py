"""Standalone Prisma financial retry experiments; creates a new temp database."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

import g558_prisma_payment_concurrency as base

ROOT, TEMP = base.ROOT, base.TEMP

JS = r"""
const {PrismaClient,Prisma}=require('./generated');
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const crypto=require('node:crypto');
const {spawn}=require('node:child_process'), {once}=require('node:events');
const clients=Array.from({length:4},()=>new PrismaClient()), db=clients[0];
const results=[], retryLog=[], observed=[];
let seq=0;
const id=()=> 'SYN-'+(++seq);
const json=x=>JSON.stringify(x,(_,v)=>typeof v==='bigint'?v.toString():v);
const fp=p=>crypto.createHash('sha256').update(json([p.invoice,p.amount])).digest('hex');
const error=e=>({type:e.constructor.name,code:e.code||null,message:String(e.message),meta:e.meta||null});
class Business extends Error {}
function decision(e,context='unknown') {
  if(e instanceof Business || e instanceof Prisma.PrismaClientValidationError)
    return {retry:false,reason:'permanent validation',resolve:false};
  if(['P2002','P2003'].includes(e.code))
    return {retry:false,reason:'constraint; inspect request separately if duplicate',resolve:true};
  if(e.code==='P2034' && context==='confirmed-rollback')
    return {retry:true,reason:'conflict after confirmed rollback',resolve:true};
  if(e.code==='P1008') return {retry:context==='confirmed-rollback',
    reason:'timeout; outcome must be resolved',resolve:true};
  return {retry:false,reason:'unclassified',resolve:true};
}
async function check(client) {
  const list=await client.$queryRawUnsafe('PRAGMA database_list');
  const fk=await client.$queryRawUnsafe('PRAGMA foreign_keys');
  assert.equal(fs.realpathSync(list[0].file),fs.realpathSync(process.env.G559_DB));
  assert.equal(Number(fk[0].foreign_keys),1);
}
async function fixture() {
  const inv=id(), student=id(), structure=id();
  await db.invoice.create({data:{id:inv,total:10000n,status:'PENDING',
    student:{create:{id:student}},structure:{create:{id:structure}}}});
  return inv;
}
const request=(invoice,amount=4000n)=>({invoice,amount,key:id()});
async function lookup(c,p) {
  const r=await c.paymentRequest.findUnique({where:{actor_operation_key:{actor:'SYN',operation:'PAY',key:p.key}}});
  if(!r) return null;
  if(r.fingerprint!==fp(p)) throw new Business('payload mismatch');
  return r.receiptId;
}
async function pay(c,p,fail='') {
  if(typeof p.amount!=='bigint'||p.amount<=0n) throw new Business('invalid amount');
  if(fail==='before') throw new Business('before begin');
  return c.$transaction(async tx=>{
    if(fail==='begin') throw new Business('after begin');
    const prior=await lookup(tx,p); if(prior) return prior;
    const claim=await tx.invoice.updateMany({where:{id:p.invoice,status:{in:['PENDING','PARTIALLY_PAID']}},
      data:{version:{increment:1}}});
    if(claim.count!==1) throw new Business('cancelled or paid');
    const inv=await tx.invoice.findUniqueOrThrow({where:{id:p.invoice}});
    const sum=await tx.receipt.aggregate({where:{invoiceId:p.invoice},_sum:{amount:true}});
    const paid=sum._sum.amount||0n;
    if(p.amount>inv.total-paid) throw new Business('overpayment');
    const rid=id();
    await tx.receipt.create({data:{id:rid,invoiceId:p.invoice,amount:p.amount}});
    if(fail==='receipt') throw new Business('after receipt');
    await tx.invoice.update({where:{id:p.invoice},data:{status:paid+p.amount===inv.total?'PAID':'PARTIALLY_PAID'}});
    await tx.audit.create({data:{id:id(),invoiceId:p.invoice,receiptId:rid,operation:'PAY'}});
    if(fail==='audit') throw new Business('after audit');
    await tx.paymentRequest.create({data:{actor:'SYN',operation:'PAY',key:p.key,fingerprint:fp(p),receiptId:rid}});
    return rid;
  },{isolationLevel:'Serializable',maxWait:3000,timeout:10000});
}
async function state(inv) {
  const row=await db.invoice.findUniqueOrThrow({where:{id:inv},include:{receipts:true,audits:true}});
  const requests=await db.paymentRequest.findMany({where:{receipt:{invoiceId:inv}}});
  const paid=row.receipts.reduce((s,r)=>s+r.amount,0n);
  assert(paid<=row.total && paid>=0n);
  assert.equal(row.receipts.length,requests.length);
  assert.equal(row.audits.filter(a=>a.operation==='PAY').length,row.receipts.length);
  for(const r of row.receipts) {
    assert.equal(row.audits.filter(a=>a.receiptId===r.id).length,1);
    assert.equal(requests.filter(q=>q.receiptId===r.id).length,1);
  }
  if(row.status==='CANCELLED') assert.equal(paid,0n);
  else assert.equal(row.status,paid===0n?'PENDING':paid===row.total?'PAID':'PARTIALLY_PAID');
  return {status:row.status,total:row.total,paid,outstanding:row.total-paid,
    receipts:row.receipts.map(r=>r.id).sort(),requests:requests.map(r=>r.key).sort(),
    audits:row.audits.map(a=>a.id).sort(),version:row.version};
}
async function test(name,fn) {
  try {for(const c of clients) await check(c); results.push({name,pass:true,evidence:await fn()});}
  catch(e){results.push({name,pass:false,error:error(e)});}
}
async function capture(fn) {
  try {await fn(); return {success:true};}
  catch(e){return {success:false,error:error(e)};}
}
function barrier() {
  let release, arrived;
  const gate=new Promise(r=>release=r), ready=new Promise(r=>arrived=r);
  return {gate,ready,release,arrived};
}
const LOCK=String.raw`
const {DatabaseSync}=require('node:sqlite');
const db=new DatabaseSync(process.argv[1]);
db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=1000; BEGIN IMMEDIATE');
process.stdout.write('READY');
process.stdin.once('data',()=>{db.exec('ROLLBACK');db.close();process.exit(0)});
`;
async function lock() {
  const child=spawn(process.execPath,['-e',LOCK,fs.realpathSync(process.env.G559_DB)],{stdio:['pipe','pipe','pipe']});
  await new Promise((resolve,reject)=>{
    child.stdout.on('data',b=>{if(b.toString().includes('READY'))resolve()});
    child.once('error',reject); child.once('exit',c=>reject(Error('lock child exited '+c)));
  });
  return async()=>{const done=once(child,'exit');child.stdin.end('release');assert.equal((await done)[0],0)};
}
async function safeRetry(p,{budget=2,onFailure=async()=>{}}={}) {
  for(let n=1;n<=budget;n++) {
    try {const result=await pay(clients[1],p);retryLog.push({attempt:n,outcome:'success'});return result;}
    catch(e) {
      // A timeout alone does not prove rollback. Only the controlled lock experiment
      // supplies a known rollback context after the transaction promise rejects.
      const prior=await lookup(clients[2],p);
      if(prior){retryLog.push({attempt:n,outcome:'resolved',error:error(e)});return prior;}
      const d=decision(e,e.code==='P1008'?'unknown':'unknown');
      const controlled=e.code==='P1008' && process.env.G559_CONTROLLED_LOCK==='1';
      const chosen=controlled?decision(e,'confirmed-rollback'):d;
      const delay=chosen.retry && n<budget?40:0;
      retryLog.push({attempt:n,outcome:chosen.retry?'retryable':'stop',decision:chosen,error:error(e),delay});
      await onFailure(n,e);
      if(!chosen.retry||n===budget) throw e;
      await new Promise(r=>setTimeout(r,delay));
    }
  }
}
async function main() {
  for(const c of clients) await check(c);
  const journal=Object.values((await db.$queryRawUnsafe('PRAGMA journal_mode'))[0])[0];
  assert.equal(journal,process.env.G559_MODE.toLowerCase());
  // A1/A3 force a stale reader with an independently committed writer.
  await test('A1-A3 stale read upgrade',async()=>{
    const inv=await fixture(), b=barrier(); let transactionEnded=false;
    const reader=capture(async()=>{
      try {await clients[1].$transaction(async tx=>{
        await tx.invoice.findUniqueOrThrow({where:{id:inv}});
        b.arrived(); await b.gate;
        await tx.invoice.update({where:{id:inv},data:{version:{increment:1}}});
      },{maxWait:3000,timeout:10000});} finally {transactionEnded=true;}
    });
    await b.ready;
    let writer;
    try {writer=await capture(()=>clients[2].invoice.update({where:{id:inv},data:{version:{increment:1}}}));}
    finally {b.release();}
    const outcome=await reader;
    assert(transactionEnded);
    assert(writer.success ? !outcome.success : outcome.success);
    const before=await state(inv);
    assert.equal(before.version,1);
    await pay(clients[3],request(inv,1000n)); const final=await state(inv);
    assert.equal(final.paid,1000n);
    return {writer,reader:outcome,transactionEnded,before,final};
  });
  await test('A2 concurrent updates',async()=>{
    const inv=await fixture();
    const gate=barrier();
    const tasks=[1,2].map(async i=>{await gate.gate;return capture(()=>clients[i].invoice.update({
      where:{id:inv},data:{version:{increment:1}}}));});
    gate.release();const outcomes=await Promise.all(tasks);
    const final=await state(inv);
    assert.equal(final.version,outcomes.filter(x=>x.success).length);
    assert(final.version>=1);
    return {outcomes,final};
  });
  for(const releaseEarly of [true,false]) await test(releaseEarly?'A4-A5 lock recovery':'E retry exhaustion',async()=>{
    const inv=await fixture(),p=request(inv,1000n),before=await state(inv),release=await lock();
    let released=false;
    process.env.G559_CONTROLLED_LOCK='1';
    const start=retryLog.length;
    try {
      const result=await capture(()=>safeRetry(p,{onFailure:async(n,e)=>{
        assert.deepEqual(await state(inv),before);
        if(releaseEarly&&!released){await release();released=true;}
      }}));
      const attempts=retryLog.slice(start);
      assert.equal(result.success,releaseEarly);
      assert.equal(attempts.length,2);
      const final=await state(inv);
      assert.equal(final.paid,releaseEarly?1000n:0n);
      return {result,attempts,final};
    } finally {delete process.env.G559_CONTROLLED_LOCK;if(!released) await release();}
  });
  await test('B classification',async()=>{
    const inv=await fixture(), p=request(inv);
    const examples=[];
    for(const [label,fn] of [
      ['validation',()=>db.invoice.create({data:{id:123}})],
      ['unique',async()=>{const r=await db.invoice.findUniqueOrThrow({where:{id:inv}});
        await db.invoice.create({data:{id:r.id,total:1n,status:'PENDING',studentId:r.studentId,structureId:r.structureId}})}],
      ['foreign key',()=>db.receipt.create({data:{id:id(),invoiceId:'missing',amount:1n}})],
      ['missing invoice',()=>pay(db,{...p,invoice:'missing'})],
      ['cancelled invoice',async()=>{const other=await fixture();
        await db.invoice.update({where:{id:other},data:{status:'CANCELLED'}});
        return pay(db,request(other));}],
      ['changed payload',async()=>{await pay(db,p);return pay(db,{...p,amount:1n})}],
      ['unknown',()=>db.$queryRawUnsafe('SELECT missing_column FROM Invoice')]
    ]) {
      try {await fn();assert.fail('expected error');}
      catch(e){if(e.code==='ERR_ASSERTION')throw e;
        const d=decision(e); assert.equal(d.retry,false);examples.push({label,error:error(e),decision:d});}
    }
    await state(inv);
    return {examples,timeoutPolicy:decision({code:'P1008',constructor:{name:'timeout'},message:'example'}),
      conflictPolicy:decision({code:'P2034'},'confirmed-rollback'),
      note:'P2034 and timeout policy examples are classification rules, not observed errors'};
  });
  for(const point of ['before','begin','receipt','audit']) await test('C rollback '+point,async()=>{
    const inv=await fixture(),p=request(inv),before=await state(inv);
    const failure=await capture(()=>pay(db,p,point));assert(!failure.success);
    assert.deepEqual(await state(inv),before);
    await pay(clients[1],p);const final=await state(inv);assert.equal(final.paid,4000n);
    return {failure,final};
  });
  await test('C commit discard reconnect replay',async()=>{
    const inv=await fixture(),p=request(inv);
    await pay(db,p); // Discard application response after known commit.
    const result=await lookup(clients[3],p), before=await state(inv);
    assert(result);assert.equal(await pay(clients[2],p),result);
    const changed=await capture(()=>pay(clients[1],{...p,amount:1n}));assert(!changed.success);
    assert.deepEqual(await state(inv),before);return {result,changed,final:before};
  });
  for(const mode of ['identical','changed','commit-wait','rollback-wait']) await test('D '+mode,async()=>{
    const inv=await fixture(),p=request(inv),g=barrier(); let outcomes;
    if(mode.endsWith('-wait')) {
      const first=capture(async()=>clients[1].$transaction(async tx=>{
        const rid=id();
        await tx.invoice.update({where:{id:inv},data:{version:{increment:1}}});
        await tx.receipt.create({data:{id:rid,invoiceId:inv,amount:p.amount}});
        await tx.invoice.update({where:{id:inv},data:{status:'PARTIALLY_PAID'}});
        await tx.audit.create({data:{id:id(),invoiceId:inv,receiptId:rid,operation:'PAY'}});
        await tx.paymentRequest.create({data:{actor:'SYN',operation:'PAY',key:p.key,fingerprint:fp(p),receiptId:rid}});
        g.arrived();await g.gate;
        if(mode==='rollback-wait') throw new Business('injected rollback');
      },{timeout:10000}));
      await g.ready;
      const second=capture(()=>pay(clients[2],p));
      g.release();outcomes=await Promise.all([first,second]);
    } else {
      const tasks=[p,mode==='changed'?{...p,amount:3000n}:p].map((q,i)=>capture(async()=>{
        await g.gate;return pay(clients[i+1],q);
      }));
      g.release();outcomes=await Promise.all(tasks);
    }
    const final=await state(inv);
    // A conflict may be returned by Prisma. Resolve with the same key after both finish.
    const committed=await lookup(clients[3],p).catch(e=>{if(mode==='changed'&&e instanceof Business)return 'changed-won';throw e;});
    if(!committed) await pay(clients[3],p);
    const resolved=await state(inv);
    assert.equal(resolved.receipts.length,1);
    if(mode!=='changed') assert.equal(resolved.paid,4000n);
    else assert([3000n,4000n].includes(resolved.paid));
    if(mode==='identical') assert(outcomes.every(o=>o.success));
    if(mode==='changed') {
      assert.equal(outcomes.filter(o=>o.success).length,1);
      assert(outcomes.some(o=>o.error?.type==='Business' && o.error.message==='payload mismatch'));
    }
    return {outcomes,final,resolved};
  });
  const invoices=await db.invoice.findMany();let demand=0n,paid=0n;
  for(const inv of invoices){const s=await state(inv.id);demand+=s.total;paid+=s.paid;}
  const integrity=await db.$queryRawUnsafe('PRAGMA integrity_check');
  const fk=await db.$queryRawUnsafe('PRAGMA foreign_key_check');
  assert.equal(Object.values(integrity[0])[0],'ok');assert.equal(fk.length,0);
  const report={version:Prisma.prismaVersion,journal,tests:results,retryLog,
    final:{invoices:invoices.length,demand,paid,outstanding:demand-paid,integrity,foreignKeys:fk}};
  fs.writeFileSync(path.join(path.dirname(process.env.G559_DB),'evidence.json'),json(report));
  console.log(json({tests:results.length,passed:results.filter(r=>r.pass).length,final:report.final}));
  if(results.some(r=>!r.pass))process.exitCode=1;
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>Promise.all(clients.map(c=>c.$disconnect())));
"""


def run(mode):
    before = base.fingerprints()
    if TEMP.is_relative_to(ROOT) or ROOT.is_relative_to(TEMP):
        raise RuntimeError("Temporary root overlaps repository")
    work = Path(tempfile.mkdtemp(prefix="campusos-g5559-prisma-")).resolve()
    db = work / "synthetic.db"
    with db.open("xb"):
        pass
    print("DATABASE", db, "MODE", mode, flush=True)
    # The earlier guard has a different directory prefix.
    def guard():
        if (work.parent != TEMP or not work.name.startswith("campusos-g5559-prisma-")
                or work.is_relative_to(ROOT) or db.parent != work):
            raise RuntimeError("Invalid workspace")
        for p in (work, db):
            if p.resolve(strict=True) != p or p.is_symlink() or getattr(p.lstat(), "st_file_attributes", 0) & 0x400:
                raise RuntimeError("Linked path")
        if db.stat().st_nlink != 1 or any(p.exists() and os.path.samefile(p, db) for p in base.PROTECTED):
            raise RuntimeError("Protected database")
    guard()
    c = base.sqlite3.connect(db.as_uri()+"?mode=rw", uri=True, isolation_level=None)
    try:
        c.execute("PRAGMA foreign_keys=ON")
        if c.execute("PRAGMA foreign_keys").fetchone() != (1,) or Path(c.execute("PRAGMA database_list").fetchone()[2]).resolve() != db:
            raise RuntimeError("Unexpected SQLite connection")
        if c.execute("PRAGMA journal_mode="+mode).fetchone()[0] != mode.lower():
            raise RuntimeError("Journal mode unavailable")
        c.executescript(base.DDL)
    finally:
        c.close()
    (work / "schema.prisma").write_text(base.SCHEMA.replace("G558_DATABASE_URL", "G559_DATABASE_URL"), encoding="utf-8")
    (work / "schema.sql").write_text(base.DDL, encoding="utf-8")
    (work / "test.cjs").write_text(JS, encoding="utf-8")
    env = os.environ.copy()
    url = db.as_uri().replace("file:///", "file:")
    env.update(G559_DATABASE_URL=url, DATABASE_URL=url, G559_DB=str(db), G559_MODE=mode,
               PRISMA_GENERATE_SKIP_AUTOINSTALL="1", NODE_PATH=str(ROOT / "node_modules"))
    if json.loads((ROOT / "node_modules/prisma/package.json").read_text())["version"] != "5.22.0":
        raise RuntimeError("Expected Prisma 5.22.0")
    if os.name == "nt":
        subprocess.run(["cmd", "/c", "mklink", "/J", str(work / "node_modules"),
                        str(ROOT / "node_modules")], check=True, capture_output=True)
    else:
        (work / "node_modules").symlink_to(ROOT / "node_modules", target_is_directory=True)
    cli = ROOT / "node_modules/prisma/build/index.js"
    gen = subprocess.run(["node", str(cli), "generate", "--schema", str(work / "schema.prisma")],
                         cwd=work, env=env, capture_output=True, encoding="utf-8", errors="replace", timeout=120)
    (work / "generate.log").write_text(gen.stdout+gen.stderr, encoding="utf-8")
    if gen.returncode:
        raise RuntimeError("Prisma generation failed; see generate.log")
    guard()
    result = subprocess.run(["node", str(work / "test.cjs")], cwd=work, env=env,
                            capture_output=True, encoding="utf-8", errors="replace", timeout=240)
    (work / "run.log").write_text(result.stdout+result.stderr, encoding="utf-8")
    print(result.stdout, result.stderr, flush=True)
    after = base.fingerprints()
    changes = [p for p in before.keys() | after.keys() if before.get(p) != after.get(p)]
    (work / "fingerprints.json").write_text(json.dumps({"before":before,"after":after,"changed":changes},indent=2),encoding="utf-8")
    print("PROTECTED CHANGES", changes, "EVIDENCE", work / "evidence.json", flush=True)
    return result.returncode != 0 or bool(changes)


if __name__ == "__main__":
    mode = sys.argv[1].upper() if len(sys.argv)>1 else "DELETE"
    if mode not in ("DELETE", "WAL"):
        raise SystemExit("Choose DELETE or WAL")
    sys.exit(run(mode))
