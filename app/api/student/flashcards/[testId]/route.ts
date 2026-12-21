import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentStudentId } from "@/lib/current-student";

// FlashCards: mcq ტესტის შეკითხვები და მათი სწორი პასუხები (წყვილები). შედეგი არ ინახება.
async function accessibleTest(studentId: string, testId: string) {
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: { group: { select: { teacherId: true, testerId: true } } },
  });
  const group = student?.group;
  if (!group) return null;
  const test = await prisma.test.findUnique({
    where: { id: testId },
    include: {
      theme: { select: { name: true, testerId: true } },
      questions: { orderBy: { order: "asc" }, include: { options: true } },
    },
  });
  if (!test || test.type !== "type1" || !test.published || !test.activated || test.replacedById) return null;
  const allowed = group.testerId
    ? test.theme.testerId === group.testerId
    : !!group.teacherId &&
      !!(await prisma.testerTeacherAccess.findUnique({
        where: { testerId_teacherId: { testerId: test.theme.testerId, teacherId: group.teacherId } },
      }));
  return allowed ? test : null;
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ testId: string }> }) {
  const { testId } = await params;
  const studentId = await getCurrentStudentId();
  if (!studentId) return NextResponse.json({ error: "not authenticated" }, { status: 401 });
  const test = await accessibleTest(studentId, testId);
  if (!test) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({
    title: test.title,
    theme: `${test.theme.name} - ${test.title}`,
    cards: test.questions
      .map((q) => ({ id: q.id, question: q.prompt, answer: q.options.find((o) => o.isCorrect)?.text ?? "" }))
      .filter((c) => c.answer),
  });
}

// რაუნდი დასრულდა: მასწავლებლის გამოგზავნილი FlashCards „ახალი ტესტებიდან" ქრება
export async function POST(req: NextRequest, { params }: { params: Promise<{ testId: string }> }) {
  const { testId } = await params;
  const studentId = await getCurrentStudentId();
  if (!studentId) return NextResponse.json({ error: "not authenticated" }, { status: 401 });
  const { sentTestId } = await req.json().catch(() => ({}));
  if (typeof sentTestId === "string") {
    await prisma.sentTest.deleteMany({
      where: { id: sentTestId, testId, studentId, engine: "flashcards" },
    });
  }
  return NextResponse.json({ ok: true });
}
