"""Disposable Prisma process-interruption experiments. No ERP datasource is used."""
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
const assert=require('node:assert/strict'), fs=require('node:fs'),path=require('node:path');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const crypto=require('node:crypto');
const db=new PrismaClient(), results=[];
let seq=0;
const id=()=> 'SYN-'+(++seq);
const fp=p=>crypto.createHash('sha256').update(JSON.stringify([p.invoice,p.amount])).digest('hex');
const json=x=>JSON.stringify(x,(_,v)=>typeof v==='bigint'?v.toString():v);
const err=e=>({type:e.constructor.name,code:e.code||null,message:String(e.message)});
class Rejection extends Error {}
async function check(c) {
  const l=await c.$queryRawUnsafe('PRAGMA database_list'), f=await c.$queryRawUnsafe('PRAGMA foreign_keys');
  assert.equal(fs.realpathSync(l[0].file),fs.realpathSync(process.env.G5510_DB));
  assert.equal(Number(f[0].foreign_keys),1);
}
async function lookup(c,p) {
  const q=await c.paymentRequest.findUnique({where:{actor_operation_key:{actor:'SYN',operation:'PAY',key:p.key}}});
  if(!q)return null;
  if(q.fingerprint!==fp(p))throw new Rejection('payload mismatch');
  return q.receiptId;
}
async function fixture() {
  const inv=id();
  await db.invoice.create({data:{id:inv,total:10000n,status:'PENDING',
    student:{create:{id:id()}},structure:{create:{id:id()}}}});
  return {invoice:inv,amount:'4000',key:id(),receipt:id(),audit:id()};
}
async function pay(c,p,stage=async()=>{}) {
  await stage('before');
  return c.$transaction(async tx=>{
    await stage('begin');
    const old=await lookup(tx,p);if(old)return old;
    const claim=await tx.invoice.updateMany({where:{id:p.invoice,status:{in:['PENDING','PARTIALLY_PAID']}},
      data:{version:{increment:1}}});
    if(claim.count!==1)throw new Rejection('invoice ineligible');
    const inv=await tx.invoice.findUniqueOrThrow({where:{id:p.invoice}});
    const sum=await tx.receipt.aggregate({where:{invoiceId:p.invoice},_sum:{amount:true}});
    const paid=sum._sum.amount||0n, amount=BigInt(p.amount);
    if(amount<=0n||amount>inv.total-paid)throw new Rejection('invalid amount');
    await stage('validated');
    await tx.receipt.create({data:{id:p.receipt,invoiceId:p.invoice,amount}});
    await stage('receipt');
    await tx.invoice.update({where:{id:p.invoice},data:{status:paid+amount===inv.total?'PAID':'PARTIALLY_PAID'}});
    await tx.audit.create({data:{id:p.audit,invoiceId:p.invoice,receiptId:p.receipt,operation:'PAY'}});
    await stage('audit');
    await tx.paymentRequest.create({data:{actor:'SYN',operation:'PAY',key:p.key,fingerprint:fp(p),receiptId:p.receipt}});
    await stage('precommit');
    return p.receipt;
  },{isolationLevel:'Serializable',maxWait:5000,timeout:30000});
}
async function state(c,p) {
  const inv=await c.invoice.findUniqueOrThrow({where:{id:p.invoice},include:{receipts:true,audits:true}});
  const req=await c.paymentRequest.findMany({where:{receipt:{invoiceId:p.invoice}}});
  const paid=inv.receipts.reduce((s,r)=>s+r.amount,0n);
  assert(paid>=0n && paid<=inv.total);
  assert.equal(req.length,inv.receipts.length);
  assert.equal(inv.audits.filter(a=>a.operation==='PAY').length,inv.receipts.length);
  for(const r of inv.receipts) {
    assert.equal(req.filter(q=>q.receiptId===r.id&&q.fingerprint===fp(p)).length,1);
    assert.equal(inv.audits.filter(a=>a.receiptId===r.id).length,1);
  }
  assert.equal(inv.status,paid===0n?'PENDING':paid===inv.total?'PAID':'PARTIALLY_PAID');
  const integrity=await c.$queryRawUnsafe('PRAGMA integrity_check');
  const fk=await c.$queryRawUnsafe('PRAGMA foreign_key_check');
  assert.equal(Object.values(integrity[0])[0],'ok');assert.equal(fk.length,0);
  return {status:inv.status,paid,remaining:inv.total-paid,receipts:inv.receipts.length,
    requests:req.length,audits:inv.audits.length,integrity,fk};
}
async function fresh(fn) {
  const c=new PrismaClient();try{await check(c);return await fn(c)}finally{await c.$disconnect()}
}
function send(obj){process.send(obj)}
async function child(p,point) {
  await check(db);
  const hook=async s=>{
    if(s===point){send({stage:s});await new Promise(()=>{});}
  };
  if(point==='ack') {const result=await pay(db,p);send({stage:'ack',result});await new Promise(()=>{});}
  else await pay(db,p,hook);
}
async function interrupt(p,point) {
  const child=spawn(process.execPath,[__filename,'child'],{env:{...process.env,G5510_PAY:json(p),G5510_POINT:point},
    stdio:['ignore','pipe','pipe','ipc']});
  let stderr='';child.stderr.on('data',b=>stderr+=b);
  const msg=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{child.kill();reject(Error('child stage timeout'))},20000);
    child.once('message',m=>{clearTimeout(timer);resolve(m)});
    child.once('exit',c=>{clearTimeout(timer);reject(Error('child exited '+c+' '+stderr))});
  });
  assert.equal(msg.stage,point);
  const done=once(child,'exit');const killed=child.kill();const exit=await done;
  return {stage:point,killed,exit,ack:point==='ack',stderr};
}
async function test(name,fn) {
  try {await check(db);results.push({name,result:'VERIFIED',evidence:await fn()});}
  catch(e){results.push({name,result:'FAILED',error:err(e)});}
}
async function main() {
  await check(db);
  for(const point of ['before','begin','validated','receipt','audit','precommit','ack']) {
    await test('process interruption '+point,async()=>{
      const p=await fixture(), before=await fresh(c=>state(c,p));
      const interruption=await interrupt(p,point);
      const recovered=await fresh(async c=>({key:await lookup(c,p),state:await state(c,p)}));
      if(point==='ack') {
        assert.equal(recovered.key,p.receipt);assert.equal(recovered.state.paid,4000n);
      } else {
        assert.equal(recovered.key,null);assert.deepEqual(recovered.state,before);
      }
      const result=await fresh(c=>pay(c,p));assert.equal(result,p.receipt);
      const final=await fresh(c=>state(c,p));assert.equal(final.receipts,1);assert.equal(final.paid,4000n);
      await fresh(async c=>{await assert.rejects(()=>pay(c,{...p,amount:'4001'}),Rejection);
        assert.deepEqual(await state(c,p),final);});
      return {mechanism:'terminate owned Node client process at IPC barrier',before,interruption,recovered,final};
    });
  }
  for(const name of ['during commit','after commit before response','commit lock timeout'])
    results.push({name,result:'NOT REPRODUCED',evidence:'Commit internals are not observable through this local SQLite client interface.'});
  for(const mode of ['lookup-inflight','duplicate','discard','rollback','many-lookups','many-replays']) {
    await test('recovery '+mode,async()=>{
      const p=await fixture();
      let outcomes;
      if(mode==='lookup-inflight') {
        let reached,release;
        const ready=new Promise(r=>reached=r),gate=new Promise(r=>release=r);
        const first=pay(db,p,async s=>{if(s==='precommit'){reached();await gate}});
        await ready;
        const absent=await fresh(c=>lookup(c,p));
        assert.equal(absent,null);
        release();await first;
        outcomes={inflightLookup:'UNKNOWN',after:await fresh(c=>lookup(c,p))};
      } else if(mode==='rollback') {
        await assert.rejects(()=>pay(db,p,async s=>{if(s==='precommit')throw new Rejection('injected')}));
        assert.equal(await fresh(c=>lookup(c,p)),null);
        outcomes=await fresh(c=>pay(c,p));
      } else if(mode==='discard') {
        await pay(db,p);outcomes=await fresh(c=>lookup(c,p));
      } else if(mode==='many-lookups'||mode==='many-replays') {
        await pay(db,p);
        outcomes=await Promise.all(Array.from({length:4},()=>fresh(c=>
          mode==='many-lookups'?lookup(c,p):pay(c,p))));
        assert(outcomes.every(x=>x===p.receipt));
      } else {
        let release;const gate=new Promise(r=>release=r);
        const tasks=[0,1].map(async()=>{await gate;return fresh(c=>pay(c,p))});
        release();outcomes=await Promise.all(tasks);assert(outcomes.every(x=>x===p.receipt));
      }
      const final=await fresh(c=>state(c,p));assert.equal(final.receipts,1);assert.equal(final.paid,4000n);
      return {outcomes,final};
    });
  }
  const invoices=await db.invoice.findMany();let demand=0n,paid=0n;
  for(const inv of invoices) {
    const receipts=await db.receipt.findMany({where:{invoiceId:inv.id}});
    const total=receipts.reduce((s,r)=>s+r.amount,0n);
    assert(total<=inv.total && total>=0n);demand+=inv.total;paid+=total;
  }
  const report={version:Prisma.prismaVersion,journal:await db.$queryRawUnsafe('PRAGMA journal_mode'),
    results,final:{invoices:invoices.length,demand,paid,outstanding:demand-paid,
      receipts:await db.receipt.count(),requests:await db.paymentRequest.count(),audits:await db.audit.count(),
      integrity:await db.$queryRawUnsafe('PRAGMA integrity_check'),fk:await db.$queryRawUnsafe('PRAGMA foreign_key_check')}};
  assert.equal(report.final.receipts,report.final.requests);assert.equal(report.final.receipts,report.final.audits);
  fs.writeFileSync(path.join(path.dirname(process.env.G5510_DB),'evidence.json'),json(report));
  console.log(json({cases:results.length,verified:results.filter(r=>r.result==='VERIFIED').length,final:report.final}));
  if(results.some(r=>r.result==='FAILED'))process.exitCode=1;
}
if(process.argv[2]==='child') child(JSON.parse(process.env.G5510_PAY),process.env.G5510_POINT)
  .catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.$disconnect());
else main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.$disconnect());
"""


def run(mode):
    before = base.fingerprints()
    if TEMP.is_relative_to(ROOT) or ROOT.is_relative_to(TEMP):
        raise RuntimeError("Temporary root overlaps repository")
    work = Path(tempfile.mkdtemp(prefix="campusos-g55510-prisma-")).resolve()
    db = work / "synthetic.db"
    with db.open("xb"):
        pass
    def guard():
        if (work.parent != TEMP or not work.name.startswith("campusos-g55510-prisma-")
                or work.is_relative_to(ROOT) or db.parent != work):
            raise RuntimeError("Invalid workspace")
        for p in (work, db):
            if p.resolve(strict=True) != p or p.is_symlink() or getattr(p.lstat(), "st_file_attributes", 0) & 0x400:
                raise RuntimeError("Linked path")
        if db.stat().st_nlink != 1 or any(p.exists() and os.path.samefile(p, db) for p in base.PROTECTED):
            raise RuntimeError("Protected database")
    guard()
    print("DATABASE", db, "MODE", mode, flush=True)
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
    (work / "schema.prisma").write_text(base.SCHEMA.replace("G558_DATABASE_URL", "G5510_DATABASE_URL"), encoding="utf-8")
    (work / "schema.sql").write_text(base.DDL, encoding="utf-8")
    (work / "test.cjs").write_text(JS, encoding="utf-8")
    env = os.environ.copy()
    url = db.as_uri().replace("file:///", "file:")
    env.update(G5510_DATABASE_URL=url, DATABASE_URL=url, G5510_DB=str(db),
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
    run = subprocess.run(["node", str(work / "test.cjs")], cwd=work, env=env,
                         capture_output=True, encoding="utf-8", errors="replace", timeout=240)
    (work / "run.log").write_text(run.stdout+run.stderr, encoding="utf-8")
    print(run.stdout, run.stderr, flush=True)
    after = base.fingerprints()
    changes = [p for p in before.keys() | after.keys() if before.get(p) != after.get(p)]
    (work / "fingerprints.json").write_text(json.dumps({"before":before,"after":after,"changed":changes},indent=2),encoding="utf-8")
    print("PROTECTED CHANGES", changes, "EVIDENCE", work / "evidence.json", flush=True)
    return run.returncode != 0 or bool(changes)


if __name__ == "__main__":
    mode = sys.argv[1].upper() if len(sys.argv)>1 else "DELETE"
    if mode not in ("DELETE", "WAL"):
        raise SystemExit("Choose DELETE or WAL")
    sys.exit(run(mode))
