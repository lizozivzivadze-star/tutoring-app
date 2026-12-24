import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentStudentId } from "@/lib/current-student";

export async function POST(req: NextRequest) {
  const studentId = await getCurrentStudentId();
  if (!studentId) {
    return NextResponse.json({ error: "not authenticated" }, { status: 401 });
  }

  const {
    sentTestId,
    answers,
    durationSeconds,
  }: {
    sentTestId: string;
    answers: { questionId: string; selectedOptionId: string | null }[];
    durationSeconds?: number | null;
  } = await req.json();

  if (!sentTestId || !Array.isArray(answers)) {
    return NextResponse.json({ error: "invalid request" }, { status: 400 });
  }

  const student = await prisma.student.findUnique({ where: { id: studentId } });

  const sentTest = await prisma.sentTest.findUnique({
    where: { id: sentTestId },
    include: {
      test: {
        include: {
          questions: { include: { options: true } },
        },
      },
    },
  });

  const authorized =
  !!sentTest &&
  ((sentTest.groupId && sentTest.groupId === student?.groupId) ||
    sentTest.studentId === studentId);

if (!authorized) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const existing = await prisma.testAttempt.findFirst({
    where: { sentTestId, studentId, superseded: false },
  });
  if (existing) {
    return NextResponse.json({ attempt: existing });
  }

  // ტესტი განახლდა (ახალი ვერსია), სანამ მოსწავლე აკეთებდა — ძველი
  // შეკითხვების პასუხებს ახალ ვერსიაზე ვერ შევაფასებთ
  const currentIds = new Set(sentTest.test.questions.map((q) => q.id));
  if (answers.some((a) => a.questionId && !currentIds.has(a.questionId))) {
    return NextResponse.json(
      { error: "ტესტი განახლდა, სანამ მას აკეთებდით. გთხოვთ, დაიწყოთ თავიდან." },
      { status: 409 }
    );
  }

  // მხოლოდ ბოლომდე გაკეთებული ტესტი ინახება: ყოველ შეკითხვაზე ჩანაწერი უნდა მოვიდეს
  // (დროის გასვლისას — უპასუხოდ, null). ნახევარი ტესტი არქივში არ ხვდება.
  const seen = new Set(answers.map((a) => a.questionId));
  if (sentTest.test.questions.some((q) => !seen.has(q.id))) {
    return NextResponse.json(
      { error: "ტესტი ბოლომდე არ არის გაკეთებული. გთხოვთ, გააგრძელოთ." },
      { status: 400 }
    );
  }

  // Score is computed here from the stored correct options — never
  // taken from the client — so nothing about scoring can be spoofed
  // by editing the request.
  let score = 0;
  const answerByQuestion = new Map(
    answers.map((a) => [a.questionId, a.selectedOptionId])
  );

  for (const question of sentTest.test.questions) {
    const selectedOptionId = answerByQuestion.get(question.id) ?? null;
    const correctOption = question.options.find((o) => o.isCorrect);
    if (selectedOptionId && correctOption?.id === selectedOptionId) {
      score += 1;
    }
  }

  const attempt = await prisma.testAttempt.create({
    data: {
      sentTestId,
      studentId,
      score,
      totalQuestions: sentTest.test.questions.length,
      durationSeconds:
        typeof durationSeconds === "number" &&
        Number.isFinite(durationSeconds) &&
        durationSeconds >= 0
          ? Math.round(durationSeconds)
          : null,
      answers: {
        create: sentTest.test.questions.map((q) => ({
          questionId: q.id,
          selectedOptionId: answerByQuestion.get(q.id) ?? null,
        })),
      },
    },
  });

  return NextResponse.json({ attempt });
}
