// Read-only repository profiling against the explicitly isolated product preview.
import { PrismaClient } from "@prisma/client";
import { realpathSync } from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";

const expected = realpathSync(path.resolve(".next/campusos-product-preview-20261224-b/campusos_preview.db"));
const url = process.env.DATABASE_URL;
if (process.env.APP_ENV !== "test" || !url?.startsWith("file:") ||
    realpathSync(url.slice(5)) !== expected) {
  throw new Error("Explicit isolated product preview configuration required");
}
const db = new PrismaClient({ datasources: { db: { url } }, log: [{ emit: "event", level: "query" }] });
let events: { duration: number; query: string }[] = [];
db.$on("query", (event) => {
  // SQL text stays in memory only to identify repeated statements; parameters are never logged.
  events.push({ duration: event.duration, query: event.query });
});
(globalThis as unknown as { prisma: PrismaClient }).prisma = db;

async function main() {
  const actual = await db.$queryRaw<Array<{ name: string; file: string }>>`PRAGMA database_list`;
  if (realpathSync(actual.find((r) => r.name === "main")?.file ?? "") !== expected) {
    throw new Error("Unexpected SQLite datasource");
  }
  const { StudentRepository } = await import("../src/lib/dal/studentRepository");
  const { FacultyRepository } = await import("../src/lib/dal/facultyRepository");
  const { AcademicRepository } = await import("../src/lib/dal/academicRepository");
  const { AttendanceRepository } = await import("../src/lib/dal/attendanceRepository");
  const { TimetableRepository } = await import("../src/lib/dal/timetableRepository");
  const { ExamRepository } = await import("../src/lib/dal/examRepository");
  const { FeeRepository } = await import("../src/lib/dal/feeRepository");
  const { PlacementsRepository } = await import("../src/lib/dal/placementsRepository");
  const { FacilitiesRepository } = await import("../src/lib/dal/facilitiesRepository");
  const { NoticesRepository } = await import("../src/lib/dal/noticesRepository");
  const { AssessmentDivisionRepository } = await import("../src/lib/dal/assessmentDivisionRepository");
  const year = await db.academicYear.findFirstOrThrow({ where: { isCurrent: true }, select: { id: true } });
  const assignment = await db.teachingAssignment.findFirstOrThrow({ select: { staffId: true } });
  if (process.argv.includes("--verify")) {
    const strictEqual = (actual: unknown, expected: unknown) => {
      if (!Object.is(actual, expected)) throw new Error("Reconciliation mismatch");
    };
    const ids = (await db.student.findMany({ select: { id: true }, take: 100, orderBy: { id: "asc" } })).map((s) => s.id);
    const captured = new Map<string, number | null>();
    const readOnlyAdapter = {
      attendanceRecord: { groupBy: db.attendanceRecord.groupBy.bind(db.attendanceRecord) },
      student: { update: async (args: { where: { id: string }; data: { attendanceRate: number | null } }) => {
        captured.set(args.where.id, args.data.attendanceRate);
      } },
    };
    await AttendanceRepository.recalculateStudentRates([...ids, ...ids], readOnlyAdapter as unknown as import("@prisma/client").Prisma.TransactionClient);
    for (const id of ids) {
      const records = await db.attendanceRecord.findMany({
        where: { studentId: id, session: { status: { not: "CANCELLED" } } }, select: { status: true },
      });
      const attended = records.filter((r) => r.status === "PRESENT" || r.status === "LATE").length;
      const eligible = attended + records.filter((r) => r.status === "ABSENT").length;
      strictEqual(captured.get(id), eligible ? Math.round(attended / eligible * 1000) / 10 : null);
    }
    strictEqual(captured.size, ids.length);
    console.error("Attendance rates reconciled:", ids.length, "(updates captured in memory)");
    const staff = await db.teachingAssignment.findMany({ distinct: ["staffId"], select: { staffId: true } });
    let checked = 0;
    for (const { staffId } of staff) {
      const result = await AssessmentDivisionRepository.getFacultyAssessmentCards(staffId);
      if (!result.success || !result.data) throw new Error("Assessment cards unavailable");
      for (const card of result.data) {
        const [sub, enrolled, graded] = await Promise.all([
          db.assessmentDivisionSubmission.findUnique({ where: { componentId_divisionId: { componentId: card.componentId, divisionId: card.divisionId } }, include: { submittedBy: { select: { fullName: true } } } }),
          db.enrolment.count({ where: { divisionId: card.divisionId, semesterId: (await db.subject.findUniqueOrThrow({ where: { id: card.subjectId }, select: { semesterId: true } })).semesterId, status: "ENROLLED", student: { status: "ACTIVE" } } }),
          db.studentAssessmentEntry.count({ where: { componentId: card.componentId, enrolment: { divisionId: card.divisionId }, marksObtained: { not: null } } }),
        ]);
        strictEqual(card.enrolledCount, enrolled);
        strictEqual(card.gradedCount, graded);
        strictEqual(card.submissionStatus, sub?.status ?? "DRAFT");
        strictEqual(card.version, sub?.version || 1);
        strictEqual(card.submittedByName, sub?.submittedBy?.fullName ?? null);
        checked++;
      }
    }
    console.error("Assessment cards reconciled:", checked, "across staff:", staff.length);
    return;
  }
  const jobs: Array<[string, () => Promise<unknown>]> = [
    ["Dashboard counts", () => Promise.all([db.student.count(), db.staff.count(), db.studentFeeInvoice.aggregate({ _sum: { totalDemand: true } }), db.feeReceipt.aggregate({ _sum: { amountPaid: true } })])],
    ["Students 20", () => StudentRepository.getStudents({ page: 1, pageSize: 20 })],
    ["Students 100", () => StudentRepository.getStudents({ page: 1, pageSize: 100 })],
    ["Faculty", () => FacultyRepository.getStaff({ page: 1, pageSize: 20 })],
    ["Academics", () => AcademicRepository.getProgrammes()],
    ["Attendance", () => AttendanceRepository.getAttendanceSessions({ academicYearId: year.id })],
    ["Timetable", () => TimetableRepository.getTimetable({ academicYearId: year.id })],
    ["Examinations", () => ExamRepository.getExamSessions(year.id)],
    ["Finance", () => FeeRepository.getFinanceOverview()],
    ["Placements", () => PlacementsRepository.getOverview()],
    ["Facilities", () => FacilitiesRepository.getOverview()],
    ["Notices", () => Promise.all([NoticesRepository.getNoticeMetrics(), NoticesRepository.listAdministrativeNotices()])],
    ["Faculty assessment cards", () => AssessmentDivisionRepository.getFacultyAssessmentCards(assignment.staffId)],
  ];
  const results = [];
  for (const [name, run] of jobs) {
    const samples = [];
    for (let i = 0; i < 8; i++) {
      events = [];
      const start = performance.now();
      const result = await run();
      const elapsed = performance.now() - start;
      if (result && typeof result === "object" && "success" in result && result.success === false) {
        throw new Error(name + " repository returned failure");
      }
      const unique = new Set(events.map((e) => e.query)).size;
      samples.push({ ms: Math.round(elapsed * 10) / 10, queries: events.length,
        repeated: events.length - unique, slowestMs: Math.max(0, ...events.map((e) => e.duration)) });
    }
    const sorted = samples.slice(1).map((s) => s.ms).sort((a, b) => a - b);
    results.push({ name, first: samples[0], warmP50: sorted[3], warmP95: sorted[6], warm: samples.slice(1) });
  }
  console.log(JSON.stringify(results, null, 2));
}
main().finally(() => db.$disconnect()).catch((error) => {
  console.error(error instanceof Error ? error.message : "Profiling failed");
  process.exitCode = 1;
});
