"""Generate or validate isolated G.4.6 facilities demonstrations."""
import argparse
from collections import Counter
from datetime import datetime, timedelta, timezone
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import uuid

ROOT = Path(__file__).resolve().parents[1]
DB = ROOT / 'prisma/g4_1_academic_disposable.db'
MANIFEST = DB.with_name(DB.name + '.manifest.json')
BACKUP = DB.with_name(DB.name + '.manifest.g4_5_v1.bak')
PENDING = DB.with_name(DB.name + '.manifest.g4_6.pending')
ORIGIN = 'INSTITUTIONAL_DEMONSTRATION'
VERSION = 'g4.6-v1'
NS = uuid.uuid5(uuid.NAMESPACE_URL, 'campusos-g4.6-2026')
IST = timezone(timedelta(hours=5, minutes=30))
TABLES = {
    'CampusResource': ['id','code','name','category','location','capacity','status','notes','createdAt','updatedAt'],
    'ResourceMaintenance': ['id','resourceId','title','description','status','reportedByUserId','scheduledDate','resolvedAt','createdAt','updatedAt'],
    'ResourceBooking': ['id','resourceId','academicYearId','requestedByUserId','purpose','startTime','endTime',
                        'status','approvedByUserId','decisionNotes','createdAt','updatedAt'],
}
CATEGORIES = {'CLASSROOM','KITCHEN_LAB','TRAINING_RESTAURANT','COMPUTER_LAB','AUDITORIUM','MEETING_ROOM','OTHER'}


def guard():
    if DB.resolve() != DB or DB.is_symlink() or not DB.is_file() or DB.stat().st_nlink != 1:
        raise RuntimeError('Unsafe disposable database')
    for name in ('dev.db','isolated_dev.db','isolated_test.db'):
        if DB.samefile(DB.parent / name):
            raise RuntimeError('Protected database alias')
    if MANIFEST.is_symlink() or not MANIFEST.is_file():
        raise RuntimeError('Unsafe manifest')


def uid(kind, key):
    return str(uuid.uuid5(NS, f'{VERSION}/{kind}/{key}'))


def fingerprint(rows):
    return hashlib.sha256(json.dumps(rows, sort_keys=True, separators=(',', ':')).encode()).hexdigest()


def read_rows(db, ids):
    rows = {}
    for table, cols in TABLES.items():
        rows[table] = []
        if len(ids[table]) != len(set(ids[table])):
            raise RuntimeError('Duplicate manifest IDs')
        for key in ids[table]:
            row = db.execute(f'SELECT {",".join(cols)} FROM {table} WHERE id=?', (key,)).fetchone()
            if row is None:
                raise RuntimeError(f'Missing {table} row')
            rows[table].append(row)
    return rows


def validate(db, batch):
    if batch['version'] != VERSION or batch['origin'] != ORIGIN:
        raise RuntimeError('Invalid batch provenance')
    rows = read_rows(db, batch['ids'])
    if fingerprint(rows) != batch['rowsSha256']:
        raise RuntimeError('Generated row fingerprint mismatch')
    if db.execute('PRAGMA integrity_check').fetchone()[0] != 'ok' or db.execute('PRAGMA foreign_key_check').fetchall():
        raise RuntimeError('Database integrity failure')
    resources = {}
    for key,code,name,category,location,capacity,status,notes,*_ in rows['CampusResource']:
        if not code.startswith('G46-DEMO-') or ORIGIN not in name or ORIGIN not in (notes or ''):
            raise RuntimeError('Resource provenance missing')
        if category not in CATEGORIES or status not in ('AVAILABLE','MAINTENANCE') or location is not None or capacity is not None:
            raise RuntimeError('Invalid resource metadata')
        resources[key] = status
    for key,resource,title,desc,status,actor,scheduled,resolved,*_ in rows['ResourceMaintenance']:
        if resource not in resources or ORIGIN not in title or ORIGIN not in (desc or ''):
            raise RuntimeError('Maintenance provenance or resource missing')
        if status not in ('OPEN','IN_PROGRESS') or scheduled is not None or resolved is not None:
            raise RuntimeError('Unexpected maintenance lifecycle')
    active = set()
    for key,resource,year,actor,purpose,start,end,status,approver,notes,*_ in rows['ResourceBooking']:
        bounds = db.execute('SELECT startDate,endDate FROM AcademicYear WHERE id=?', (year,)).fetchone()
        if resource not in resources or resources[resource] != 'AVAILABLE' or ORIGIN not in purpose:
            raise RuntimeError('Booking provenance or resource invalid')
        if status != 'PENDING' or approver is not None or notes is not None or not bounds or not bounds[0] <= start < end <= bounds[1]:
            raise RuntimeError('Invalid booking lifecycle or time')
        # Check pending demonstrations against all pending and approved bookings.
        if db.execute("""SELECT 1 FROM ResourceBooking WHERE resourceId=? AND id!=?
            AND status IN ('PENDING','APPROVED') AND startTime<? AND endTime>? LIMIT 1""",
            (resource,key,end,start)).fetchone():
            raise RuntimeError('Overlapping resource bookings')
        active.add(resource)
    return {
        'counts': {k:len(v) for k,v in rows.items()},
        'resourceCategories': dict(Counter(r[3] for r in rows['CampusResource'])),
        'resourceStatuses': dict(Counter(r[6] for r in rows['CampusResource'])),
        'maintenanceStatuses': dict(Counter(r[4] for r in rows['ResourceMaintenance'])),
        'bookingStatuses': dict(Counter(r[7] for r in rows['ResourceBooking'])),
    }


def validate_prior(db, manifest):
    import g4_1_academic_foundation as g41
    import g4_2_teaching_operations as g42
    import g4_3_examination_foundation as g43
    import g4_4_finance_demonstration as g44
    import g4_5_notices_calendar_demonstration as g45
    g41.validate(db, manifest)
    g42.validate(db, manifest['g4.2'])
    g43.validate(db, manifest['g4.3'], manifest)
    g44.validate(db, manifest['g4.4'], manifest)
    g45.validate(db, manifest['g4.5'])


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--database', required=True)
    args = parser.parse_args()
    if Path(args.database).absolute() != DB:
        raise SystemExit(f'Only {DB} is permitted')
    guard()
    manifest = json.loads(MANIFEST.read_text(encoding='utf-8'))
    if manifest.get('origin') != ORIGIN:
        raise RuntimeError('Invalid manifest origin')
    if 'g4.6' in manifest:
        with sqlite3.connect(DB.as_uri()+'?mode=ro', uri=True) as db:
            validate_prior(db, manifest)
            print('Replay validated:', json.dumps(validate(db, manifest['g4.6']), sort_keys=True))
        return
    if any(p.exists() or p.is_symlink() for p in (BACKUP, PENDING)):
        raise RuntimeError('G.4.6 backup or pending file exists; inspect before continuing')
    guard()
    db = sqlite3.connect(DB.as_uri()+'?mode=rw', uri=True)
    try:
        db.execute('PRAGMA foreign_keys=ON')
        db.execute('BEGIN IMMEDIATE')
        validate_prior(db, manifest)
        years = db.execute("SELECT id,startDate,endDate FROM AcademicYear WHERE isCurrent=1 AND status='ACTIVE'").fetchall()
        actor = db.execute("""SELECT id FROM UserAccount WHERE role='SYSTEM_ADMIN' AND isActive=1
            AND lower(email) LIKE '%demo%' ORDER BY id LIMIT 1""").fetchone()
        if len(years) != 1 or not actor:
            raise RuntimeError('Current year and existing demonstration administrator required')
        year,start,end = years[0]
        ids = {t:[] for t in TABLES}
        def insert(table, row):
            guard()
            cols = TABLES[table]
            db.execute(f'INSERT INTO {table} ({",".join(cols)}) VALUES ({",".join("?" for _ in cols)})', row)
            ids[table].append(row[0])

        inventory = [
            ('CLASSROOM','Teaching room A'), ('CLASSROOM','Teaching room B'),
            ('CLASSROOM','Seminar classroom'), ('KITCHEN_LAB','Culinary practice lab'),
            ('KITCHEN_LAB','Food preparation lab'), ('COMPUTER_LAB','Computing lab A'),
            ('COMPUTER_LAB','Computing lab B'), ('MEETING_ROOM','Coordination room'),
            ('MEETING_ROOM','Discussion room'), ('AUDITORIUM','Lecture auditorium'),
            ('TRAINING_RESTAURANT','Service practice restaurant'), ('OTHER','Shared projection kit'),
        ]
        resources = []
        for i,(category,label) in enumerate(inventory, 1):
            key = f'G46-DEMO-{i:03d}'
            resource = uid('resource', key)
            status = 'MAINTENANCE' if i in (5,7) else 'AVAILABLE'
            insert('CampusResource', [resource,key,f'{ORIGIN} | {label}',category,None,None,status,
                f'{ORIGIN}. Fictional inventory item; location and capacity unverified.',start,start])
            resources.append((resource,status))
        tickets = [
            (0,'Routine inspection','OPEN'), (1,'Furniture repair','OPEN'),
            (3,'Equipment inspection','OPEN'), (4,'Electrical inspection request','IN_PROGRESS'),
            (5,'Equipment maintenance request','OPEN'), (6,'General maintenance request','IN_PROGRESS'),
            (7,'Furniture adjustment','OPEN'), (11,'Projection equipment check','OPEN'),
        ]
        for index,title,status in tickets:
            resource = resources[index][0]
            insert('ResourceMaintenance', [uid('maintenance',title),resource,f'{ORIGIN} | {title}',
                f'{ORIGIN}. Fictional maintenance request; no contractor visit or certification recorded.',
                status,actor[0],None,None,start,start])

        # Timed requests on distinct weekdays, never a confirmed reservation.
        base = datetime.fromtimestamp(start/1000, IST).replace(hour=10,minute=0,second=0,microsecond=0) + timedelta(days=21)
        while base.weekday() >= 5:
            base += timedelta(days=1)
        available = [r for r,status in resources if status == 'AVAILABLE']
        purposes = ['Academic discussion','Teaching preparation','Practical learning demonstration',
                    'Faculty coordination','Student project review']
        for i,resource in enumerate(available):
            for j in range(2):
                slot = base + timedelta(days=i*2+j)
                while slot.weekday() >= 5:
                    slot += timedelta(days=1)
                # The same resource gets separate weeks even if a weekend shifts a slot.
                slot += timedelta(weeks=j)
                begin = int(slot.timestamp()*1000)
                finish = begin + (45 + (i+j)%3*15)*60000
                if finish > end:
                    raise RuntimeError('Booking outside academic year')
                insert('ResourceBooking', [uid('booking',f'{resource}/{j}'),resource,year,actor[0],
                    f'{ORIGIN} | {purposes[(i+j)%len(purposes)]} (fictional request)',
                    begin,finish,'PENDING',None,None,start,start])
        batch = {'version':VERSION,'origin':ORIGIN,'ids':ids}
        batch['rowsSha256'] = fingerprint(read_rows(db, ids))
        result = validate(db, batch)
        manifest['g4.6'] = batch
        with BACKUP.open('xb') as f:
            f.write(MANIFEST.read_bytes())
        with PENDING.open('x', encoding='utf-8') as f:
            json.dump(manifest, f, indent=2)
            f.write('\n')
        guard()
        db.commit()
        os.replace(PENDING, MANIFEST)
        print('Generated:', json.dumps(result, sort_keys=True))
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == '__main__':
    main()
