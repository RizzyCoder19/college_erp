"""Create synthetic G.6.3 data in a fresh explicitly named temporary workspace."""
import hashlib
import pathlib
import sqlite3
import sys

root = pathlib.Path(sys.argv[1]).resolve(strict=True)
assert root.name.startswith("campusos-g63-")
assert root.parent == pathlib.Path(__import__("tempfile").gettempdir()).resolve()
db = root / "g63_fixture.db"
assert not db.exists() and db.resolve().parent == root
schema = root / "schema.sql"
assert schema.is_file() and schema.resolve().parent == root
c = sqlite3.connect(db)
c.execute("PRAGMA foreign_keys=ON")
c.executescript(schema.read_text(encoding="utf-8-sig"))
now = 1900000000000

def add(table, **fields):
    columns = {r[1] for r in c.execute("PRAGMA table_info(" + table + ")")}
    if "updatedAt" in columns:
        fields.setdefault("updatedAt", now)
    c.execute("INSERT INTO " + table + " (" + ",".join(fields) + ") VALUES (" +
              ",".join("?" for _ in fields) + ")", list(fields.values()))

for i in range(2):
    add("AcademicYear", id="ay"+str(i), code="TEST-Y"+str(i), name="Synthetic year "+str(i),
        startDate=now+i*31536000000, endDate=now+(i+1)*31536000000, isCurrent=int(i == 0))
add("Department", id="dep", code="TEST", name="Synthetic department")
codes = ["ADM", "TC", "BSCDS-AI", "BSCIT", "BSCCS", "BSC-HS", "BA-CUL", "CUL"]
for i, code in enumerate(codes):
    k = str(i)
    add("Programme", id="p"+k, code=code, name="Synthetic "+code, degreeLevel="UNDERGRADUATE", departmentId="dep")
    for n in (1, 2):
        suffix = k+"-"+str(n)
        add("Semester", id="s"+suffix, programmeId="p"+k, semesterNumber=n, termType="ODD" if n == 1 else "EVEN")
        add("Division", id="d"+suffix, name="A", semesterId="s"+suffix, maxCapacity=100)
        add("Subject", id="sub"+suffix, code="TEST"+suffix, title="Synthetic subject "+suffix, semesterId="s"+suffix)
    add("Student", id="stu"+k, rollNumber="TEST-R"+k, prn="TEST-P"+k, fullName="Synthetic Student "+code,
        email="student"+k+"@example.test", phone="0000000000", dob=946684800000)
    add("Enrolment", id="en"+k, studentId="stu"+k, academicYearId="ay0", programmeId="p"+k,
        semesterId="s"+k+"-1", divisionId="d"+k+"-1", status="ENROLLED")
add("Enrolment", id="historical", studentId="stu5", academicYearId="ay1", programmeId="p0",
    semesterId="s0-1", divisionId="d0-1", status="COMPLETED")
add("Staff", id="staff", employeeId="TEST-F", fullName="Synthetic Faculty", email="faculty@example.test",
    phone="0000000000", designation="Faculty", category="TEACHING", departmentId="dep", dateOfJoining=now)
for uid, role in [("admin", "SYSTEM_ADMIN"), ("hod", "ACADEMIC_ADMIN")]:
    salt = "synthetic-"+uid
    password = hashlib.scrypt(b"FixtureOnly123", salt=salt.encode(), n=16384, r=8, p=1, dklen=64).hex()
    add("UserAccount", id=uid, email=uid+"@example.test", passwordHash=password, salt=salt,
        fullName="Synthetic "+uid, role=role)
for i in (0, 3, 5):
    k = str(i)
    add("FeeStructure", id="fee"+k, academicYearId="ay0", programmeId="p"+k, semesterNumber=1,
        name="Synthetic fee "+k, totalAmount=100)
add("FeeStructure", id="wrong-year", academicYearId="ay1", programmeId="p0", semesterNumber=1,
    name="Synthetic other year", totalAmount=100)
add("FeeStructure", id="wrong-sem", academicYearId="ay0", programmeId="p0", semesterNumber=2,
    name="Synthetic other semester", totalAmount=100)
add("ExamSession", id="exam", academicYearId="ay0", name="Synthetic exam", sessionCode="TEST-EXAM",
    startDate=now, endDate=now+86400000)
for k in ("0", "1", "3"):
    add("ExamResultSummary", id="result"+k, examSessionId="exam", studentId="stu"+k, enrolmentId="en"+k,
        semesterId="s"+k+"-1", totalMaxMarks=100, resultStatus="PASSED", approvalStatus="PUBLISHED")
c.commit()
assert c.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
assert not c.execute("PRAGMA foreign_key_check").fetchall()
c.close()
