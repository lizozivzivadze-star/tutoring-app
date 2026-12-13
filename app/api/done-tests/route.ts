import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentTeacherId, getCurrentTesterId } from "@/lib/current-teacher";

// „გაკეთებული ტესტები" popup (ჯგუფების ტაბი, tests-done აიქონი).
// ?studentId=... ან ?groupId=...  — მასწავლებელი ან ტესტერი.
// აბრუნებს თემებს (როგორც „ტესტები" ტაბში) და თითო ტესტის სტატისტიკას:
//   მოსწავლე: გაკეთებულია თუ არა, მცდელობების რაოდენობა, ბოლო შედეგი
//   ჯგუფი:    რამდენმა გააკეთა ჯგუფიდან, ბოლო შედეგების საშუალო
// ტესტის ძველი ვერსიების (replacedById) მცდელობები ახალ ვერსიას ეთვლება.
export async function GET(req: NextRequest) {
  const testerId = await getCurrentTesterId();
  const teacherId = testerId ? null : await getCurrentTeacherId();
  if (!testerId && !teacherId) {
    return NextResponse.json({ error: "not authenticated" }, { status: 401 });
  }

  const studentId = req.nextUrl.searchParams.get("studentId");
  const groupId = req.nextUrl.searchParams.get("groupId");
  if ((!studentId && !groupId) || (studentId && groupId)) {
    return NextResponse.json({ error: "invalid request" }, { status: 400 });
  }

  const owns = (g: { teacherId: string | null; testerId: string | null } | null) =>
    !!g && (testerId ? g.testerId === testerId : g.teacherId === teacherId);

  let studentIds: string[];
  if (studentId) {
    const student = await prisma.student.findUnique({
      where: { id: studentId },
      select: { group: { select: { teacherId: true, testerId: true } } },
    });
    if (!student || !owns(student.group)) {
      return NextResponse.json({ error: "მოსწავლე ვერ მოიძებნა" }, { status: 404 });
    }
    studentIds = [studentId];
  } else {
    const group = await prisma.group.findUnique({
      where: { id: groupId! },
      select: { teacherId: true, testerId: true, students: { select: { id: true } } },
    });
    if (!group || !owns(group)) {
      return NextResponse.json({ error: "ჯგუფი ვერ მოიძებნა" }, { status: 404 });
    }
    studentIds = group.students.map((s) => s.id);
  }

  const [themes, attempts, lastSent] = await Promise.all([
    prisma.theme.findMany({
      where: testerId
        ? { testerId }
        : { tester: { teacherAccess: { some: { teacherId: teacherId! } } } },
      orderBy: { order: "asc" },
      select: {
        id: true,
        name: true,
        iconUpdatedAt: true,
        tests: {
          where: { replacedById: null }, // ძველი ვერსიები არ ჩანს
          orderBy: { order: "asc" },
          select: {
            id: true,
            type: true,
            order: true,
            title: true,
            published: true,
            activated: true,
          },
        },
      },
    }),
    prisma.testAttempt.findMany({
      where: { studentId: { in: studentIds } },
      select: {
        studentId: true,
        score: true,
        totalQuestions: true,
        completedAt: true,
        sentTest: { select: { testId: true } },
      },
    }),
    prisma.sentTest.findFirst({
      where: { studentId: { in: studentIds } },
      orderBy: { sentAt: "desc" },
      select: { testId: true },
    }),
  ]);

  // ძველი ვერსია -> მიმდინარე ვერსია (replacedById ჯაჭვით)
  const next = new Map<string, string | null>();
  let unknown = Array.from(
    new Set([...attempts.map((a) => a.sentTest.testId), ...(lastSent ? [lastSent.testId] : [])])
  );
  while (unknown.length > 0) {
    const rows = await prisma.test.findMany({
      where: { id: { in: unknown } },
      select: { id: true, replacedById: true },
    });
    rows.forEach((r) => next.set(r.id, r.replacedById));
    unknown = rows
      .map((r) => r.replacedById)
      .filter((id): id is string => !!id && !next.has(id));
  }
  function current(id: string) {
    let cur = id;
    for (let i = 0; i < 50; i++) {
      const n = next.get(cur);
      if (!n) break;
      cur = n;
    }
    return cur;
  }

  // ტესტი -> მოსწავლე -> { მცდელობები, ბოლო შედეგი }
  type PerStudent = { count: number; score: number; total: number; at: number };
  const byTest = new Map<string, Map<string, PerStudent>>();
  for (const a of attempts) {
    const tid = current(a.sentTest.testId);
    let m = byTest.get(tid);
    if (!m) byTest.set(tid, (m = new Map()));
    const at = a.completedAt.getTime();
    const prev = m.get(a.studentId);
    if (!prev) {
      m.set(a.studentId, { count: 1, score: a.score, total: a.totalQuestions, at });
    } else {
      prev.count += 1;
      if (at > prev.at) Object.assign(prev, { score: a.score, total: a.totalQuestions, at });
    }
  }

  const stats: Record<
    string,
    { done: number; retaken: boolean; attempts: number; score: number; total: number }
  > = {};
  byTest.forEach((m, tid) => {
    const list = Array.from(m.values());
    const avg = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
    stats[tid] = {
      done: list.length, // რამდენმა მოსწავლემ გააკეთა
      retaken: list.some((s) => s.count > 1),
      attempts: list.reduce((s, x) => s + x.count, 0),
      score: Math.round(avg(list.map((s) => s.score)) * 10) / 10,
      total: Math.round(avg(list.map((s) => s.total))),
    };
  });

  return NextResponse.json({
    themes,
    stats,
    groupSize: studentIds.length,
    lastTestId: lastSent ? current(lastSent.testId) : null,
  });
}
