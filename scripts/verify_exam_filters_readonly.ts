process.env.DATABASE_URL = "file:G:/rpihm-campusos/prisma/isolated_test.db";

import { PrismaClient } from "@prisma/client";
import { ExamRepository } from "../src/lib/dal/examRepository";

const prisma = new PrismaClient({
  datasources: { db: { url: "file:G:/rpihm-campusos/prisma/isolated_test.db" } },
});

async function main() {
  const session = await prisma.examSession.findFirst({ where: { sessionCode: "SYN-SEE-1795583289853" } });
  const prog = await prisma.programme.findFirst({
    where: { code: "SYN-PRG-A-1795583289853" },
    include: { semesters: { orderBy: { semesterNumber: "asc" } } },
  });
  const sem1 = prog!.semesters.find((s) => s.semesterNumber === 1)!;
  const sem2 = prog!.semesters.find((s) => s.semesterNumber === 2)!;
  const subj = await prisma.subject.findFirst({ where: { semesterId: sem1.id } });

  const rAll = await ExamRepository.getStudentResultSummaries({ examSessionId: session!.id, programmeId: prog!.id });
  const rSem1 = await ExamRepository.getStudentResultSummaries({ examSessionId: session!.id, programmeId: prog!.id, semesterId: sem1.id });
  const rSem2 = await ExamRepository.getStudentResultSummaries({ examSessionId: session!.id, programmeId: prog!.id, semesterId: sem2.id });
  const rSubj = subj
    ? await ExamRepository.getStudentResultSummaries({
        examSessionId: session!.id,
        programmeId: prog!.id,
        semesterId: sem1.id,
        subjectId: subj.id,
      })
    : null;

  console.log("SYN-SEE-1795583289853 + SYN-PRG-A-1795583289853 total summaries:", rAll.data?.length);
  console.log("SYN-SEE-1795583289853 + SYN-PRG-A-1795583289853 + Sem 1 summaries:", rSem1.data?.length);
  console.log("SYN-SEE-1795583289853 + SYN-PRG-A-1795583289853 + Sem 2 summaries:", rSem2.data?.length);
  console.log("SYN-SEE-1795583289853 + SYN-PRG-A-1795583289853 + Sem 1 + Subject", subj?.code, "summaries:", rSubj?.data?.length);

  // Also check what happens with a mismatched session (e.g. an AY-P4 session) + SYN-PRG-A + Sem 2
  const ayp4Session = await prisma.examSession.findFirst({ where: { sessionCode: { startsWith: "EXAM-P4-" } } });
  if (ayp4Session) {
    const rMismatch = await ExamRepository.getStudentResultSummaries({
      examSessionId: ayp4Session.id,
      programmeId: prog!.id,
      semesterId: sem2.id,
    });
    console.log("Mismatched AY-P4 session (" + ayp4Session.sessionCode + ") + SYN-PRG-A + Sem 2 summaries:", rMismatch.data?.length);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
