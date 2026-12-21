import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentStudentId } from "@/lib/current-student";
import { SHORT_TYPE_LABELS, TestTemplate } from "@/app/dashboard/teacher/tests/types";

export async function GET() {
  const studentId = await getCurrentStudentId();
  if (!studentId) {
    return NextResponse.json({ error: "not authenticated" }, { status: 401 });
  }

  const student = await prisma.student.findUnique({
    where: { id: studentId },
    include: { group: { include: { teacher: true, tester: true } } },
  });
  if (!student) {
    return NextResponse.json({ pending: [], completed: [], name: null });
  }

  const [sentTests, attempts] = await Promise.all([
    prisma.sentTest.findMany({
      where: {
        OR: [
          ...(student.groupId ? [{ groupId: student.groupId }] : []),
          { studentId: student.id },
        ],
      },
      include: { test: { include: { theme: true } } },
      orderBy: { sentAt: "desc" },
    }),
    prisma.testAttempt.findMany({
      where: { studentId, superseded: false },
      include: {
        sentTest: { include: { test: { include: { theme: true } } } },
      },
      orderBy: { completedAt: "desc" },
    }),
  ]);

  const attemptedSentTestIds = new Set(attempts.map((a) => a.sentTestId));

  const pending = sentTests
    .filter((s) => !attemptedSentTestIds.has(s.id))
    .map((s) => ({
      sentTestId: s.id,
      title: s.engine === "flashcards" ? `FlashCards: ${s.test.title}` : s.test.title,
      href:
        s.engine === "flashcards"
          ? `/dashboard/student/flashcards/${s.testId}?sent=${s.id}`
          : `/dashboard/student/take/${s.id}`,
      themeName: s.test.theme.name,
      themeId: s.test.theme.id,
      themeIconUpdatedAt: s.test.theme.iconUpdatedAt,
      typeLabel: SHORT_TYPE_LABELS[s.test.type as TestTemplate],
    }));

  const completed = attempts.map((a) => ({
    attemptId: a.id,
    testTitle: a.sentTest.test.title,
    completedAt: a.completedAt,
    score: a.score,
    totalQuestions: a.totalQuestions,
  }));

  const owner = student.group?.teacher ?? student.group?.tester;
  const group =
    student.group && owner
      ? {
          name: student.group.name,
          teacherName:
            [owner.name, owner.surname].filter(Boolean).join(" ") || null,
        }
      : null;

  return NextResponse.json({ pending, completed, name: student.name, group });
}