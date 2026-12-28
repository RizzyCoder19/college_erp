"""Create or validate isolated G.4.5 draft communication and calendar examples."""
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
BACKUP = DB.with_name(DB.name + '.manifest.g4_4_v1.bak')
PENDING = DB.with_name(DB.name + '.manifest.g4_5.pending')
ORIGIN = 'INSTITUTIONAL_DEMONSTRATION'
VERSION = 'g4.5-v1'
NS = uuid.uuid5(uuid.NAMESPACE_URL, 'campusos-g4.5-2026')
IST = timezone(timedelta(hours=5, minutes=30))
TABLES = {
    'InstitutionalNotice': ['id','academicYearCode','title','content','category','priority',
        'targetAudience','departmentId','programmeId','status','authorUserId','authorStaffId',
        'authorNameSnapshot','authorTitleSnapshot','requiresAcknowledgement','createdAt','updatedAt'],
    'AcademicEvent': ['id','academicYearId','academicTermId','departmentId','targetAudience',
        'eventType','title','description','location','startDate','endDate','isAllDay','status',
        'createdById','createdAt','updatedAt'],
}


def guard():
    if DB.resolve() != DB or DB.is_symlink() or not DB.is_file() or DB.stat().st_nlink != 1:
        raise RuntimeError('Unsafe disposable database')
    for name in ('dev.db', 'isolated_dev.db', 'isolated_test.db'):
        if DB.samefile(DB.parent / name):
            raise RuntimeError('Disposable database aliases a protected database')
    if MANIFEST.is_symlink() or not MANIFEST.is_file():
        raise RuntimeError('Unsafe manifest')


def uid(kind, key):
    return str(uuid.uuid5(NS, f'{VERSION}/{kind}/{key}'))


def fingerprint(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(',', ':')).encode()).hexdigest()


def read_rows(db, ids):
    rows = {}
    for table, cols in TABLES.items():
        rows[table] = []
        for key in ids[table]:
            row = db.execute(f'SELECT {",".join(cols)} FROM {table} WHERE id=?', (key,)).fetchone()
            if row is None:
                raise RuntimeError(f'Missing {table} record')
            rows[table].append(list(row))
    return rows


def validate(db, batch):
    if batch['version'] != VERSION or batch['origin'] != ORIGIN:
        raise RuntimeError('Invalid batch provenance')
    rows = read_rows(db, batch['ids'])
    if fingerprint(rows) != batch['rowsSha256']:
        raise RuntimeError('Generated row fingerprint mismatch')
    if db.execute('PRAGMA integrity_check').fetchone()[0] != 'ok' or db.execute('PRAGMA foreign_key_check').fetchall():
        raise RuntimeError('Database integrity failure')
    for n in rows['InstitutionalNotice']:
        key, year, title, content, category, priority, audience, dept, prog, status = n[:10]
        if status != 'DRAFT' or ORIGIN not in title or ORIGIN not in content or priority != 'NORMAL':
            raise RuntimeError('Notice is not a labelled draft')
        if category not in ('ACADEMIC','ADMINISTRATIVE','EXAMINATION','EVENT'):
            raise RuntimeError('Invalid notice category')
        if not db.execute('SELECT 1 FROM AcademicYear WHERE code=?', (year,)).fetchone():
            raise RuntimeError('Invalid notice year')
        if audience == 'DEPARTMENT_SCOPED':
            valid = dept and not prog and db.execute("SELECT 1 FROM Department WHERE id=? AND status='ACTIVE'", (dept,)).fetchone()
        elif audience == 'PROGRAMME_SCOPED':
            valid = prog and not dept and db.execute("SELECT 1 FROM Programme WHERE id=? AND status='ACTIVE'", (prog,)).fetchone()
        else:
            valid = audience in ('CAMPUS_WIDE','STUDENTS_ONLY','FACULTY_ONLY') and not dept and not prog
        if not valid or db.execute('''SELECT 1 FROM InstitutionalNotice WHERE id=? AND
            (noticeNumber IS NOT NULL OR publishedAt IS NOT NULL OR publishedById IS NOT NULL
             OR publisherNameSnapshot IS NOT NULL OR publisherTitleSnapshot IS NOT NULL
             OR archivedAt IS NOT NULL OR archivedById IS NOT NULL OR predecessorId IS NOT NULL)''', (key,)).fetchone():
            raise RuntimeError('Invalid notice scope or lifecycle')
        for table in ('NoticeAcknowledgement','NoticeReadReceipt'):
            if db.execute(f'SELECT 1 FROM {table} WHERE noticeId=?', (key,)).fetchone():
                raise RuntimeError('Unexpected notice interaction')
    for e in rows['AcademicEvent']:
        key, year, term, dept, audience, kind, title, desc, location, start, end, all_day, status = e[:13]
        if status != 'DRAFT' or ORIGIN not in title or ORIGIN not in (desc or '') or location is not None or start >= end:
            raise RuntimeError('Event is not a labelled unbooked draft')
        bounds = db.execute('''SELECT y.startDate,y.endDate,t.startDate,t.endDate FROM AcademicYear y
            JOIN AcademicTerm t ON t.academicYearId=y.id WHERE y.id=? AND t.id=?''', (year,term)).fetchone()
        if not bounds or not (bounds[0] <= start < end <= bounds[1] and bounds[2] <= start < end <= bounds[3]):
            raise RuntimeError('Event outside its academic year or term')
        if not ((audience == 'CAMPUS_WIDE' and dept is None) or
                (audience == 'DEPARTMENT_SCOPED' and dept and db.execute(
                    "SELECT 1 FROM Department WHERE id=? AND status='ACTIVE'", (dept,)).fetchone())):
            raise RuntimeError('Invalid event audience')
        if db.execute('''SELECT 1 FROM AcademicEvent WHERE id=? AND
            (cancelledAt IS NOT NULL OR cancelledById IS NOT NULL OR cancellationReason IS NOT NULL)''', (key,)).fetchone():
            raise RuntimeError('Unexpected event cancellation')
        if kind not in ('EXAMINATION','CULINARY_WORKSHOP','GUEST_LECTURE','INSTITUTIONAL_EVENT') or all_day:
            raise RuntimeError('Invalid event type or duration mode')
    return {
        'counts': {k: len(v) for k,v in rows.items()},
        'noticeCategories': dict(Counter(n[4] for n in rows['InstitutionalNotice'])),
        'noticeAudiences': dict(Counter(n[6] for n in rows['InstitutionalNotice'])),
        'eventTypes': dict(Counter(e[5] for e in rows['AcademicEvent'])),
        'eventAudiences': dict(Counter(e[4] for e in rows['AcademicEvent'])),
        'statuses': dict(Counter(n[9] for n in rows['InstitutionalNotice']) + Counter(e[12] for e in rows['AcademicEvent'])),
    }


def validate_prior(db, manifest):
    import g4_1_academic_foundation as g41
    import g4_2_teaching_operations as g42
    import g4_3_examination_foundation as g43
    import g4_4_finance_demonstration as g44
    if manifest.get('origin') != ORIGIN:
        raise RuntimeError('Unexpected manifest origin')
    g41.validate(db, manifest)
    g42.validate(db, manifest['g4.2'])
    g43.validate(db, manifest['g4.3'], manifest)
    g44.validate(db, manifest['g4.4'], manifest)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--database', required=True)
    args = parser.parse_args()
    if Path(args.database).absolute() != DB:
        raise SystemExit(f'Only {DB} is permitted')
    guard()
    manifest = json.loads(MANIFEST.read_text(encoding='utf-8'))
    if 'g4.5' in manifest:
        with sqlite3.connect(DB.as_uri() + '?mode=ro', uri=True) as db:
            validate_prior(db, manifest)
            print('Replay validated:', json.dumps(validate(db, manifest['g4.5']), sort_keys=True))
        return
    if any(p.exists() or p.is_symlink() for p in (BACKUP, PENDING)):
        raise RuntimeError('G.4.5 backup or pending file already exists; inspect before continuing')
    guard()
    db = sqlite3.connect(DB.as_uri() + '?mode=rw', uri=True)
    try:
        db.execute('PRAGMA foreign_keys=ON')
        db.execute('BEGIN IMMEDIATE')
        validate_prior(db, manifest)
        years = db.execute("SELECT id,code,startDate,endDate FROM AcademicYear WHERE isCurrent=1 AND status='ACTIVE'").fetchall()
        if len(years) != 1:
            raise RuntimeError('One current academic year required')
        year_id, code, year_start, year_end = years[0]
        actor = db.execute("""SELECT u.id,u.fullName,u.staffId,s.fullName,s.designation FROM UserAccount u
            LEFT JOIN Staff s ON s.id=u.staffId WHERE u.role='SYSTEM_ADMIN' AND u.isActive=1
            AND lower(u.email) LIKE '%demo%' ORDER BY u.id LIMIT 1""").fetchone()
        if not actor:
            raise RuntimeError('Existing demonstration administrator required')
        actor_id, account_name, staff_id, staff_name, designation = actor
        departments = db.execute("SELECT id,code FROM Department WHERE status='ACTIVE' AND code!='ADM' ORDER BY code").fetchall()
        programmes = db.execute("""SELECT p.id,p.code FROM Programme p JOIN Department d ON d.id=p.departmentId
            WHERE p.status='ACTIVE' AND d.status='ACTIVE' ORDER BY p.code""").fetchall()
        terms = db.execute('''SELECT id,startDate,endDate FROM AcademicTerm WHERE academicYearId=?
            AND id NOT LIKE 'demo-%' ORDER BY startDate''', (year_id,)).fetchall()
        if not departments or not programmes or not terms:
            raise RuntimeError('Active departments, programmes and terms required')
        ids = {t: [] for t in TABLES}
        def insert(table, row):
            guard()
            cols = TABLES[table]
            db.execute(f'INSERT INTO {table} ({",".join(cols)}) VALUES ({",".join("?" for _ in cols)})', row)
            ids[table].append(row[0])

        templates = [
            ('Academic schedule overview','ACADEMIC','CAMPUS_WIDE','Illustrates a draft academic schedule update.'),
            ('Academic resource guide','ACADEMIC','CAMPUS_WIDE','Illustrates a draft guide to academic learning resources.'),
            ('Student information digest','ADMINISTRATIVE','CAMPUS_WIDE','Illustrates a draft general information digest.'),
            ('Assignment submission reminder','ACADEMIC','STUDENTS_ONLY','Illustrates a draft assignment reminder without an official deadline.'),
            ('Examination preparation guide','EXAMINATION','STUDENTS_ONLY','Illustrates a draft examination preparation guide without decisions or dates.'),
            ('Internal assessment preparation','EXAMINATION','STUDENTS_ONLY','Illustrates a draft internal assessment preparation reminder.'),
            ('Faculty coordination note','ACADEMIC','FACULTY_ONLY','Illustrates a draft faculty coordination note.'),
            ('Teaching resource discussion','ACADEMIC','FACULTY_ONLY','Illustrates a draft discussion of teaching resources.'),
            ('Assessment coordination note','EXAMINATION','FACULTY_ONLY','Illustrates a draft assessment coordination note.'),
        ]
        for i, (title, category, audience, content) in enumerate(templates):
            insert('InstitutionalNotice', [uid('notice',f'general/{i}'),code,f'{ORIGIN} | {title}',
                f'{ORIGIN}. {content} Fictional example only.',category,'NORMAL',audience,None,None,'DRAFT',
                actor_id,staff_id if staff_name else None,staff_name or account_name,designation if staff_name else None,0,year_start,year_start])
        for i, (dept, label) in enumerate(departments):
            insert('InstitutionalNotice', [uid('notice','department/'+label),code,f'{ORIGIN} | {label} coordination',
                f'{ORIGIN}. Fictional draft of a departmental academic coordination note.', 'ACADEMIC','NORMAL',
                'DEPARTMENT_SCOPED',dept,None,'DRAFT',actor_id,staff_id if staff_name else None,
                staff_name or account_name,designation if staff_name else None,0,year_start,year_start])
        for prog, label in programmes:
            insert('InstitutionalNotice', [uid('notice','programme/'+label),code,f'{ORIGIN} | {label} assignment guide',
                f'{ORIGIN}. Fictional draft of a programme assignment guide, with no official deadline.', 'ACADEMIC','NORMAL',
                'PROGRAMME_SCOPED',None,prog,'DRAFT',actor_id,staff_id if staff_name else None,
                staff_name or account_name,designation if staff_name else None,0,year_start,year_start])

        event_templates = [
            ('Academic learning forum','INSTITUTIONAL_EVENT',75),
            ('Examination preparation workshop','EXAMINATION',60),
            ('Assignment discussion','INSTITUTIONAL_EVENT',45),
            ('Academic guest lecture','GUEST_LECTURE',90),
        ]
        def add_event(key, title, kind, minutes, dept, index):
            term, begin, finish = terms[index % len(terms)]
            # Place timed examples on weekdays inside the term, in local time.
            first = datetime.fromtimestamp(max(begin,year_start)/1000, IST) + timedelta(days=14 + (index//len(terms))*7)
            first = first.replace(hour=10,minute=0,second=0,microsecond=0)
            while first.weekday() >= 5:
                first += timedelta(days=1)
            start = int(first.timestamp()*1000)
            end = start + minutes*60000
            if end > min(finish,year_end):
                raise RuntimeError('Term too short for demonstration event')
            insert('AcademicEvent', [uid('event',key),year_id,term,dept,
                'DEPARTMENT_SCOPED' if dept else 'CAMPUS_WIDE',kind,f'{ORIGIN} | {title}',
                f'{ORIGIN}. Fictional draft activity for workflow demonstration. No venue or booking is confirmed.',
                None,start,end,0,'DRAFT',actor_id,year_start,year_start])
        for i, (title,kind,minutes) in enumerate(event_templates):
            add_event(f'campus/{i}',title,kind,minutes,None,i)
        for i, (dept,label) in enumerate(departments):
            for j, (title,kind,minutes) in enumerate([
                ('Faculty coordination','INSTITUTIONAL_EVENT',45),
                ('Assessment preparation','EXAMINATION',60),
                ('Practical learning workshop','CULINARY_WORKSHOP' if label=='CUL' else 'INSTITUTIONAL_EVENT',90),
            ]):
                add_event(f'department/{label}/{j}',f'{label} {title}',kind,minutes,dept,4+i*3+j)
        batch = {'version': VERSION, 'origin': ORIGIN, 'ids': ids}
        batch['rowsSha256'] = fingerprint(read_rows(db, ids))
        result = validate(db, batch)
        manifest['g4.5'] = batch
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
