import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { drillArchiveRows, withDrills } from "@/lib/drill-rows";
import { getCurrentStudentId } from "@/lib/current-student";
import { getSettings } from "@/lib/settings";
import { currentVersionResolver, retakeLimit } from "@/lib/done-tests";

export async function GET() {
  const studentId = await getCurrentStudentId();
  if (!studentId) {
    return NextResponse.json({ error: "not authenticated" }, { status: 401 });
  }

  const attempts = await prisma.testAttempt.findMany({
    where: { studentId, superseded: false },
    orderBy: [{ sentTest: { sentAt: "desc" } }, { completedAt: "desc" }],
    select: {
      id: true,
      durationSeconds: true,
      sentTestId: true,
      score: true,
      totalQuestions: true,
      sentTest: {
        select: {
          id: true,
          testId: true,
          sentAt: true,
          groupId: true,
          test: { select: { title: true } },
        },
      },
      student: {
        select: {
          id: true,
          name: true,
          surname: true,
          order: true,
          group: { select: { id: true, name: true, order: true } },
        },
      },
    },
  });

  // რამდენჯერ გააკეთა თითოეული ტესტი ხელახლა (ჩანაცვლებული შედეგების რაოდენობა)
  const [settings, retakes] = await Promise.all([
    getSettings(),
    prisma.testAttempt.findMany({
      where: { studentId, superseded: true },
      select: { sentTest: { select: { testId: true } } },
    }),
  ]);
  // ლიმიტი ტესტზეა: ყველა გაგზავნა და ვერსია ერთად ითვლება
  const current = await currentVersionResolver([
    ...attempts.map((a) => a.sentTest.testId),
    ...retakes.map((r) => r.sentTest.testId),
  ]);
  const retakeCount = new Map<string, number>();
  for (const r of retakes) {
    const tid = current(r.sentTest.testId);
    retakeCount.set(tid, (retakeCount.get(tid) ?? 0) + 1);
  }
  const limit = retakeLimit(settings.retakeLimit);

  const seen = new Set<string>();
  const rows: Record<string, unknown>[] = [];
  for (const a of attempts) {
    if (seen.has(a.sentTestId)) continue;
    seen.add(a.sentTestId);
    const st = a.sentTest;
    rows.push({
      sentTestId: a.sentTestId,
      canRetake: (retakeCount.get(current(st.testId)) ?? 0) < limit,
      eventKey: st.groupId ? st.id : `${st.testId}|${st.sentAt.toISOString()}`,
      sentAt: st.sentAt.toISOString(),
      testId: st.testId,
      testTitle: st.test.title,
      groupId: a.student.group?.id ?? null,
      groupName: a.student.group?.name ?? "ჯგუფის გარეშე",
      groupOrder: a.student.group?.order ?? 9999,
      studentId: a.student.id,
      studentName:
        [a.student.name, a.student.surname].filter(Boolean).join(" ") || "—",
      studentOrder: a.student.order,
      attemptId: a.id,
      durationSeconds: a.durationSeconds,
      score: a.score,
      total: a.totalQuestions,
    });
  }

  return NextResponse.json({ rows: withDrills(rows, await drillArchiveRows({ studentId })) });
}