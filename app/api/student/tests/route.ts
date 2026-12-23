import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentStudentId } from "@/lib/current-student";
import { getSettings } from "@/lib/settings";
import { currentVersionResolver, retakeLimit } from "@/lib/done-tests";

// მოსწავლის „ტესტები" გვერდი (B2). ჩანს მხოლოდ ის ტესტები, რომლებიც მასწავლებელმა
// გამოუგზავნა. თემები და ნომრები — როგორც მასწავლებლის „ტესტები" ტაბში.
export async function GET() {
  const studentId = await getCurrentStudentId();
  if (!studentId) {
    return NextResponse.json({ error: "not authenticated" }, { status: 401 });
  }

  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: { groupId: true, group: { select: { teacherId: true, testerId: true } } },
  });
  if (!student) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const themeWhere = student.group?.testerId
    ? { testerId: student.group.testerId }
    : student.group?.teacherId
    ? { tester: { teacherAccess: { some: { teacherId: student.group.teacherId } } } }
    : null;

  const [themes, sentTests, attempts, settings] = await Promise.all([
    themeWhere
      ? prisma.theme.findMany({
          where: themeWhere,
          orderBy: { order: "asc" },
          select: {
            id: true,
            name: true,
            iconUpdatedAt: true,
            tests: {
              where: { replacedById: null },
              orderBy: { order: "asc" },
              select: {
                id: true,
                type: true,
                order: true,
                title: true,
                published: true,
                activated: true,
                publishedSnapshot: true,
              },
            },
          },
        })
      : Promise.resolve([]),
    prisma.sentTest.findMany({
      where: {
        engine: "mcq",
        OR: [{ studentId }, ...(student.groupId ? [{ groupId: student.groupId }] : [])],
      },
      orderBy: { sentAt: "desc" },
      select: { id: true, testId: true },
    }),
    prisma.testAttempt.findMany({
      where: { studentId },
      select: {
        sentTestId: true,
        score: true,
        totalQuestions: true,
        completedAt: true,
        superseded: true,
        sentTest: { select: { testId: true } },
      },
    }),
    getSettings(),
  ]);

  const current = await currentVersionResolver([
    ...sentTests.map((s) => s.testId),
    ...attempts.map((a) => a.sentTest.testId),
  ]);

  // გაკეთებული (არა-ჩანაცვლებული შედეგით) გაგზავნები; ჩანაცვლებულების რაოდენობა
  const finished = new Set(attempts.filter((a) => !a.superseded).map((a) => a.sentTestId));
  const superseded = new Map<string, number>();
  attempts
    .filter((a) => a.superseded)
    .forEach((a) => {
      const tid = current(a.sentTest.testId); // ლიმიტი ტესტზეა (ყველა გაგზავნა ერთად)
      superseded.set(tid, (superseded.get(tid) ?? 0) + 1);
    });

  // ტესტი -> { გაუკეთებელი გაგზავნა, ხელახლა გასაკეთებელი გაგზავნა, ლიმიტი }
  const info: Record<
    string,
    { pendingSentTestId: string | null; redoSentTestId: string | null; canRetake: boolean }
  > = {};
  for (const s of sentTests) {
    const tid = current(s.testId);
    const row = (info[tid] ??= { pendingSentTestId: null, redoSentTestId: null, canRetake: true });
    // sentTests ახლიდან ძველისკენაა დალაგებული — პირველი გაუკეთებელი = ყველაზე ახალი
    if (!finished.has(s.id) && !row.pendingSentTestId) row.pendingSentTestId = s.id;
  }

  // სტატისტიკა: მცდელობები (ჩანაცვლებულების ჩათვლით), ბოლო შედეგი
  const stats: Record<
    string,
    { done: number; retaken: boolean; attempts: number; score: number; total: number; at: number }
  > = {};
  let lastDone: { tid: string; at: number } | null = null;
  for (const a of attempts) {
    const tid = current(a.sentTest.testId);
    const at = a.completedAt.getTime();
    const st = (stats[tid] ??= { done: 1, retaken: false, attempts: 0, score: 0, total: 0, at: -1 });
    st.attempts += 1;
    st.retaken = st.attempts > 1;
    if (at > st.at) {
      Object.assign(st, { score: a.score, total: a.totalQuestions, at });
      const row = (info[tid] ??= { pendingSentTestId: null, redoSentTestId: null, canRetake: true });
      row.redoSentTestId = a.sentTestId;
    }
    if (!lastDone || at > lastDone.at) lastDone = { tid, at };
  }
  const limit = retakeLimit(settings.retakeLimit);
  for (const [tid, row] of Object.entries(info)) {
    if (row.redoSentTestId) {
      row.canRetake = (superseded.get(tid) ?? 0) < limit;
    }
  }

  const resultThemes = themes.map((th) => ({
    ...th,
    tests: th.tests.map(({ publishedSnapshot, ...t }) => {
      const qs = (publishedSnapshot as { questions?: unknown[] } | null)?.questions;
      return { ...t, publishedQuestionCount: Array.isArray(qs) ? qs.length : 0 };
    }),
  }));

  return NextResponse.json({
    themes: resultThemes,
    stats: Object.fromEntries(
      Object.entries(stats).map(([k, { at: _at, ...v }]) => [k, v])
    ),
    info,
    lastDoneTestId: lastDone?.tid ?? null,
    pendingCount: sentTests.filter((s) => !finished.has(s.id)).length,
  });
}
