import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { MAX_SENDS, resolveTarget } from "@/lib/done-tests";

// „გაკეთებული ტესტები" popup (ჯგუფების ტაბი, tests-done აიქონი).
// ?studentId=... ან ?groupId=...  — მასწავლებელი ან ტესტერი.
// აბრუნებს თემებს (როგორც „ტესტები" ტაბში) და თითო ტესტის სტატისტიკას:
//   მოსწავლე: გაკეთებულია თუ არა, მცდელობების რაოდენობა, ბოლო შედეგი
//   ჯგუფი:    რამდენმა გააკეთა ჯგუფიდან, ბოლო შედეგების საშუალო
// sentIds: გაგზავნილი, ჯერ გაუკეთებელი ტესტები (როგორც „გაგზავნილი ტესტების" სიაში) — „გაგზავნილია".
// resendLockedIds: ახლა ვერავის გაეგზავნება (ორჯერ უკვე გაეგზავნა, ან გაგზავნილი ჯერ არ
// გაუკეთებია) — 🔄 ჩაკეტილია.
// ტესტის ძველი ვერსიების (replacedById) მცდელობები ახალ ვერსიას ეთვლება.
export async function GET(req: NextRequest) {
  const target = await resolveTarget(req.nextUrl.searchParams);
  if (!target.ok) return target.response;
  const { testerId, teacherId, studentIds } = target;

  const [themes, attempts, lastSent, pending, sends] = await Promise.all([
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
      where: { studentId: { in: studentIds }, engine: "mcq" },
      orderBy: { sentAt: "desc" },
      select: { testId: true },
    }),
    prisma.sentTest.findMany({
      where: {
        engine: "mcq",
        attempts: { none: {} },
        OR: [
          { studentId: { in: studentIds } },
          { group: { students: { some: { id: { in: studentIds } } } } },
        ],
      },
      select: { testId: true },
    }),
    prisma.sentTest.findMany({
      where: {
        engine: "mcq",
        OR: [
          { studentId: { in: studentIds } },
          { group: { students: { some: { id: { in: studentIds } } } } },
        ],
      },
      select: {
        testId: true,
        studentId: true,
        _count: { select: { attempts: true } },
        group: { select: { students: { select: { id: true } } } },
      },
    }),
  ]);

  // ძველი ვერსია -> მიმდინარე ვერსია (replacedById ჯაჭვით)
  const next = new Map<string, string | null>();
  let unknown = Array.from(
    new Set([
      ...attempts.map((a) => a.sentTest.testId),
      ...(lastSent ? [lastSent.testId] : []),
      ...pending.map((p) => p.testId),
      ...sends.map((s) => s.testId),
    ])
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

  // ტესტი -> მოსწავლე -> რამდენჯერ გაეგზავნა
  const sendCount = new Map<string, Map<string, number>>();
  const waiting = new Set<string>(); // "ტესტი:მოსწავლე" — გაგზავნილია, ჯერ არ გაუკეთებია
  for (const s of sends) {
    const tid = current(s.testId);
    let m = sendCount.get(tid);
    if (!m) sendCount.set(tid, (m = new Map()));
    if (s.studentId && s._count.attempts === 0) waiting.add(`${tid}:${s.studentId}`);
    const ids = s.studentId ? [s.studentId] : s.group?.students.map((x) => x.id) ?? [];
    for (const id of ids) m.set(id, (m.get(id) ?? 0) + 1);
  }
  const resendLockedIds = Array.from(sendCount.entries())
    .filter(([tid, m]) =>
      studentIds.every((id) => (m.get(id) ?? 0) >= MAX_SENDS || waiting.has(`${tid}:${id}`))
    )
    .map(([tid]) => tid);

  return NextResponse.json({
    themes,
    stats,
    groupSize: studentIds.length,
    lastTestId: lastSent ? current(lastSent.testId) : null,
    resendLockedIds,
    sentIds: Array.from(new Set(pending.map((p) => current(p.testId)))),
  });
}
