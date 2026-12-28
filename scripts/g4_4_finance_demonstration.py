"""Generate isolated G.4.4 ledger examples. All arithmetic uses integer paise."""
import argparse
from collections import Counter
from decimal import Decimal, ROUND_HALF_UP
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import uuid

ROOT = Path(__file__).resolve().parents[1]
DB = ROOT / 'prisma/g4_1_academic_disposable.db'
MANIFEST = DB.with_name(DB.name + '.manifest.json')
BACKUP = DB.with_name(DB.name + '.manifest.g4_3_v1.bak')
ORIGIN = 'INSTITUTIONAL_DEMONSTRATION'
VERSION = 'g4.4-v1'
NS = uuid.uuid5(uuid.NAMESPACE_URL, 'campusos-g4.4-2026')
TABLES = {
    'FeeStructure': ['id','academicYearId','programmeId','semesterNumber','name','totalAmount','isActive','createdAt','updatedAt'],
    'FeeHead': ['id','feeStructureId','headName','amount','isOptional','createdAt','updatedAt'],
    'StudentFeeInvoice': ['id','invoiceNumber','studentId','enrolmentId','feeStructureId','totalDemand','dueDate','status','remarks','generatedById','createdAt','updatedAt'],
    'FeeReceipt': ['id','receiptNumber','invoiceId','studentId','amountPaid','paymentDate','paymentMethod','transactionReference','payerName','remarks','collectedById','createdAt','updatedAt'],
    'FinanceAuditLog': ['id','entityType','entityId','action','actorId','actorRole','justification','beforeJson','afterJson','createdAt'],
}


def guard():
    if DB.resolve()!=DB or DB.is_symlink() or not DB.is_file() or DB.stat().st_nlink!=1:
        raise RuntimeError('Unsafe disposable database')
    if any(DB.samefile(DB.parent / n) for n in ('dev.db','isolated_dev.db','isolated_test.db')):
        raise RuntimeError('Protected database alias')
    if MANIFEST.is_symlink() or not MANIFEST.is_file():
        raise RuntimeError('Unsafe manifest')


def paise(value):
    # Match positive monetary rounding at two decimal places, half up.
    return int((Decimal(str(value))*100).quantize(Decimal('1'), rounding=ROUND_HALF_UP))


def rupees(value):
    if not isinstance(value, int) or value < 0:
        raise ValueError('Expected nonnegative integer paise')
    return float(Decimal(value)/100)


def uid(kind, key):
    return str(uuid.uuid5(NS, f'{VERSION}/{kind}/{key}'))


def fingerprint(rows):
    return hashlib.sha256(json.dumps(rows, sort_keys=True, separators=(',', ':')).encode()).hexdigest()


def read_rows(db, ids):
    result = {}
    for table, cols in TABLES.items():
        result[table] = []
        for key in ids[table]:
            row = db.execute(f'SELECT {",".join(cols)} FROM {table} WHERE id=?', (key,)).fetchone()
            if row is None:
                raise RuntimeError(f'Missing {table} record')
            result[table].append(list(row))
    return result


def validate(db, batch, manifest):
    if batch['version']!=VERSION or batch['origin']!=ORIGIN:
        raise RuntimeError('Invalid batch provenance')
    rows = read_rows(db, batch['ids'])
    if fingerprint(rows)!=batch['rowsSha256']:
        raise RuntimeError('Generated row fingerprint mismatch')
    if db.execute('PRAGMA integrity_check').fetchone()[0]!='ok' or db.execute('PRAGMA foreign_key_check').fetchall():
        raise RuntimeError('Database integrity failure')
    students = set(manifest['studentIds'])
    totals = Counter()
    for inv in rows['StudentFeeInvoice']:
        link = db.execute('''SELECT e.studentId,e.academicYearId,e.programmeId,s.semesterNumber,
            f.academicYearId,f.programmeId,f.semesterNumber,e.status FROM Enrolment e
            JOIN Semester s ON s.id=e.semesterId JOIN FeeStructure f ON f.id=? WHERE e.id=?''', (inv[4],inv[3])).fetchone()
        if not link or inv[2] not in students or link[0]!=inv[2] or link[1:4]!=link[4:7] or link[7]!='ENROLLED':
            raise RuntimeError('Invalid invoice enrolment or structure')
        heads = db.execute('SELECT amount FROM FeeHead WHERE feeStructureId=?', (inv[4],)).fetchall()
        structure = db.execute('SELECT totalAmount FROM FeeStructure WHERE id=?', (inv[4],)).fetchone()[0]
        demand = paise(inv[5])
        if not heads or sum(paise(h[0]) for h in heads)!=demand or paise(structure)!=demand:
            raise RuntimeError('Invoice component mismatch')
        receipts = db.execute('SELECT studentId,amountPaid FROM FeeReceipt WHERE invoiceId=?', (inv[0],)).fetchall()
        if any(s!=inv[2] or paise(v)<=0 for s,v in receipts):
            raise RuntimeError('Invalid payment')
        paid = sum(paise(v) for _,v in receipts)
        status = 'PAID' if paid==demand else 'PARTIALLY_PAID' if paid else 'PENDING'
        if paid>demand or inv[7]!=status:
            raise RuntimeError('Invoice balance or status mismatch')
        totals['demandPaise'] += demand
        totals['paidPaise'] += paid
        totals['outstandingPaise'] += demand-paid
        totals[status] += 1
    if totals['demandPaise']!=totals['paidPaise']+totals['outstandingPaise']:
        raise RuntimeError('Ledger totals mismatch')
    return dict(totals)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--database', required=True)
    args = parser.parse_args()
    if Path(args.database).absolute()!=DB:
        raise SystemExit(f'Only {DB} is permitted')
    guard()
    manifest = json.loads(MANIFEST.read_text(encoding='utf-8'))
    if manifest.get('origin')!=ORIGIN or 'g4.3' not in manifest:
        raise RuntimeError('Prior manifest required')
    if manifest.get('g4.4'):
        with sqlite3.connect(DB.as_uri()+'?mode=ro', uri=True) as db:
            print('Replay validated:', validate(db,manifest['g4.4'],manifest))
        return
    if BACKUP.exists() or BACKUP.is_symlink():
        raise RuntimeError('Previous manifest backup exists')
    db = sqlite3.connect(DB.as_uri()+'?mode=rw', uri=True)
    try:
        import g4_3_examination_foundation as prior
        guard()
        db.execute('PRAGMA foreign_keys=ON')
        db.execute('BEGIN IMMEDIATE')
        prior.validate(db,manifest['g4.3'],manifest)
        year = db.execute("SELECT id,code,startDate,endDate FROM AcademicYear WHERE isCurrent=1 AND status='ACTIVE'").fetchall()
        if len(year)!=1:
            raise RuntimeError('One current year required')
        year_id, code, stamp, end = year[0]
        actor = db.execute("SELECT id,role FROM UserAccount WHERE role='SYSTEM_ADMIN' AND isActive=1 AND lower(email) LIKE '%demo%' ORDER BY id LIMIT 1").fetchone()
        if not actor:
            raise RuntimeError('Demonstration account required for audit attribution')
        ids = {t:[] for t in TABLES}
        def insert(table, row):
            guard()
            cols = TABLES[table]
            db.execute(f'INSERT INTO {table} ({",".join(cols)}) VALUES ({",".join("?" for _ in cols)})',row)
            ids[table].append(row[0])

        def audit(kind, entity, action):
            insert('FinanceAuditLog',[uid('audit',f'{kind}/{entity}/{action}'),kind,entity,action,actor[0],actor[1],
                'INSTITUTIONAL_DEMONSTRATION synthetic generation',None,None,stamp])

        # Continue the repository's year-specific number format and sequence.
        seq = {}
        for kind,table,column in [('INVOICE','StudentFeeInvoice','invoiceNumber'),('RECEIPT','FeeReceipt','receiptNumber')]:
            prefix = ('INV' if kind=='INVOICE' else 'REC')+'-'+code.upper()+'-'
            numbers = [int(n[len(prefix):]) for (n,) in db.execute(f'SELECT {column} FROM {table}')
                       if n.startswith(prefix) and n[len(prefix):].isdigit()]
            old = db.execute('SELECT lastSequence FROM FinanceSequence WHERE docType=? AND academicYearCode=?',(kind,code)).fetchone()
            seq[kind] = max(numbers+[old[0] if old else 0])

        def number(kind):
            seq[kind]+=1
            prefix = 'INV' if kind=='INVOICE' else 'REC'
            return f'{prefix}-{code.upper()}-{seq[kind]:0{4 if kind=="INVOICE" else 6}d}'

        students = set(manifest['studentIds'])
        enrolments = [r for r in db.execute('''SELECT e.id,e.studentId,e.programmeId,s.semesterNumber FROM Enrolment e
            JOIN Semester s ON s.id=e.semesterId WHERE e.academicYearId=? AND e.status='ENROLLED'
            ORDER BY e.programmeId,s.semesterNumber,e.studentId''',(year_id,)) if r[1] in students]
        if not enrolments:
            raise RuntimeError('No demonstration enrolments')
        structures = {}
        for enrol,student,programme,semester in enrolments:
            key = (programme,semester)
            if key not in structures:
                existing = db.execute('SELECT id,totalAmount FROM FeeStructure WHERE academicYearId=? AND programmeId=? AND semesterNumber=?', (year_id,*key)).fetchone()
                if existing:
                    structure, total = existing[0], paise(existing[1])
                    heads = db.execute('SELECT amount FROM FeeHead WHERE feeStructureId=?',(structure,)).fetchall()
                    if not heads or sum(paise(h[0]) for h in heads)!=total:
                        raise RuntimeError('Existing fee structure does not reconcile')
                else:
                    structure = uid('structure',f'{programme}/{semester}')
                    # Fictional amounts, stored in paise until persistence.
                    amounts = [3500000 + semester*12500, 450025, 175000]
                    total = sum(amounts)
                    insert('FeeStructure',[structure,year_id,programme,semester,f'DEMO • {code} semester {semester}',rupees(total),1,stamp,stamp])
                    for label,amount in zip(('Tuition','Practical resources','Assessment services'),amounts):
                        insert('FeeHead',[uid('head',structure+'/'+label),structure,'DEMO '+label,rupees(amount),0,stamp,stamp])
                    audit('FEE_STRUCTURE',structure,'CREATE')
                structures[key]=(structure,total)
            structure,total = structures[key]
            invoice = uid('invoice',enrol)
            idx = len(ids['StudentFeeInvoice'])
            scenario = idx%3
            paid = total if scenario==0 else total//2 if scenario==1 else 0
            status = 'PAID' if paid==total else 'PARTIALLY_PAID' if paid else 'PENDING'
            insert('StudentFeeInvoice',[invoice,number('INVOICE'),student,enrol,structure,rupees(total),end,status,
                'INSTITUTIONAL_DEMONSTRATION fictional invoice',None,stamp,stamp])
            audit('INVOICE',invoice,'GENERATE_INVOICE')
            if paid:
                receipt = uid('receipt',invoice)
                method = ['UPI','NEFT_RTGS','CASH','CARD'][idx%4]
                insert('FeeReceipt',[receipt,number('RECEIPT'),invoice,student,rupees(paid),stamp,method,
                    'DEMO-'+receipt,None,'INSTITUTIONAL_DEMONSTRATION; fictional payment, no bank confirmation',actor[0],stamp,stamp])
                audit('RECEIPT',receipt,'ISSUE_RECEIPT')
        # The shared sequence is advanced only for numbers issued in this transaction.
        for kind,last in seq.items():
            guard()
            db.execute('''INSERT INTO FinanceSequence(id,docType,academicYearCode,lastSequence,updatedAt) VALUES (?,?,?,?,?)
                ON CONFLICT(docType,academicYearCode) DO UPDATE SET lastSequence=excluded.lastSequence,updatedAt=excluded.updatedAt''',
                (uid('sequence',kind+'/'+code),kind,code,last,stamp))
        batch = {'version':VERSION,'origin':ORIGIN,'ids':ids,'sequences':seq}
        batch['rowsSha256']=fingerprint(read_rows(db,ids))
        totals = validate(db,batch,manifest)
        manifest['g4.4']=batch
        with BACKUP.open('xb') as f:
            f.write(MANIFEST.read_bytes())
        temp=MANIFEST.with_name(MANIFEST.name+'.g44.pending')
        with temp.open('x',encoding='utf-8') as f:
            json.dump(manifest,f,indent=2)
            f.write('\n')
        guard()
        db.commit()
        os.replace(temp,MANIFEST)
        print('Generated:',{k:len(v) for k,v in ids.items()},'totals:',totals)
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__=='__main__':
    main()
