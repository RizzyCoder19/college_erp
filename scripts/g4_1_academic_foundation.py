"""Generate the G.4.1 academic batch in one dedicated disposable SQLite copy.

Run with --initialize once, then without it to replay/validate. No environment
database URL is used. The manifest lives beside the disposable database.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import uuid
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[1]
PRISMA = ROOT / "prisma"
SOURCE = PRISMA / "isolated_dev.db"
TARGET = PRISMA / "g4_1_academic_disposable.db"
MANIFEST = PRISMA / "g4_1_academic_disposable.db.manifest.json"
VERSION = "g4.1-v1"
SEED = "campusos-g4.1-2026"
ORIGIN = "INSTITUTIONAL_DEMONSTRATION"
N_STUDENTS, N_STAFF = 350, 11
NAMESPACE = uuid.uuid5(uuid.NAMESPACE_URL, SEED)
FIRST = "Aarav Aditi Akash Amrita Ananya Arjun Diya Dev Isha Ishaan Kavya Kabir Meera Mihir Neha Nikhil Priya Pranav Riya Rahul Sana Sameer Tara Varun Zoya".split()
LAST = "Acharya Bendre Chavan Desai Deshmukh Gokhale Iyer Jadhav Joshi Joshiwar Kapoor Kulkarni Menon Nair Naik Patil Pillai Rao Sawant Shah Sharma Shetty Singh Varma".split()


def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def check_target():
    # Reject links, alternate locations and hard links to protected databases.
    if PRISMA.resolve() != PRISMA or TARGET.is_symlink() or TARGET.resolve() != TARGET:
        raise RuntimeError("Unexpected disposable database path")
    if not TARGET.is_file() or TARGET.stat().st_nlink != 1:
        raise RuntimeError("Disposable database must be a regular, unlinked file")
    for name in ("dev.db", "isolated_dev.db", "isolated_test.db"):
        p = PRISMA / name
        if p.exists() and TARGET.samefile(p):
            raise RuntimeError("Disposable database aliases a protected database")


def connect_readonly(path):
    return sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)


def identity(kind, n):
    return str(uuid.uuid5(NAMESPACE, f"{VERSION}/{kind}/{n}"))


def timestamp(value):
    return int(datetime.fromisoformat(value).replace(tzinfo=timezone.utc).timestamp() * 1000)


def write_checked(db, sql, values):
    check_target()
    db.execute(sql, values)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--database", required=True, help="Exact disposable database path")
    parser.add_argument("--initialize", action="store_true")
    args = parser.parse_args()
    if Path(args.database).absolute() != TARGET or PRISMA.resolve() != PRISMA:
        raise SystemExit(f"Only {TARGET} is permitted")
    if args.initialize:
        if TARGET.exists() or MANIFEST.exists() or TARGET.is_symlink() or MANIFEST.is_symlink():
            raise SystemExit("Disposable database or manifest already exists; initialization refused")
        if not SOURCE.is_file() or SOURCE.is_symlink():
            raise SystemExit("Isolated development source is missing or linked")
        source_hash = digest(SOURCE)
        fd = os.open(TARGET, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        os.close(fd)
        check_target()
        with connect_readonly(SOURCE) as src, sqlite3.connect(TARGET) as dest:
            src.backup(dest)
        manifest = {"version": VERSION, "seed": SEED, "origin": ORIGIN,
                    "source": str(SOURCE), "sourceSha256": source_hash,
                    "studentIds": [identity("student", i) for i in range(N_STUDENTS)],
                    "staffIds": [identity("staff", i) for i in range(N_STAFF)],
                    "enrolmentIds": [identity("enrolment", i) for i in range(N_STUDENTS)],
                    "historyIds": [identity("history", i) for i in range(N_STUDENTS)]}
        with MANIFEST.open("x", encoding="utf-8") as f:
            json.dump(manifest, f, indent=2)
            f.write("\n")
    check_target()
    if MANIFEST.is_symlink() or not MANIFEST.is_file():
        raise SystemExit("A regular generation manifest is required")
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    expected = {"version": VERSION, "seed": SEED, "origin": ORIGIN}
    for key, value in expected.items():
        if manifest.get(key) != value:
            raise SystemExit("Manifest version or provenance mismatch")
    for key, kind, count in (("studentIds", "student", N_STUDENTS), ("staffIds", "staff", N_STAFF),
                             ("enrolmentIds", "enrolment", N_STUDENTS), ("historyIds", "history", N_STUDENTS)):
        if manifest.get(key) != [identity(kind, i) for i in range(count)]:
            raise SystemExit("Manifest identity list mismatch")
    db = sqlite3.connect(TARGET.as_uri() + "?mode=rw", uri=True)
    try:
        check_target()
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("BEGIN IMMEDIATE")
        years = db.execute("SELECT id,code,isCurrent FROM AcademicYear WHERE status='ACTIVE'").fetchall()
        current = [y for y in years if y[2]]
        prior = [y for y in years if y[1] == '2025-26']
        if len(current) != 1 or current[0][1] != '2026-27' or len(prior) != 1:
            raise RuntimeError("Expected active 2026-27 current and 2025-26 historical years")
        current_id, prior_id = current[0][0], prior[0][0]
        divisions = db.execute("""SELECT d.id,s.id,p.id,s.semesterNumber,p.code,d.maxCapacity
            FROM Division d JOIN Semester s ON s.id=d.semesterId JOIN Programme p ON p.id=s.programmeId
            WHERE d.status='ACTIVE' AND s.status='ACTIVE' AND p.status='ACTIVE'
            AND s.semesterNumber IN (1,3) ORDER BY p.code,s.semesterNumber,d.name,d.id""").fetchall()
        first = [d for d in divisions if d[3] == 1]
        prior_div = {d[2]: d for d in reversed(first)}
        dept = db.execute("SELECT id FROM Department WHERE status='ACTIVE' ORDER BY code").fetchall()
        if not first or not dept:
            raise RuntimeError("Academic masters missing")
        # Existing IDs are accepted only when the complete generated batch is present.
        existing = [db.execute("SELECT count(*) FROM Student WHERE id=?", (v,)).fetchone()[0]
                    for v in manifest['studentIds']]
        staff_existing = [db.execute("SELECT count(*) FROM Staff WHERE id=?", (v,)).fetchone()[0]
                          for v in manifest['staffIds']]
        if sum(existing) or sum(staff_existing):
            if sum(existing) != N_STUDENTS or sum(staff_existing) != N_STAFF:
                raise RuntimeError("Partial or conflicting batch; refusing to overwrite")
            validate(db, manifest)
            db.rollback()
            print("Replay validated; no records changed.")
            return
        # Allocate against existing current-year occupancy, including prior records.
        occupancy = {d[0]: db.execute("SELECT count(*) FROM Enrolment WHERE divisionId=? AND academicYearId=? AND status='ENROLLED'", (d[0], current_id)).fetchone()[0] for d in divisions}
        stamp = timestamp("2026-07-01T00:00:00")
        for i in range(N_STUDENTS):
            available = [d for d in divisions if occupancy[d[0]] < d[5] and (d[3] == 1 or d[2] in prior_div)]
            if not available:
                raise RuntimeError("Insufficient configured division capacity")
            d = min(available, key=lambda row: (occupancy[row[0]], row[4], row[3], row[0]))
            occupancy[d[0]] += 1
            name = f"{FIRST[i % len(FIRST)]} {LAST[(i // len(FIRST) + i % len(FIRST)) % len(LAST)]}"
            sid = manifest['studentIds'][i]
            write_checked(db, """INSERT INTO Student (id,rollNumber,prn,fullName,email,phone,dob,status,currentSemester,createdAt,updatedAt)
                VALUES (?,?,?,?,?,?,?,?,?,?,?)""", (sid, f"G41-{i+1:04d}", f"G41-PRN-{i+1:04d}", name,
                f"g41.student.{i+1:04d}@example.invalid", "0000000000", timestamp(f"{2004+i%4}-06-{1+i%27:02d}T00:00:00"),
                "ACTIVE", d[3], stamp, stamp))
            write_checked(db, """INSERT INTO Enrolment (id,studentId,academicYearId,programmeId,semesterId,divisionId,status,enrolledAt,updatedAt)
                VALUES (?,?,?,?,?,?,?,?,?)""", (manifest['enrolmentIds'][i], sid, current_id, d[2], d[1], d[0], "ENROLLED", stamp, stamp))
            if d[3] == 3:
                old = prior_div[d[2]]
                write_checked(db, """INSERT INTO Enrolment (id,studentId,academicYearId,programmeId,semesterId,divisionId,status,enrolledAt,updatedAt)
                    VALUES (?,?,?,?,?,?,?,?,?)""", (manifest['historyIds'][i], sid, prior_id, old[2], old[1], old[0], "COMPLETED", stamp-31536000000, stamp))
        for i, sid in enumerate(manifest['staffIds']):
            write_checked(db, """INSERT INTO Staff (id,employeeId,fullName,email,phone,designation,category,departmentId,dateOfJoining,status,createdAt,updatedAt)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""", (sid, f"G41-FAC-{i+1:03d}", f"{FIRST[i]} {LAST[(i+4)%len(LAST)]}",
                f"g41.faculty.{i+1:03d}@example.invalid", "0000000000", "Teaching Faculty", "TEACHING", dept[i % len(dept)][0],
                timestamp("2023-07-01T00:00:00"), "ACTIVE", stamp, stamp))
        validate(db, manifest)
        check_target()
        db.commit()
        print("G.4.1 batch committed to disposable database.")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def validate(db, manifest):
    if manifest["origin"] != ORIGIN:
        raise RuntimeError("Unexpected provenance")
    if db.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
        raise RuntimeError("SQLite integrity check failed")
    if db.execute("PRAGMA foreign_key_check").fetchall():
        raise RuntimeError("Foreign key violations")
    for table, key in (("Student", "studentIds"), ("Staff", "staffIds"), ("Enrolment", "enrolmentIds")):
        if any(db.execute(f"SELECT count(*) FROM {table} WHERE id=?", (v,)).fetchone()[0] != 1 for v in manifest[key]):
            raise RuntimeError(f"Missing generated {table}")
    bad = db.execute("""SELECT count(*) FROM Enrolment e JOIN Semester s ON s.id=e.semesterId
        JOIN Division d ON d.id=e.divisionId WHERE s.programmeId != e.programmeId OR d.semesterId != e.semesterId""").fetchone()[0]
    if bad:
        raise RuntimeError("Enrolment hierarchy mismatch")
    for i, sid in enumerate(manifest['studentIds']):
        row = db.execute("SELECT rollNumber,prn,email FROM Student WHERE id=?", (sid,)).fetchone()
        expected = (f"G41-{i+1:04d}", f"G41-PRN-{i+1:04d}", f"g41.student.{i+1:04d}@example.invalid")
        if row != expected:
            raise RuntimeError("Generated student identity mismatch")
        placement = db.execute("""SELECT e.studentId,a.code,e.status,s.semesterNumber FROM Enrolment e
            JOIN AcademicYear a ON a.id=e.academicYearId JOIN Semester s ON s.id=e.semesterId
            WHERE e.id=?""", (manifest['enrolmentIds'][i],)).fetchone()
        if not placement or placement[:3] != (sid, '2026-27', 'ENROLLED'):
            raise RuntimeError("Generated current enrolment mismatch")
        history = db.execute("""SELECT e.studentId,a.code,e.status,s.semesterNumber FROM Enrolment e
            JOIN AcademicYear a ON a.id=e.academicYearId JOIN Semester s ON s.id=e.semesterId
            WHERE e.id=?""", (manifest['historyIds'][i],)).fetchone()
        if placement[3] == 3 and history != (sid, '2025-26', 'COMPLETED', 1):
            raise RuntimeError("Generated historical enrolment mismatch")
        if placement[3] != 3 and history is not None:
            raise RuntimeError("Unexpected historical enrolment")
    for i, sid in enumerate(manifest['staffIds']):
        row = db.execute("SELECT employeeId,email,category FROM Staff WHERE id=?", (sid,)).fetchone()
        if row != (f"G41-FAC-{i+1:03d}", f"g41.faculty.{i+1:03d}@example.invalid", "TEACHING"):
            raise RuntimeError("Generated faculty identity mismatch")
    over_capacity = db.execute("""SELECT count(*) FROM (
        SELECT e.divisionId,e.academicYearId,count(*) AS n,d.maxCapacity FROM Enrolment e
        JOIN Division d ON d.id=e.divisionId WHERE e.status='ENROLLED'
        GROUP BY e.divisionId,e.academicYearId HAVING n>d.maxCapacity)""").fetchone()[0]
    if over_capacity:
        raise RuntimeError("Active enrolments exceed configured division capacity")
    print(f"Validated {N_STUDENTS} generated students, {N_STAFF} faculty and {N_STUDENTS} current enrolments; origin={ORIGIN}")


if __name__ == "__main__":
    main()
