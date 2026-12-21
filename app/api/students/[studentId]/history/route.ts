import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { drillArchiveRows, withDrills } from "@/lib/drill-rows";
import { getCurrentTeacherId } from "@/lib/current-teacher";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ studentId: string }> }
) {
  const { studentId } = await params;
  const teacherId = await getCurrentTeacherId();
  if (!teacherId) {
    return NextResponse.json({ error: "not authenticated" }, { status: 401 });
  }

  // Same ownership shape as /api/students/[studentId]: a student only
  // belongs to a teacher through their current group.
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    include: { group: true },
  });
  if (!student || student.group?.teacherId !== teacherId) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  // იგივე ფორმა და რიგი, რაც მოსწავლის საკუთარ არქივს აქვს (/api/student/archive),
  // რომ მასწავლებელმაც ზუსტად ის ხედი დაინახოს, რასაც მოსწავლე
  const attempts = await prisma.testAttempt.findMany({
    where: { studentId, superseded: false },
    include: { sentTest: { include: { test: true } } },
    orderBy: [{ sentTest: { sentAt: "desc" } }, { completedAt: "desc" }],
  });

  const studentName =
    [student.name, student.surname].filter(Boolean).join(" ") || "—";
  const rows = attempts.map((a) => {
    const st = a.sentTest;
    return {
      eventKey: st.groupId ? st.id : `${st.testId}|${st.sentAt.toISOString()}`,
      sentAt: st.sentAt.toISOString(),
      testId: st.testId,
      testTitle: st.test.title,
      groupId: student.group?.id ?? null,
      groupName: student.group?.name ?? "ჯგუფის გარეშე",
      groupOrder: student.group?.order ?? 9999,
      studentId: student.id,
      studentName,
      studentOrder: student.order,
      attemptId: a.id,
      durationSeconds: a.durationSeconds,
      score: a.score,
      total: a.totalQuestions,
    };
  });

  return NextResponse.json({ rows: withDrills(rows, await drillArchiveRows({ studentId })) });
}
