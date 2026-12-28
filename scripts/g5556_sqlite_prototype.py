"""Standalone synthetic prototype. Never imports the CampusOS application."""
import csv
import hashlib
import io
import json
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
import threading
import unittest
from contextlib import contextmanager

ROOT = Path(__file__).resolve().parents[1]
PROTECTED = [ROOT / "prisma" / n for n in (
    "dev.db", "isolated_dev.db", "isolated_test.db",
    "g4_1_academic_disposable.db", "g4_8_integration_runtime.db")]
MAX = 2**63 - 1
WORK = None
DB = None
EVENTS = []


def check_path():
    if WORK is None or DB is None:
        raise RuntimeError("No disposable workspace")
    resolved = DB.resolve(strict=True)
    if resolved.parent != WORK or resolved != DB or not WORK.name.startswith("campusos-g5556-sqlite-"):
        raise RuntimeError("Unexpected database path")
    for p in PROTECTED:
        if resolved == p.resolve() or (p.exists() and os.path.samefile(resolved, p)):
            raise RuntimeError("Protected database")
    if resolved.stat().st_nlink != 1 or getattr(resolved.lstat(), "st_file_attributes", 0) & 0x400:
        raise RuntimeError("Linked database")
    return resolved


def connect():
    p = check_path()
    con = sqlite3.connect(p.as_uri() + "?mode=rw", uri=True, timeout=5, isolation_level=None)
    con.execute("PRAGMA foreign_keys=ON")
    con.execute("PRAGMA busy_timeout=5000")
    if con.execute("PRAGMA foreign_keys").fetchone()[0] != 1:
        con.close()
        raise RuntimeError("Foreign keys disabled")
    if Path(con.execute("PRAGMA database_list").fetchone()[2]).resolve() != p:
        con.close()
        raise RuntimeError("Unexpected SQLite connection path")
    return con


@contextmanager
def transaction(con):
    con.execute("BEGIN IMMEDIATE")
    try:
        yield
        con.execute("COMMIT")
    except BaseException:
        if con.in_transaction:
            con.execute("ROLLBACK")
        raise


SCHEMA = """
CREATE TABLE student(id TEXT PRIMARY KEY);
CREATE TABLE structure(id TEXT PRIMARY KEY);
CREATE TABLE eligible(student TEXT REFERENCES student(id) ON DELETE RESTRICT,
 structure TEXT REFERENCES structure(id) ON DELETE RESTRICT, PRIMARY KEY(student,structure));
CREATE TABLE invoice(id TEXT PRIMARY KEY, number TEXT NOT NULL UNIQUE,
 student TEXT NOT NULL, structure TEXT NOT NULL,
 total INTEGER NOT NULL CHECK(typeof(total)='integer' AND total>=0),
 due TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'PENDING'
 CHECK(status IN ('PENDING','PARTIALLY_PAID','PAID','CANCELLED')),
 version INTEGER, issued TEXT, sealed TEXT, billing TEXT,
 UNIQUE(student,structure), FOREIGN KEY(student,structure) REFERENCES eligible(student,structure) ON DELETE RESTRICT);
CREATE TABLE line(id TEXT PRIMARY KEY, invoice TEXT NOT NULL REFERENCES invoice(id) ON DELETE RESTRICT,
 source TEXT, name TEXT NOT NULL CHECK(length(trim(name))>0), description TEXT,
 qty INTEGER NOT NULL CHECK(typeof(qty)='integer' AND qty>0),
 unit INTEGER NOT NULL CHECK(typeof(unit)='integer' AND unit>=0),
 total INTEGER NOT NULL CHECK(typeof(total)='integer' AND total>=0 AND total=qty*unit AND typeof(qty*unit)='integer'),
 position INTEGER NOT NULL, UNIQUE(invoice,position));
CREATE TABLE receipt(id TEXT PRIMARY KEY, ref TEXT NOT NULL UNIQUE,
 invoice TEXT NOT NULL REFERENCES invoice(id) ON DELETE RESTRICT,
 amount INTEGER NOT NULL CHECK(typeof(amount)='integer' AND amount>0),
 date TEXT NOT NULL, method TEXT NOT NULL);
CREATE TABLE audit(id TEXT PRIMARY KEY, actor TEXT NOT NULL, operation TEXT NOT NULL,
 entity TEXT NOT NULL REFERENCES invoice(id) ON DELETE RESTRICT, outcome TEXT NOT NULL,
 stamp TEXT NOT NULL, metadata TEXT NOT NULL);
CREATE TABLE request(actor TEXT NOT NULL, operation TEXT NOT NULL, key TEXT NOT NULL,
 fingerprint TEXT NOT NULL, result TEXT NOT NULL REFERENCES invoice(id) ON DELETE RESTRICT,
 created TEXT NOT NULL, PRIMARY KEY(actor,operation,key));
CREATE TRIGGER sealed_header BEFORE UPDATE ON invoice WHEN OLD.sealed IS NOT NULL AND (
 NEW.id IS NOT OLD.id OR NEW.number IS NOT OLD.number OR NEW.student IS NOT OLD.student OR
 NEW.structure IS NOT OLD.structure OR NEW.total IS NOT OLD.total OR NEW.due IS NOT OLD.due OR
 NEW.version IS NOT OLD.version OR NEW.issued IS NOT OLD.issued OR NEW.sealed IS NOT OLD.sealed OR
 NEW.billing IS NOT OLD.billing)
 BEGIN SELECT RAISE(ABORT,'sealed header'); END;
CREATE TRIGGER sealed_delete BEFORE DELETE ON invoice WHEN OLD.sealed IS NOT NULL
 BEGIN SELECT RAISE(ABORT,'sealed invoice'); END;
CREATE TRIGGER seal_insert BEFORE INSERT ON invoice WHEN NEW.sealed IS NOT NULL
 BEGIN SELECT RAISE(ABORT,'insert unsealed first'); END;
CREATE TRIGGER seal_once BEFORE UPDATE OF sealed ON invoice WHEN OLD.sealed IS NOT NULL
 BEGIN SELECT RAISE(ABORT,'seal already set'); END;
CREATE TRIGGER seal_validate BEFORE UPDATE OF sealed ON invoice WHEN OLD.sealed IS NULL AND NEW.sealed IS NOT NULL
 BEGIN
 SELECT CASE WHEN NEW.version IS NULL OR NEW.version<1 OR NEW.issued IS NULL OR length(trim(NEW.issued))=0
 OR NEW.billing IS NULL OR length(trim(NEW.billing))=0 OR length(trim(NEW.number))=0 OR length(trim(NEW.due))=0
 THEN RAISE(ABORT,'missing snapshot fields') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM line WHERE invoice=NEW.id) THEN RAISE(ABORT,'empty snapshot') END;
 SELECT CASE WHEN (SELECT sum(total) FROM line WHERE invoice=NEW.id) != NEW.total
 THEN RAISE(ABORT,'line total mismatch') END;
 END;
CREATE TRIGGER line_insert BEFORE INSERT ON line WHEN
 (SELECT sealed FROM invoice WHERE id=NEW.invoice) IS NOT NULL
 BEGIN SELECT RAISE(ABORT,'sealed lines'); END;
CREATE TRIGGER line_update BEFORE UPDATE ON line WHEN
 (SELECT sealed FROM invoice WHERE id=OLD.invoice) IS NOT NULL OR
 (SELECT sealed FROM invoice WHERE id=NEW.invoice) IS NOT NULL
 BEGIN SELECT RAISE(ABORT,'sealed lines'); END;
CREATE TRIGGER line_delete BEFORE DELETE ON line WHEN
 (SELECT sealed FROM invoice WHERE id=OLD.invoice) IS NOT NULL
 BEGIN SELECT RAISE(ABORT,'sealed lines'); END;
"""

STAMP = "2026-01-01T00:00:00Z"


def amount(n):
    if type(n) is not int or not 0 <= n <= MAX:
        raise ValueError("invalid paise")
    return n


def add(a, b):
    return amount(amount(a) + amount(b))


def multiply(a, b):
    return amount(amount(a) * amount(b))


def wire(n):
    return {"currency": "INR", "amountPaise": str(amount(n))}


def parse_wire(obj):
    s = obj.get("amountPaise")
    if obj.get("currency") != "INR" or not isinstance(s, str) or not s.isascii() or not s.isdigit() or len(s)>19 or (len(s)>1 and s[0]=="0"):
        raise ValueError("invalid money transport")
    return amount(int(s))


def rupees(n):
    return f"{amount(n)//100}.{n%100:02d}"


def seed(c, tag):
    c.execute("INSERT OR IGNORE INTO student VALUES(?)", (tag,))
    c.execute("INSERT OR IGNORE INTO structure VALUES(?)", (tag,))
    c.execute("INSERT OR IGNORE INTO eligible VALUES(?,?)", (tag,tag))


def header(c, tag, total=10000):
    c.execute("INSERT INTO invoice(id,number,student,structure,total,due,version,issued,billing) VALUES(?,?,?,?,?,?,?,?,?)",
              (tag, "SYN-"+tag, tag, tag, total, "2026-12-31", 1, STAMP, "SYNTHETIC "+tag))


def line(c, tag, inv, total=10000):
    c.execute("INSERT INTO line VALUES(?,?,?,?,?,?,?,?,?)", (tag,inv,"SYN-HEAD","Synthetic fee",None,1,total,total,0))


def audit(c, inv, op):
    c.execute("INSERT INTO audit VALUES(?,?,?,?,?,?,?)", (inv+"-"+op,"SYN-ACTOR",op,inv,"SUCCESS",STAMP,"{}"))


def seal(c, inv):
    c.execute("UPDATE invoice SET sealed=? WHERE id=?", (STAMP,inv))


def issue(c, tag, key=None, payload="10000", fail=None):
    fp = hashlib.sha256(json.dumps({"tag":tag,"amount":payload},sort_keys=True,separators=(",",":")).encode()).hexdigest()
    with transaction(c):
        if key:
            old=c.execute("SELECT fingerprint,result FROM request WHERE actor=? AND operation=? AND key=?",
                          ("SYN-ACTOR","ISSUE",key)).fetchone()
            if old:
                if old[0]!=fp: raise ValueError("payload mismatch")
                return old[1]
        seed(c,tag)
        if fail=="header": raise RuntimeError("injected header")
        header(c,tag)
        if fail=="line": raise RuntimeError("injected line")
        line(c,tag,tag, 9999 if fail=="validation" else 10000)
        if fail=="seal": raise RuntimeError("injected seal")
        seal(c,tag)
        if fail=="audit": raise RuntimeError("injected audit")
        audit(c,tag,"ISSUE")
        if key:
            c.execute("INSERT INTO request VALUES(?,?,?,?,?,?)",("SYN-ACTOR","ISSUE",key,fp,tag,STAMP))
        if fail=="commit": raise RuntimeError("injected before commit")
    return tag


def payment(c, inv, ref, value, fail=None):
    amount(value)
    if not value: raise ValueError("zero payment")
    with transaction(c):
        total,status,sealed=c.execute("SELECT total,status,sealed FROM invoice WHERE id=?",(inv,)).fetchone()
        paid=c.execute("SELECT coalesce(sum(amount),0) FROM receipt WHERE invoice=?",(inv,)).fetchone()[0]
        if not sealed or status in ("PAID","CANCELLED") or value>total-paid: raise ValueError("ineligible payment")
        if fail=="receipt": raise RuntimeError("injected receipt")
        c.execute("INSERT INTO receipt VALUES(?,?,?,?,?,?)",(ref,ref,inv,value,STAMP,"SYN-CASH"))
        if fail=="status": raise RuntimeError("injected status")
        c.execute("UPDATE invoice SET status=? WHERE id=?",("PAID" if paid+value==total else "PARTIALLY_PAID",inv))
        audit(c,inv,"PAY-"+ref)
        if fail=="commit": raise RuntimeError("injected before commit")


def cancel(c, inv):
    with transaction(c):
        status=c.execute("SELECT status FROM invoice WHERE id=?",(inv,)).fetchone()[0]
        if status!="PENDING" or c.execute("SELECT count(*) FROM receipt WHERE invoice=?",(inv,)).fetchone()[0]:
            raise ValueError("ineligible cancellation")
        c.execute("UPDATE invoice SET status='CANCELLED' WHERE id=?",(inv,))
        audit(c,inv,"CANCEL")


def state(c):
    return {t: sorted(c.execute("SELECT * FROM "+t).fetchall()) for t in
            ("student","structure","eligible","invoice","line","receipt","audit","request")}


class Prototype(unittest.TestCase):
    def setUp(self):
        self.c=connect()
        self.tag=self._testMethodName

    def tearDown(self):
        self.c.close()

    def test_sealing(self):
        c=self.c; t=self.tag
        seed(c,t); header(c,t)
        with self.assertRaises(sqlite3.IntegrityError): seal(c,t)
        line(c,t,t,9999)
        with self.assertRaises(sqlite3.IntegrityError): seal(c,t)
        c.execute("UPDATE line SET unit=10000,total=10000 WHERE id=?",(t,))
        seal(c,t)
        for sql,args in [
            ("UPDATE invoice SET billing='changed' WHERE id=?",(t,)),
            ("UPDATE invoice SET total=1 WHERE id=?",(t,)),
            ("UPDATE invoice SET issued='changed' WHERE id=?",(t,)),
            ("UPDATE invoice SET sealed=NULL WHERE id=?",(t,)),
            ("UPDATE invoice SET sealed=? WHERE id=?",(STAMP,t)),
            ("DELETE FROM invoice WHERE id=?",(t,)),
            ("UPDATE line SET name='changed' WHERE id=?",(t,)),
            ("DELETE FROM line WHERE id=?",(t,))]:
            with self.assertRaises(sqlite3.IntegrityError, msg=sql): c.execute(sql,args)
        with self.assertRaises(sqlite3.IntegrityError):
            c.execute("INSERT INTO line VALUES(?,?,?,?,?,?,?,?,?)",(t+"x",t,None,"Extra",None,1,1,1,1))
        u=t+"-other"; seed(c,u); header(c,u); line(c,u,u)
        for src,dst in [(t,u),(u,t)]:
            with self.assertRaises(sqlite3.IntegrityError): c.execute("UPDATE line SET invoice=? WHERE id=?",(dst,src))
        payment(c,t,t+"-r",4000)
        self.assertEqual(c.execute("SELECT status,total,sealed FROM invoice WHERE id=?",(t,)).fetchone(),("PARTIALLY_PAID",10000,STAMP))

    def test_relationships(self):
        c=self.c; t=self.tag
        self.assertEqual(c.execute("PRAGMA foreign_keys").fetchone()[0],1)
        for sql in ["INSERT INTO line VALUES('orphan','missing',NULL,'x',NULL,1,1,1,0)",
                    "INSERT INTO receipt VALUES('orphan','orphan','missing',1,'date','SYN')"]:
            with self.assertRaises(sqlite3.IntegrityError): c.execute(sql)
        with self.assertRaises(sqlite3.IntegrityError): header(c,t)
        issue(c,t)
        with self.assertRaises(sqlite3.IntegrityError): c.execute("DELETE FROM student WHERE id=?",(t,))
        with self.assertRaises(sqlite3.IntegrityError): c.execute("INSERT INTO receipt VALUES(?,?,?,?,?,?)",(t,t,"missing",1,STAMP,"SYN"))
        payment(c,t,t,1)
        with self.assertRaises(sqlite3.IntegrityError): c.execute("INSERT INTO receipt VALUES(?,?,?,?,?,?)",(t+"2",t,t,1,STAMP,"SYN"))
        d=connect()
        try: self.assertEqual(d.execute("PRAGMA foreign_keys").fetchone()[0],1)
        finally: d.close()

    def test_rollback(self):
        c=self.c
        for point in ("header","line","validation","seal","audit","commit"):
            before=state(c)
            with self.assertRaises((RuntimeError,sqlite3.IntegrityError)): issue(c,self.tag+point,fail=point)
            self.assertEqual(state(c),before,point)
            EVENTS.append("issuance "+point+": rollback identical")
        inv=self.tag+"-payment"; issue(c,inv)
        for point in ("receipt","status","commit"):
            before=state(c)
            with self.assertRaises(RuntimeError): payment(c,inv,inv+point,1,point)
            self.assertEqual(state(c),before,point)
            EVENTS.append("payment "+point+": rollback identical")
        # Force actual audit INSERT failure, including after seal and receipt writes.
        c.execute("CREATE TEMP TRIGGER fail_audit BEFORE INSERT ON main.audit BEGIN SELECT RAISE(ABORT,'injected audit'); END")
        before=state(c)
        with self.assertRaises(sqlite3.IntegrityError): payment(c,inv,inv+"audit",1)
        self.assertEqual(state(c),before)
        with self.assertRaises(sqlite3.IntegrityError): issue(c,self.tag+"auditreal")
        self.assertEqual(state(c),before)
        c.execute("DROP TRIGGER fail_audit")
        for name, ddl, operation in [
            ("header", "BEFORE INSERT ON invoice", lambda: issue(c,self.tag+"realheader")),
            ("line", "BEFORE INSERT ON line", lambda: issue(c,self.tag+"realline")),
            ("seal", "BEFORE UPDATE OF sealed ON invoice", lambda: issue(c,self.tag+"realseal")),
            ("receipt", "BEFORE INSERT ON receipt", lambda: payment(c,inv,inv+"realreceipt",1)),
            ("status", "BEFORE UPDATE OF status ON invoice", lambda: payment(c,inv,inv+"realstatus",1)),
        ]:
            c.execute("CREATE TEMP TRIGGER injected "+ddl+" BEGIN SELECT RAISE(ABORT,'injected'); END")
            before=state(c)
            try:
                with self.assertRaises(sqlite3.IntegrityError): operation()
                self.assertEqual(state(c),before,name)
                EVENTS.append("SQL trigger "+name+": rollback identical")
            finally: c.execute("DROP TRIGGER injected")

    def test_idempotency(self):
        c=self.c; t=self.tag
        self.assertEqual(issue(c,t,key=t),t)
        before=state(c)
        self.assertEqual(issue(c,t,key=t),t)
        with self.assertRaises(ValueError): issue(c,t,key=t,payload="999")
        self.assertEqual(state(c),before)
        with self.assertRaises(sqlite3.IntegrityError): issue(c,t)
        self.assertEqual(state(c),before)
        # A failed transaction must not reserve the request key.
        other=t+"retry"
        with self.assertRaises(RuntimeError): issue(c,other,key=other,fail="commit")
        self.assertEqual(issue(c,other,key=other),other)
        self.assertEqual(issue(c,other,key=other),other)  # response lost after commit

    def test_concurrent(self):
        t=self.tag; issue(self.c,t)
        def race(ops):
            barrier=threading.Barrier(len(ops)); results=[]; lock=threading.Lock()
            def worker(fn):
                c=connect()
                try:
                    barrier.wait(timeout=10)
                    try: fn(c); result="success"
                    except (ValueError,sqlite3.Error) as e: result=type(e).__name__+": "+str(e)
                    with lock: results.append(result)
                finally: c.close()
            threads=[threading.Thread(target=worker,args=(fn,)) for fn in ops]
            for th in threads: th.start()
            for th in threads: th.join(15)
            self.assertTrue(all(not th.is_alive() for th in threads))
            self.assertEqual(len(results),len(ops))
            EVENTS.append(str(results))
            return results
        results=race([lambda c:payment(c,t,t+"a",8000),lambda c:payment(c,t,t+"b",8000)])
        self.assertEqual(results.count("success"),1)
        self.assertEqual(self.c.execute("SELECT sum(amount) FROM receipt WHERE invoice=?",(t,)).fetchone()[0],8000)
        for suffix in ("payment-first","cancel-first"):
            inv=t+suffix; issue(self.c,inv)
            results=race([lambda c:payment(c,inv,inv,10000),lambda c:cancel(c,inv)])
            self.assertEqual(results.count("success"),1)
            status=self.c.execute("SELECT status FROM invoice WHERE id=?",(inv,)).fetchone()[0]
            paid=self.c.execute("SELECT coalesce(sum(amount),0) FROM receipt WHERE invoice=?",(inv,)).fetchone()[0]
            self.assertIn((status,paid),[("PAID",10000),("CANCELLED",0)])
        dup=t+"-duplicate"
        results=race([lambda c:issue(c,dup),lambda c:issue(c,dup)])
        self.assertEqual(results.count("success"),1)
        self.assertEqual(self.c.execute("SELECT count(*) FROM invoice WHERE id=?",(dup,)).fetchone()[0],1)
        ref=t+"-ref"
        inv=t+"-ref-invoice"; issue(self.c,inv)
        results=race([lambda c:payment(c,inv,ref,100),lambda c:payment(c,inv,ref,100)])
        self.assertEqual(results.count("success"),1)
        self.assertEqual(self.c.execute("SELECT count(*),sum(amount) FROM receipt WHERE ref=?",(ref,)).fetchone(),(1,100))

    def test_ordered_races(self):
        for first in ("payment","cancel"):
            inv=self.tag+first; issue(self.c,inv)
            locked=threading.Event(); attempted=threading.Event(); release=threading.Event()
            results=[]
            def holder():
                c=connect()
                try:
                    c.execute("BEGIN IMMEDIATE")
                    locked.set()
                    if not release.wait(10): raise RuntimeError("barrier timeout")
                    if first=="payment":
                        c.execute("INSERT INTO receipt VALUES(?,?,?,?,?,?)",(inv,inv,inv,10000,STAMP,"SYN"))
                        c.execute("UPDATE invoice SET status='PAID' WHERE id=?",(inv,))
                        audit(c,inv,"ORDERED-PAY")
                    else:
                        c.execute("UPDATE invoice SET status='CANCELLED' WHERE id=?",(inv,))
                        audit(c,inv,"ORDERED-CANCEL")
                    c.execute("COMMIT"); results.append("committed")
                finally:
                    if c.in_transaction: c.execute("ROLLBACK")
                    c.close()
            def contender():
                c=connect()
                try:
                    if not locked.wait(10): raise RuntimeError("barrier timeout")
                    attempted.set()
                    try:
                        if first=="payment": cancel(c,inv)
                        else: payment(c,inv,inv,10000)
                        results.append("unexpected success")
                    except ValueError: results.append("rejected")
                finally: c.close()
            a=threading.Thread(target=holder); b=threading.Thread(target=contender)
            a.start(); b.start()
            try: self.assertTrue(attempted.wait(10))
            finally: release.set(); a.join(15); b.join(15)
            self.assertFalse(a.is_alive() or b.is_alive())
            self.assertCountEqual(results,["committed","rejected"])
            row=self.c.execute("SELECT status,(SELECT coalesce(sum(amount),0) FROM receipt WHERE invoice=invoice.id) FROM invoice WHERE id=?",(inv,)).fetchone()
            self.assertEqual(row,("PAID",10000) if first=="payment" else ("CANCELLED",0))
            EVENTS.append("ordered "+first+" first: "+str(row))

    def test_money(self):
        for n in (0,1,100,5500000,2**53-1,2**53,2**53+1,MAX):
            self.assertEqual(parse_wire(json.loads(json.dumps(wire(n)))),n)
            self.assertEqual(rupees(n).replace(".",""),str(n) if n>=100 else f"{n:03d}")
        self.assertEqual(add(1,99),100)
        self.assertEqual(amount(5500000)-amount(3000000),2500000)
        for fn in (lambda:amount(-1),lambda:amount(MAX+1),lambda:add(MAX,1),lambda:multiply(MAX,2),
                   lambda:parse_wire({"currency":"INR","amountPaise":"01"}),
                   lambda:parse_wire({"currency":"USD","amountPaise":"1"})):
            with self.assertRaises(ValueError): fn()
        f=io.StringIO(newline=""); csv.writer(f).writerow(['Synthetic, "fee"',rupees(MAX)])
        f.seek(0); self.assertEqual(next(csv.reader(f)),['Synthetic, "fee"',"92233720368547758.07"])


def main():
    global WORK,DB
    temp=Path(tempfile.gettempdir()).resolve()
    if temp.is_relative_to(ROOT) or ROOT.is_relative_to(temp):
        raise RuntimeError("Temporary root overlaps repository")
    for p in PROTECTED:
        if p.resolve().is_relative_to(temp): raise RuntimeError("Protected path in temp")
    WORK=Path(tempfile.mkdtemp(prefix="campusos-g5556-sqlite-")).resolve()
    DB=WORK/"prototype.db"
    fd=os.open(DB,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600); os.close(fd)
    check_path()
    c=connect()
    try:
        c.executescript(SCHEMA)
        print("DB",DB,"SQLite",sqlite3.sqlite_version,"journal",c.execute("PRAGMA journal_mode").fetchone()[0],
              "busy_timeout",c.execute("PRAGMA busy_timeout").fetchone()[0],flush=True)
    finally: c.close()
    result=unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(Prototype))
    print("EVENTS",json.dumps(EVENTS),flush=True)
    c=connect()
    try:
        print("FINAL", {t:len(rows) for t,rows in state(c).items()},
              "integrity",c.execute("PRAGMA integrity_check").fetchone()[0],
              "fk",c.execute("PRAGMA foreign_key_check").fetchall(),flush=True)
    finally: c.close()
    sys.exit(not result.wasSuccessful())


if __name__=="__main__":
    main()
