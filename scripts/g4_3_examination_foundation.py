"""Generate unapproved examination drafts in the existing G.4 disposable DB."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import uuid

ROOT = Path(__file__).resolve().parents[1]
DB = ROOT / 'prisma/g4_1_academic_disposable.db'
MANIFEST = DB.with_name(DB.name + '.manifest.json')
BACKUP = DB.with_name(DB.name + '.manifest.g4_2_v1.bak')
VERSION = 'g4.3-v1'
ORIGIN = 'INSTITUTIONAL_DEMONSTRATION'
NS = uuid.uuid5(uuid.NAMESPACE_URL, 'campusos-g4.3-2026')
TABLES = {
    'ExamSession': ['id','academicYearId','name','sessionCode','sessionType','startDate','endDate','status','publishedAt','publishedById','createdAt','updatedAt'],
    'AssessmentComponent': ['id','examSessionId','subjectId','name','componentType','maxMarks','minPassingMarks','weightagePercentage','createdAt','updatedAt'],
    'AssessmentDivisionSubmission': ['id','componentId','divisionId','status','version','submittedById','submittedAt','moderatedById','moderatedAt','approvedById','approvedAt','createdAt','updatedAt'],
    'StudentAssessmentEntry': ['id','componentId','studentId','enrolmentId','marksObtained','entryStatus','isPassed','remarks','enteredById','enteredAt','moderatedMarks','moderatedById','moderatedAt','createdAt','updatedAt'],
    'AssessmentDivisionLifecycleAudit': ['id','submissionId','componentId','divisionId','fromStatus','toStatus','action','performedById','performedAt','reason','metadata'],
}


def guard():
    if DB.resolve() != DB or DB.is_symlink() or not DB.is_file() or DB.stat().st_nlink != 1:
        raise RuntimeError('Unsafe disposable database path')
    for name in ('dev.db', 'isolated_dev.db', 'isolated_test.db'):
        if DB.samefile(DB.parent / name):
            raise RuntimeError('Protected database alias')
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
                raise RuntimeError(f'Missing {table} manifest record')
            rows[table].append(list(row))
    return rows


def validate(db, batch, manifest):
    if batch['version'] != VERSION or batch['origin'] != ORIGIN:
        raise RuntimeError('Unexpected provenance')
    rows = read_rows(db, batch['ids'])
    if fingerprint(rows) != batch['rowsSha256']:
        raise RuntimeError('Generated row fingerprint mismatch')
    if db.execute('PRAGMA integrity_check').fetchone()[0] != 'ok' or db.execute('PRAGMA foreign_key_check').fetchall():
        raise RuntimeError('Database integrity failure')
    students = set(manifest['studentIds'])
    for row in rows['ExamSession']:
        if row[7] != 'PLANNING' or row[8] is not None or row[9] is not None:
            raise RuntimeError('Session is not an unpublished plan')
    for row in rows['AssessmentDivisionSubmission']:
        if row[3] != 'DRAFT' or any(x is not None for x in row[5:11]):
            raise RuntimeError('Submission contains workflow decisions')
    for row in rows['StudentAssessmentEntry']:
        if row[2] not in students or any(x is not None for x in row[6:7] + row[10:13]):
            raise RuntimeError('Assessment contains non-demo identity or moderation')
        link = db.execute('''SELECT e.studentId,e.academicYearId,e.semesterId,e.divisionId,e.status,
            s.academicYearId,c.subjectId,x.semesterId,d.id FROM Enrolment e
            JOIN StudentAssessmentEntry r ON r.enrolmentId=e.id
            JOIN AssessmentComponent c ON c.id=r.componentId JOIN ExamSession s ON s.id=c.examSessionId
            JOIN Subject x ON x.id=c.subjectId JOIN AssessmentDivisionSubmission d
            ON d.componentId=c.id AND d.divisionId=e.divisionId WHERE r.id=?''', (row[0],)).fetchone()
        if not link or link[0]!=row[2] or link[1]!=link[5] or link[2]!=link[7] or link[4]!='ENROLLED':
            raise RuntimeError('Invalid assessment enrolment')
        maximum = db.execute('SELECT maxMarks FROM AssessmentComponent WHERE id=?', (row[1],)).fetchone()[0]
        if row[5] == 'ENTERED' and (row[4] is None or not 0 <= row[4] <= maximum):
            raise RuntimeError('Invalid marks')
        if row[5] == 'PENDING' and row[4] is not None:
            raise RuntimeError('Pending entry has marks')
    for row in rows['AssessmentDivisionLifecycleAudit']:
        if row[4] is not None or row[5:7] != ['DRAFT','INIT_BATCH']:
            raise RuntimeError('Unexpected workflow audit')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--database', required=True)
    args = parser.parse_args()
    if Path(args.database).absolute() != DB:
        raise SystemExit(f'Only {DB} is permitted')
    guard()
    manifest = json.loads(MANIFEST.read_text(encoding='utf-8'))
    if manifest.get('origin') != ORIGIN or 'g4.2' not in manifest:
        raise RuntimeError('Prior generation history required')
    if manifest.get('g4.3'):
        with sqlite3.connect(DB.as_uri()+'?mode=ro', uri=True) as db:
            validate(db, manifest['g4.3'], manifest)
        print('G.4.3 replay validated without writes.')
        return
    if BACKUP.exists() or BACKUP.is_symlink():
        raise RuntimeError('Prior manifest backup already exists')
    db = sqlite3.connect(DB.as_uri()+'?mode=rw', uri=True)
    try:
        guard()
        db.execute('PRAGMA foreign_keys=ON')
        db.execute('BEGIN IMMEDIATE')
        # Verify prior batch before extending it.
        import g4_2_teaching_operations as prior
        prior.validate(db, manifest['g4.2'])
        year = db.execute("SELECT id,startDate,endDate FROM AcademicYear WHERE isCurrent=1 AND status='ACTIVE'").fetchall()
        if len(year)!=1:
            raise RuntimeError('Exactly one active current year required')
        year_id, start, end = year[0]
        stamp = db.execute('SELECT min(createdAt) FROM TimetableEntry WHERE academicYearId=?', (year_id,)).fetchone()[0]
        if stamp is None or not start <= stamp <= end:
            raise RuntimeError('No valid scoped teaching date')
        actor = db.execute("SELECT id FROM UserAccount WHERE role='SYSTEM_ADMIN' AND isActive=1 AND lower(email) LIKE '%demo%' ORDER BY id LIMIT 1").fetchone()
        if not actor:
            raise RuntimeError('Existing demonstration administrator required for draft attribution')
        ids = {table: [] for table in TABLES}

        def insert(table, row):
            guard()
            cols = TABLES[table]
            db.execute(f'INSERT INTO {table} ({",".join(cols)}) VALUES ({",".join("?" for _ in cols)})', row)
            ids[table].append(row[0])

        session = uid('session', year_id)
        insert('ExamSession', [session,year_id,'G.4.3 Demonstration assessment planning','G43-DEMO-2026',
            'REGULAR',stamp,stamp,'PLANNING',None,None,stamp,stamp])
        demo_students = set(manifest['studentIds'])
        # Only subjects with a G.4.2 scheduled assignment and an enrolled division are included.
        pairs = db.execute('''SELECT DISTINCT t.subjectId,t.divisionId,x.subjectType FROM TimetableEntry t
            JOIN Subject x ON x.id=t.subjectId JOIN TeachingAssignment a ON a.id=t.teachingAssignmentId
            WHERE t.academicYearId=? AND a.academicYearId=t.academicYearId AND t.status='ACTIVE'
            AND x.status='ACTIVE' ORDER BY t.subjectId,t.divisionId''', (year_id,)).fetchall()
        if not pairs:
            raise RuntimeError('No scoped teaching pairs')
        components = {}
        for subject, division, kind in pairs:
            component = components.get(subject)
            if component is None:
                component = uid('component', subject)
                components[subject] = component
                component_type = 'PRACTICAL_SEE' if kind.startswith('PRACTICAL') else 'INTERNAL_IA'
                insert('AssessmentComponent', [component,session,subject,'Demonstration draft assessment',component_type,
                    40.0,None,None,stamp,stamp])
            key = f'{component}/{division}'
            submission = uid('submission', key)
            insert('AssessmentDivisionSubmission', [submission,component,division,'DRAFT',1,None,None,None,None,None,None,stamp,stamp])
            insert('AssessmentDivisionLifecycleAudit', [uid('init',key),submission,component,division,None,'DRAFT',
                'INIT_BATCH',actor[0],stamp,'Demonstration draft initialization',None])
            enrolled = db.execute('''SELECT studentId,id FROM Enrolment WHERE academicYearId=? AND divisionId=?
                AND status='ENROLLED' ORDER BY studentId''', (year_id,division)).fetchall()
            for student, enrolment in enrolled:
                if student not in demo_students:
                    continue
                key = f'{component}/{student}'
                roll = int(hashlib.sha256(key.encode()).hexdigest()[:8],16)
                pending = roll % 9 == 0
                mark = None if pending else float(12 + roll % 29)
                insert('StudentAssessmentEntry', [uid('entry',key),component,student,enrolment,mark,
                    'PENDING' if pending else 'ENTERED',None,'Demonstration draft',actor[0],stamp,None,None,None,stamp,stamp])
        batch = {'version':VERSION,'origin':ORIGIN,'ids':ids}
        batch['rowsSha256'] = fingerprint(read_rows(db, ids))
        validate(db, batch, manifest)
        manifest['g4.3'] = batch
        with BACKUP.open('xb') as f:
            f.write(MANIFEST.read_bytes())
        temp = MANIFEST.with_name(MANIFEST.name+'.g43.pending')
        with temp.open('x', encoding='utf-8') as f:
            json.dump(manifest,f,indent=2)
            f.write('\n')
        guard()
        db.commit()
        os.replace(temp,MANIFEST)
        print('G.4.3 generated:', {k:len(v) for k,v in ids.items()})
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == '__main__':
    main()
