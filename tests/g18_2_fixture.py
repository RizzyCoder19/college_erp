"""Extend the synthetic G.6.3 fixture for authenticated G.18.2 acceptance."""
import pathlib
import sqlite3
import sys
import tempfile
import hashlib
import runpy

root = pathlib.Path(sys.argv[1]).resolve(strict=True)
assert root.parent == pathlib.Path(tempfile.gettempdir()).resolve()
assert root.name.startswith("campusos-g63-")
runpy.run_path(str(pathlib.Path(__file__).with_name("g6_3_fixture.py")), run_name="__main__")
db = root / "g63_fixture.db"
assert db.resolve().parent == root and db.is_file()
con = sqlite3.connect(db.as_uri() + "?mode=rw", uri=True)
con.execute("PRAGMA foreign_keys=ON")
for uid, role, staff, student in [
    ("faculty", "FACULTY_MEMBER", "staff", None),
    ("student", "STUDENT_VIEWER", None, "stu3"),
    ("peer", "STUDENT_VIEWER", None, "stu4"),
]:
    salt = "synthetic-" + uid
    digest = hashlib.scrypt(b"FixtureOnly123", salt=salt.encode(), n=16384, r=8, p=1, dklen=64).hex()
    con.execute('INSERT INTO UserAccount (id,email,passwordHash,salt,fullName,role,staffId,studentId,updatedAt) VALUES (?,?,?,?,?,?,?,?,?)',
                (uid, uid+"@example.test", digest, salt, "Synthetic "+uid, role, staff, student, 1900000000000))
con.execute('INSERT INTO TeachingAssignment (id,academicYearId,staffId,subjectId,divisionId,weeklyHours,updatedAt) VALUES (?,?,?,?,?,?,?)',
            ("assignment", "ay0", "staff", "sub3-1", "d3-1", 4, 1900000000000))
for i, code in [(8, "DIP-BC"), (9, "DIP-FP")]:
    k = str(i)
    con.execute('INSERT INTO Programme (id,code,name,degreeLevel,departmentId,updatedAt) VALUES (?,?,?,?,?,?)',
                ("p"+k, code, "Synthetic "+code, "DIPLOMA", "dep", 1900000000000))
    con.execute('INSERT INTO Semester (id,programmeId,semesterNumber,termType,updatedAt) VALUES (?,?,?,?,?)',
                ("s"+k, "p"+k, 1, "ODD", 1900000000000))
    con.execute('INSERT INTO Division (id,name,semesterId,maxCapacity,updatedAt) VALUES (?,?,?,?,?)',
                ("d"+k, "A", "s"+k, 50, 1900000000000))
    con.execute('INSERT INTO Student (id,rollNumber,prn,fullName,email,phone,dob,updatedAt) VALUES (?,?,?,?,?,?,?,?)',
                ("stu"+k, "TEST-R"+k, "TEST-P"+k, "Synthetic Student "+code, "student"+k+"@example.test", "0000000000", 946684800000, 1900000000000))
    con.execute('INSERT INTO Enrolment (id,studentId,academicYearId,programmeId,semesterId,divisionId,status,updatedAt) VALUES (?,?,?,?,?,?,?,?)',
                ("en"+k, "stu"+k, "ay0", "p"+k, "s"+k, "d"+k, "ENROLLED", 1900000000000))
con.execute('INSERT INTO ExamSession (id,academicYearId,name,sessionCode,startDate,endDate,updatedAt) VALUES (?,?,?,?,?,?,?)',
            ("draft-exam", "ay0", "Synthetic draft exam", "TEST-DRAFT", 1900000000000, 1900086400000, 1900000000000))
con.execute('INSERT INTO ExamResultSummary (id,examSessionId,studentId,enrolmentId,semesterId,totalMaxMarks,resultStatus,approvalStatus,updatedAt) VALUES (?,?,?,?,?,?,?,?,?)',
            ("draft-result", "draft-exam", "stu3", "en3", "s3-1", 100, "PROVISIONAL", "DRAFT", 1900000000000))
con.commit()
assert con.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
assert not con.execute("PRAGMA foreign_key_check").fetchall()
con.close()
