import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentStudentId } from "@/lib/current-student";
import { getCurrentTeacherId, getCurrentTesterId } from "@/lib/current-teacher";
import { drillTitle } from "@/lib/pools";

// რენდომ/ქრეშ ტესტი: მოსწავლისთვის — გასაკეთებლად (სწორი პასუხების გარეშე) ან,
// დასრულებულის შემთხვევაში, განსახილველად; მასწავლებლისთვის/ტესტერისთვის — მხოლოდ განხილვა.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ drillId: string }> }) {
  const { drillId } = await params;
  const drill = await prisma.drill.findUnique({
    where: { id: drillId },
    include: {
      answers: true,
      student: { select: { id: true, name: true, surname: true, group: { select: { teacherId: true, testerId: true } } } },
    },
  });
  if (!drill) return NextResponse.json({ error: "not found" }, { status: 404 });

  const studentId = await getCurrentStudentId();
  let allowed = !!studentId && drill.studentId === studentId;
  if (!allowed && !studentId) {
    const teacherId = await getCurrentTeacherId();
    const testerId = teacherId ? null : await getCurrentTesterId();
    allowed =
      (!!teacherId && drill.student.group?.teacherId === teacherId) ||
      (!!testerId && drill.student.group?.testerId === testerId);
  }
  if (!allowed) return NextResponse.json({ error: "not found" }, { status: 404 });

  const ids = drill.questionIds as string[];
  const questions = await prisma.question.findMany({
    where: { id: { in: ids } },
    include: {
      options: { orderBy: { order: "asc" } },
      test: { select: { title: true, theme: { select: { name: true } } } },
    },
  });
  const byId = new Map(questions.map((q) => [q.id, q]));
  const answers = new Map(drill.answers.map((a) => [a.questionId, a]));
  const completed = !!drill.completedAt;

  return NextResponse.json({
    id: drill.id,
    kind: drill.kind,
    title: drillTitle(ids.length),
    completedAt: drill.completedAt?.toISOString() ?? null,
    durationSeconds: drill.durationSeconds,
    score: drill.score,
    studentName: [drill.student.name, drill.student.surname].filter(Boolean).join(" ") || "—",
    questions: ids
      .map((id) => byId.get(id))
      .filter((q): q is NonNullable<typeof q> => !!q)
      .map((q) => {
        const a = answers.get(q.id);
        return {
          id: q.id,
          prompt: q.prompt,
          theme: `${q.test.theme.name} - ${q.test.title}`,
          options: q.options.map((o) => ({ id: o.id, text: o.text })),
          answered: !!a,
          // სწორი პასუხი მხოლოდ დასრულებულ ტესტში ან უკვე ნაპასუხებ შეკითხვაზე
          selectedOptionId: a?.selectedOptionId ?? null,
          correctOptionId: completed || a ? q.options.find((o) => o.isCorrect)?.id ?? null : null,
        };
      }),
  });
}
