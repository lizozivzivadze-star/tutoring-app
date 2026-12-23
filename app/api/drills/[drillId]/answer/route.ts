import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentStudentId } from "@/lib/current-student";

// რენდომ/ქრეშ ტესტის პასუხი: მაშინვე ინახება (pool-ები მხოლოდ დასრულებისას იცვლება) და პასუხად
// სწორი ვარიანტი ბრუნდება — მოსწავლეს ეგრევე უჩანს, სწორად უპასუხა თუ არა.
export async function POST(req: NextRequest, { params }: { params: Promise<{ drillId: string }> }) {
  const { drillId } = await params;
  const studentId = await getCurrentStudentId();
  if (!studentId) return NextResponse.json({ error: "not authenticated" }, { status: 401 });

  const { questionId, selectedOptionId } = await req.json().catch(() => ({}));
  const drill = await prisma.drill.findUnique({ where: { id: drillId } });
  if (!drill || drill.studentId !== studentId || !(drill.questionIds as string[]).includes(questionId)) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const question = await prisma.question.findUnique({
    where: { id: questionId },
    include: { options: { select: { id: true, isCorrect: true } } },
  });
  if (!question) return NextResponse.json({ error: "not found" }, { status: 404 });
  const correctOptionId = question.options.find((o) => o.isCorrect)?.id ?? null;

  const existing = await prisma.drillAnswer.findUnique({
    where: { drillId_questionId: { drillId, questionId } },
  });
  if (existing || drill.completedAt) {
    return NextResponse.json({ correctOptionId, correct: existing?.correct ?? false });
  }
  const selected =
    typeof selectedOptionId === "string" && question.options.some((o) => o.id === selectedOptionId)
      ? selectedOptionId
      : null;
  const correct = !!selected && selected === correctOptionId;
  await prisma.drillAnswer.create({
    data: { drillId, questionId, selectedOptionId: selected, correct },
  });
  return NextResponse.json({ correctOptionId, correct });
}
