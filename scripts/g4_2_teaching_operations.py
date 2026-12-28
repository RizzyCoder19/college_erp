"""Extend only the G.4.1 disposable database with a reproducible teaching batch."""
import argparse
import hashlib
import json
import os
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path
import sqlite3
import uuid

ROOT = Path(__file__).resolve().parents[1]
DB = ROOT / 'prisma/g4_1_academic_disposable.db'
MANIFEST = DB.with_name(DB.name + '.manifest.json')
BACKUP = DB.with_name(DB.name + '.manifest.g4_1_v1.bak')
VERSION = 'g4.2-v1'
ORIGIN = 'INSTITUTIONAL_DEMONSTRATION'
NS = uuid.uuid5(uuid.NAMESPACE_URL, 'campusos-g4.2-2026')
DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY']
SLOTS = ['09:00', '10:15', '11:30', '13:30', '14:45', '16:00']
TABLES = {
    'TeachingAssignment': ['id','academicYearId','staffId','subjectId','divisionId','weeklyHours','createdAt','updatedAt'],
    'TimetableEntry': ['id','academicYearId','semesterId','divisionId','subjectId','teachingAssignmentId','dayOfWeek','startTime','endTime','room','sessionType','status','createdAt','updatedAt'],
    'AttendanceSession': ['id','academicYearId','timetableEntryId','semesterId','divisionId','subjectId','facultyId','sessionDate','startTime','endTime','sessionType','status','recordedById','createdAt','updatedAt'],
    'AttendanceRecord': ['id','sessionId','studentId','enrolmentId','status','markedAt','createdAt','updatedAt'],
}


def guard():
    if DB.resolve() != DB or DB.is_symlink() or not DB.is_file() or DB.stat().st_nlink != 1:
        raise RuntimeError('Unsafe disposable path')
    for name in ('dev.db', 'isolated_dev.db', 'isolated_test.db'):
        if DB.samefile(DB.parent / name):
            raise RuntimeError('Disposable aliases protected database')
    if MANIFEST.is_symlink():
        raise RuntimeError('Linked manifest refused')


def uid(kind, key):
    return str(uuid.uuid5(NS, f'{VERSION}/{kind}/{key}'))


def fingerprint(rows):
    return hashlib.sha256(json.dumps(rows, sort_keys=True, separators=(',', ':')).encode()).hexdigest()


def end_time(start, hours):
    dt = datetime.strptime(start, '%H:%M') + timedelta(hours=hours)
    return dt.strftime('%H:%M')


def overlap(a, b, c, d):
    return a < d and c < b


def read_generated(db, section):
    result = {}
    for table, cols in TABLES.items():
        ids = section['ids'][table]
        rows = []
        for key in ids:
            row = db.execute(f'SELECT {",".join(cols)} FROM {table} WHERE id=?', (key,)).fetchone()
            if row is None:
                raise RuntimeError(f'Missing manifest record in {table}')
            rows.append(list(row))
        result[table] = rows
    return result


def validate(db, section):
    if section['version'] != VERSION or section['origin'] != ORIGIN:
        raise RuntimeError('Unexpected batch provenance')
    rows = read_generated(db, section)
    if fingerprint(rows) != section['rowsSha256']:
        raise RuntimeError('Generated records differ from manifest')
    if db.execute('PRAGMA integrity_check').fetchone()[0] != 'ok' or db.execute('PRAGMA foreign_key_check').fetchall():
        raise RuntimeError('Database integrity failure')
    bad = db.execute("""SELECT count(*) FROM AttendanceRecord r JOIN AttendanceSession s ON s.id=r.sessionId
        JOIN Enrolment e ON e.id=r.enrolmentId WHERE s.id IN (SELECT id FROM AttendanceSession WHERE status='DRAFT')
        AND (r.studentId!=e.studentId OR s.academicYearId!=e.academicYearId OR s.semesterId!=e.semesterId
        OR s.divisionId!=e.divisionId OR e.status!='ENROLLED')""").fetchone()[0]
    if bad:
        raise RuntimeError('Attendance enrolment mismatch')
    slots = db.execute("""SELECT t.id,t.dayOfWeek,t.startTime,t.endTime,t.room,t.semesterId,t.divisionId,
        a.staffId,t.academicYearId,t.subjectId,a.subjectId,a.divisionId,a.academicYearId,s.semesterId,d.semesterId
        FROM TimetableEntry t JOIN TeachingAssignment a ON a.id=t.teachingAssignmentId
        JOIN Subject s ON s.id=t.subjectId LEFT JOIN Division d ON d.id=t.divisionId
        WHERE t.status='ACTIVE'""").fetchall()
    generated = set(section['ids']['TimetableEntry'])
    for i, a in enumerate(slots):
        if a[0] in generated and (not a[8] or a[9]!=a[10] or a[6]!=a[11] or a[8]!=a[12] or a[5]!=a[13] or a[5]!=a[14]):
            raise RuntimeError('Timetable relationship mismatch')
        for b in slots[i+1:]:
            if not ({a[0], b[0]} & generated) or a[1]!=b[1] or not overlap(a[2],a[3],b[2],b[3]):
                continue
            if a[7]==b[7] or (a[4] and b[4] and a[4].strip().lower()==b[4].strip().lower()) or (a[5]==b[5] and (not a[6] or not b[6] or a[6]==b[6])):
                raise RuntimeError('Timetable collision involving generated slot')
    for row in rows['AttendanceSession']:
        if row[11] != 'DRAFT':
            raise RuntimeError('Attendance must remain draft')
    return rows


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--database', required=True)
    args = parser.parse_args()
    if Path(args.database).absolute() != DB:
        raise SystemExit(f'Only {DB} is permitted')
    guard()
    manifest = json.loads(MANIFEST.read_text(encoding='utf-8'))
    if manifest.get('version')!='g4.1-v1' or manifest.get('origin')!=ORIGIN:
        raise RuntimeError('G.4.1 manifest required')
    if manifest.get('g4.2'):
        with sqlite3.connect(DB.as_uri()+'?mode=ro', uri=True) as db:
            validate(db, manifest['g4.2'])
        print('Replay validated without writes:', {k:len(v) for k,v in manifest['g4.2']['ids'].items()})
        return
    if BACKUP.exists() or BACKUP.is_symlink():
        raise RuntimeError('Manifest backup already exists; inspect before proceeding')
    db = sqlite3.connect(DB.as_uri()+'?mode=rw', uri=True)
    db.execute('PRAGMA foreign_keys=ON')
    try:
        guard()
        db.execute('BEGIN IMMEDIATE')
        for key, table in (('studentIds','Student'),('staffIds','Staff'),('enrolmentIds','Enrolment')):
            for value in manifest[key]:
                if not db.execute(f'SELECT 1 FROM {table} WHERE id=?', (value,)).fetchone():
                    raise RuntimeError('G.4.1 manifest references missing records')
        years = db.execute("SELECT id,startDate,endDate FROM AcademicYear WHERE isCurrent=1 AND status='ACTIVE'").fetchall()
        if len(years)!=1:
            raise RuntimeError('Exactly one active current year required')
        year, start, end = years[0]
        monday = datetime(2026,10,5,tzinfo=timezone.utc)
        stamp = int(monday.timestamp()*1000)
        if not start <= stamp <= end or monday.weekday()!=0:
            raise RuntimeError('Illustrative teaching week outside current year')
        recorder = db.execute("SELECT id FROM UserAccount WHERE role='SYSTEM_ADMIN' AND isActive=1 ORDER BY id LIMIT 1").fetchone()
        if not recorder:
            raise RuntimeError('An existing administrator account is required for draft records')
        cohorts = db.execute("""SELECT DISTINCT d.id,s.id,p.departmentId FROM Enrolment e
            JOIN Division d ON d.id=e.divisionId JOIN Semester s ON s.id=d.semesterId
            JOIN Programme p ON p.id=s.programmeId WHERE e.academicYearId=? AND e.status='ENROLLED'
            AND e.semesterId=s.id AND e.programmeId=p.id AND d.status='ACTIVE' AND s.status='ACTIVE'
            AND p.status='ACTIVE' ORDER BY p.code,s.semesterNumber,d.name,d.id""", (year,)).fetchall()
        staff = defaultdict(list)
        for sid, dep in db.execute("SELECT id,departmentId FROM Staff WHERE category='TEACHING' AND status='ACTIVE' ORDER BY id"):
            staff[dep].append(sid)
        load = Counter()
        for sid, hours in db.execute('SELECT staffId,weeklyHours FROM TeachingAssignment WHERE academicYearId=?', (year,)):
            load[sid] += hours
        slots = list(db.execute("""SELECT t.dayOfWeek,t.startTime,t.endTime,t.room,t.semesterId,t.divisionId,a.staffId
            FROM TimetableEntry t JOIN TeachingAssignment a ON a.id=t.teachingAssignmentId WHERE t.status='ACTIVE'"""))
        rooms = [r[0] for r in db.execute("SELECT DISTINCT room FROM TimetableEntry WHERE room IS NOT NULL AND trim(room)!='' ORDER BY room")]
        ids = {table: [] for table in TABLES}
        skipped = []

        def insert(table, row):
            guard()
            cols = TABLES[table]
            db.execute(f'INSERT INTO {table} ({",".join(cols)}) VALUES ({",".join("?" for _ in cols)})', row)
            ids[table].append(row[0])

        for division, semester, dep in cohorts:
            subjects = db.execute("SELECT id,subjectType FROM Subject WHERE semesterId=? AND status='ACTIVE' ORDER BY code", (semester,)).fetchall()
            if not subjects or not staff[dep]:
                skipped.append(division)
                continue
            students = db.execute("SELECT studentId,id FROM Enrolment WHERE divisionId=? AND academicYearId=? AND status='ENROLLED' ORDER BY studentId", (division,year)).fetchall()
            for subject, kind in subjects:
                hours = 2 if kind.startswith('PRACTICAL') else 1
                candidates = sorted(staff[dep], key=lambda sid: (load[sid], sid))
                faculty = next((sid for sid in candidates if load[sid]+hours<=16), None)
                if not faculty:
                    raise RuntimeError('Illustrative workload ceiling exceeded')
                slot = None
                for day in DAYS:
                    for tm in SLOTS:
                        finish = end_time(tm, hours)
                        if finish > '18:00':
                            continue
                        for room in rooms or [None]:
                            if any(day==x[0] and overlap(tm,finish,x[1],x[2]) and
                                   (faculty==x[6] or (room and x[3] and room.lower()==x[3].lower()) or
                                    (semester==x[4] and (not x[5] or x[5]==division))) for x in slots):
                                continue
                            slot = (day,tm,finish,room)
                            break
                        if slot: break
                    if slot: break
                if not slot:
                    raise RuntimeError('No conflict-free slot available')
                day, tm, finish, room = slot
                key = f'{year}/{division}/{subject}'
                assignment, timetable = uid('assignment',key), uid('timetable',key)
                insert('TeachingAssignment', [assignment,year,faculty,subject,division,hours,stamp,stamp])
                session_type = 'PRACTICAL_LAB' if kind.startswith('PRACTICAL') else 'THEORY'
                insert('TimetableEntry',[timetable,year,semester,division,subject,assignment,day,tm,finish,room,session_type,'ACTIVE',stamp,stamp])
                slots.append((day,tm,finish,room,semester,division,faculty))
                load[faculty] += hours
                date = int((monday+timedelta(days=DAYS.index(day))).timestamp()*1000)
                session = uid('session',key)
                insert('AttendanceSession',[session,year,timetable,semester,division,subject,faculty,date,tm,finish,session_type,'DRAFT',recorder[0],stamp,stamp])
                for student, enrolment in students:
                    record = uid('record',f'{session}/{student}')
                    roll = int(hashlib.sha256(record.encode()).hexdigest()[:8],16)%100
                    status = 'PRESENT' if roll<84 else 'LATE' if roll<92 else 'ABSENT' if roll<98 else 'EXCUSED'
                    insert('AttendanceRecord',[record,session,student,enrolment,status,stamp,stamp,stamp])
        section = {'version':VERSION,'origin':ORIGIN,'ids':ids,'skippedDivisionIds':skipped}
        section['rowsSha256'] = fingerprint(read_generated(db, section))
        validate(db, section)
        manifest['g4.2'] = section
        with BACKUP.open('xb') as f:
            f.write(MANIFEST.read_bytes())
        temp = MANIFEST.with_suffix('.json.pending')
        with temp.open('x', encoding='utf-8') as f:
            json.dump(manifest,f,indent=2)
            f.write('\n')
        guard()
        db.commit()
        os.replace(temp, MANIFEST)
        print('G.4.2 generated:', {k:len(v) for k,v in ids.items()}, 'skipped divisions:',len(skipped))
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == '__main__':
    main()
