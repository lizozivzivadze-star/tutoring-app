import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { drillArchiveRows, withDrills } from "@/lib/drill-rows";
import { getCurrentTeacherId } from "@/lib/current-teacher";

export async function GET() {
  const teacherId = await getCurrentTeacherId();
  if (!teacherId) {
    return NextResponse.json({ error: "not authenticated" }, { status: 401 });
  }

  const attempts = await prisma.testAttempt.findMany({
    where: {
      superseded: false,
      sentTest: {
        OR: [{ group: { teacherId } }, { student: { group: { teacherId } } }],
      },
    },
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

  // მცდელობების რაოდენობა = 1 (მიმდინარე) + ჩანაცვლებული (ხელახლა გაკეთებამდე არსებული) შედეგები
  const retakes = await prisma.testAttempt.groupBy({
    by: ["sentTestId", "studentId"],
    where: {
      superseded: true,
      sentTest: {
        OR: [{ group: { teacherId } }, { student: { group: { teacherId } } }],
      },
    },
    _count: { _all: true },
  });
  const retakeCount = new Map(
    retakes.map((r) => [`${r.sentTestId}:${r.studentId}`, r._count._all])
  );

  const seen = new Set<string>();
  const rows: Record<string, unknown>[] = [];
  for (const a of attempts) {
    const key = `${a.sentTestId}:${a.student.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const st = a.sentTest;
    rows.push({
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
      attempts: 1 + (retakeCount.get(key) ?? 0),
    });
  }

  return NextResponse.json({
    rows: withDrills(rows, await drillArchiveRows({ student: { group: { teacherId } } })),
  });
}