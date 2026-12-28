"""Populate a fresh disposable G.18.2-R1 fixture with synthetic boundary markers."""
import pathlib
import runpy
import sqlite3
import sys
import tempfile

root = pathlib.Path(sys.argv[1]).resolve(strict=True)
assert root.parent == pathlib.Path(tempfile.gettempdir()).resolve()
assert root.name.startswith("campusos-g63-") and len(root.name) == 45
db = root / "g63_fixture.db"
assert not db.exists() and db.resolve().parent == root
runpy.run_path(str(pathlib.Path(__file__).with_name("g18_2_fixture.py")), run_name="__main__")
assert db.is_file() and db.resolve().parent == root
con = sqlite3.connect(db.as_uri() + "?mode=rw", uri=True)
con.execute("PRAGMA foreign_keys=ON")
now = 1900000000000

def add(table, **fields):
    columns = {row[1] for row in con.execute("PRAGMA table_info(" + table + ")")}
    if "updatedAt" in columns:
        fields.setdefault("updatedAt", now)
    con.execute("INSERT INTO " + table + " (" + ",".join(fields) + ") VALUES (" +
                ",".join("?" for _ in fields) + ")", list(fields.values()))

add("Staff", id="other-staff", employeeId="TEST-OTHER", fullName="Synthetic Other Faculty",
    email="other-faculty@example.test", phone="0000000000", designation="Faculty",
    category="TEACHING", departmentId="dep", dateOfJoining=now)
add("TeachingAssignment", id="other-assignment", academicYearId="ay0", staffId="other-staff",
    subjectId="sub4-1", divisionId="d4-1", weeklyHours=4)
add("AcademicYear", id="ay-prev", code="TEST-PREV", name="Synthetic previous year",
    startDate=now-63072000000, endDate=now-31536000000, isCurrent=0)
con.execute("UPDATE Enrolment SET enrolledAt=? WHERE id=?", (now, "en3"))
add("Enrolment", id="sensitive-history", studentId="stu3", academicYearId="ay-prev",
    programmeId="p4", semesterId="s4-1", divisionId="d4-1", status="COMPLETED",
    enrolledAt=now-31536000000)
add("StudentFeeInvoice", id="private-invoice", invoiceNumber="SYNTH-PRIVATE-INV",
    studentId="stu3", enrolmentId="en3", feeStructureId="fee3", totalDemand=100,
    dueDate=now, status="PARTIALLY_PAID")
add("FeeReceipt", id="private-receipt", receiptNumber="SYNTH-PRIVATE-REC",
    invoiceId="private-invoice", studentId="stu3", amountPaid=25, paymentDate=now,
    paymentMethod="CASH", transactionReference="SYNTH-PRIVATE-REF", collectedById="admin")
add("StudentDocument", id="private-document", studentId="stu3", category="IDENTITY_PROOF",
    originalFileName="SYNTH-PRIVATE-ID.pdf", mimeType="application/pdf", fileSize=100,
    storageKey="synthetic/private-id.pdf", checksum="synthetic-checksum",
    status="VERIFIED", uploadedByUserId="admin")
add("StudentFeeInvoice", id="outside-invoice", invoiceNumber="SYNTH-OUTSIDE-INV",
    studentId="stu5", enrolmentId="en5", feeStructureId="fee5", totalDemand=1000,
    dueDate=now, status="PARTIALLY_PAID")
add("FeeReceipt", id="outside-receipt", receiptNumber="SYNTH-OUTSIDE-REC",
    invoiceId="outside-invoice", studentId="stu5", amountPaid=250, paymentDate=now,
    paymentMethod="CASH", transactionReference="SYNTH-OUTSIDE-REF", collectedById="admin")
add("ExamResultSummary", id="outside-result", examSessionId="exam", studentId="stu5",
    enrolmentId="en5", semesterId="s5-1", totalMaxMarks=100, resultStatus="PASSED",
    approvalStatus="PUBLISHED", publishedAt=now)
add("AttendanceSession", id="outside-attendance-session", academicYearId="ay0",
    semesterId="s5-1", divisionId="d5-1", subjectId="sub5-1", facultyId="staff",
    sessionDate=now, startTime="09:00", endTime="10:00", status="FINALIZED", recordedById="admin")
add("AttendanceRecord", id="outside-attendance-record", sessionId="outside-attendance-session",
    studentId="stu5", enrolmentId="en5", status="ABSENT")
add("AttendanceSession", id="inside-attendance-session", academicYearId="ay0",
    semesterId="s3-1", divisionId="d3-1", subjectId="sub3-1", facultyId="staff",
    sessionDate=now, startTime="10:00", endTime="11:00", status="FINALIZED", recordedById="admin")
add("AttendanceRecord", id="inside-attendance-record", sessionId="inside-attendance-session",
    studentId="stu3", enrolmentId="en3", status="PRESENT")
con.commit()
assert con.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
assert not con.execute("PRAGMA foreign_key_check").fetchall()
assert con.execute("SELECT programmeId FROM Enrolment WHERE id=(SELECT id FROM Enrolment WHERE studentId='stu3' ORDER BY enrolledAt DESC LIMIT 1)").fetchone()[0] == "p3"
assert con.execute("SELECT semesterId FROM ExamResultSummary WHERE id='result3'").fetchone()[0] == "s3-1"
con.close()
