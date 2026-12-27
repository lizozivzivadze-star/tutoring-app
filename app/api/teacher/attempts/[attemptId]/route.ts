import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentTeacherId } from "@/lib/current-teacher";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ attemptId: string }> }
) {
  const { attemptId } = await params;
  const teacherId = await getCurrentTeacherId();
  if (!teacherId) {
    return NextResponse.json({ error: "not authenticated" }, { status: 401 });
  }

  const attempt = await prisma.testAttempt.findUnique({
    where: { id: attemptId },
    include: {
      student: { include: { group: true } },
      // შეკითხვები და პასუხები იმ ვერსიიდან, რომელზეც მოსწავლემ ტესტი გააკეთა
      // (და არა ტესტის მიმდინარე ვერსიიდან) — რედაქტირების შემდეგ ძველი შედეგი არ იცვლება
      answers: {
        include: {
          question: {
            include: {
              options: { orderBy: { order: "asc" } },
              test: { select: { mapImageId: true } },
            },
          },
        },
      },
      sentTest: { include: { test: true } },
    },
  });

  // Same ownership rule as everywhere else: this student has to
  // currently sit in one of this teacher's groups.
  if (!attempt || attempt.student.group?.teacherId !== teacherId) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const answered = [...attempt.answers].sort(
    (a, b) => a.question.order - b.question.order
  );

  return NextResponse.json({
    attemptId: attempt.id,
    testTitle: attempt.sentTest.test.title,
    mapImageId: answered[0]?.question.test.mapImageId ?? null,
    completedAt: attempt.completedAt,
    durationSeconds: attempt.durationSeconds,
    score: attempt.score,
    totalQuestions: attempt.totalQuestions,
    studentName: [attempt.student.name, attempt.student.surname]
      .filter(Boolean)
      .join(" "),
    questions: answered.map(({ question: q, selectedOptionId }) => {
      const correctOption = q.options.find((o) => o.isCorrect);
      const selectedOption = q.options.find((o) => o.id === selectedOptionId);
      return {
        id: q.id,
        prompt: q.prompt,
        correctAnswer: correctOption?.text ?? "",
        yourAnswer: selectedOption?.text ?? "(პასუხის გარეშე)",
      };
    }),
  });
}
