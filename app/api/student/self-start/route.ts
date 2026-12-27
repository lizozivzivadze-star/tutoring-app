import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentStudentId } from "@/lib/current-student";
import { allVersionIds } from "@/lib/done-tests";

// მოსწავლე „ტესტები" გვერდიდან ტესტს თვითონ იწყებს: იქმნება ჩვეულებრივი გაგზავნა
// (ტაიმერი ჩართული, „უკან" გამორთული) — შედეგი არქივში და სტატისტიკაში ისე ჩანს, როგორც სხვა ტესტების.
// თუ ამ ტესტის გაუკეთებელი გაგზავნა უკვე არსებობს, ის ბრუნდება (ახალი არ იქმნება).
export async function POST(req: NextRequest) {
  const studentId = await getCurrentStudentId();
  if (!studentId) {
    return NextResponse.json({ error: "not authenticated" }, { status: 401 });
  }

  const { testId } = await req.json().catch(() => ({}));
  if (!testId || typeof testId !== "string") {
    return NextResponse.json({ error: "invalid request" }, { status: 400 });
  }

  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: { groupId: true, group: { select: { teacherId: true, testerId: true } } },
  });
  if (!student?.group) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  // ტესტი მოსწავლის მასწავლებლის/ტესტერის თემებიდან, გამოქვეყნებული, ღია, mcq ან რუკის ანალიზი
  const test = await prisma.test.findFirst({
    where: {
      id: testId,
      type: { in: ["type1", "type2"] },
      published: true,
      activated: true,
      replacedById: null,
      theme: student.group.testerId
        ? { testerId: student.group.testerId }
        : { tester: { teacherAccess: { some: { teacherId: student.group.teacherId ?? "" } } } },
    },
    select: { id: true },
  });
  if (!test) {
    return NextResponse.json({ error: "ტესტი ვერ მოიძებნა." }, { status: 404 });
  }

  // გაუკეთებელი გაგზავნა უკვე არის? — ის გამოვიყენოთ
  const pending = await prisma.sentTest.findFirst({
    where: {
      testId,
      engine: "mcq",
      OR: [{ studentId }, ...(student.groupId ? [{ groupId: student.groupId }] : [])],
      attempts: { none: { studentId } },
    },
    orderBy: { sentAt: "desc" },
    select: { id: true },
  });
  if (pending) return NextResponse.json({ sentTestId: pending.id });

  // უკვე გაკეთებული ტესტი აქედან თავიდან არ იწყება — მხოლოდ 🔄-ით, ლიმიტის ფარგლებში
  const done = await prisma.testAttempt.findFirst({
    where: { studentId, sentTest: { testId: { in: await allVersionIds(testId) } } },
    select: { id: true },
  });
  if (done) {
    return NextResponse.json({ error: "ეს ტესტი უკვე გაკეთებული გაქვს." }, { status: 403 });
  }

  const sent = await prisma.sentTest.create({
    data: { studentId, testId, timerEnabled: true, allowBack: false, engine: "mcq" },
    select: { id: true },
  });
  return NextResponse.json({ sentTestId: sent.id });
}
