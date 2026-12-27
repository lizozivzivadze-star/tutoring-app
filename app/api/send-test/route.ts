import { NextRequest, NextResponse, after } from "next/server";
import { notifyNewTest } from "@/lib/push";
import { prisma } from "@/lib/prisma";
import { getCurrentTeacherId } from "@/lib/current-teacher";
import { SEND_LIMIT_ERROR, sendLimitReached } from "@/lib/done-tests";

export async function POST(req: NextRequest) {
  const teacherId = await getCurrentTeacherId();
  if (!teacherId) {
    return NextResponse.json({ error: "not authenticated" }, { status: 401 });
  }

  const { groupId, studentId, testId, timerEnabled, allowBack, engine: rawEngine } = await req.json();
  // FlashCards: იგივე mcq ტესტი, სხვა ფორმით (შედეგი არ ინახება)
  const engine = rawEngine === "flashcards" ? "flashcards" : "mcq";
  const settings = {
  timerEnabled: timerEnabled !== false,
  allowBack: timerEnabled === false ? Boolean(allowBack) : false,
};
  if (!testId || (!groupId && !studentId) || (groupId && studentId)) {
    return NextResponse.json({ error: "invalid request" }, { status: 400 });
  }

  const test = await prisma.test.findUnique({
    where: { id: testId },
    include: { theme: true },
  });
  if (!test) {
    return NextResponse.json({ error: "ტესტი ვერ მოიძებნა" }, { status: 404 });
  }
  const hasAccess = await prisma.testerTeacherAccess.findUnique({
    where: {
      testerId_teacherId: { testerId: test.theme.testerId, teacherId },
    },
  });
  if (!hasAccess) {
    return NextResponse.json({ error: "ტესტი ვერ მოიძებნა" }, { status: 404 });
  }
  // რუკის ანალიზი ერთი გვერდია — უკან დაბრუნება არ სჭირდება
  if (test.type === "type2") settings.allowBack = false;
  if (engine === "flashcards" && test.type !== "type1") {
    return NextResponse.json({ error: "FlashCards მხოლოდ MCQ ტესტისთვისაა" }, { status: 400 });
  }
  if (!test.published || !test.activated) {
    return NextResponse.json(
      { error: "გაუააქტიურებელი ტესტის გაგზავნა არ შეიძლება" },
      { status: 400 }
    );
  }

  if (studentId) {
    const student = await prisma.student.findUnique({
      where: { id: studentId },
      include: { group: true },
    });
    if (!student || student.group?.teacherId !== teacherId) {
      return NextResponse.json({ error: "მოსწავლე ვერ მოიძებნა" }, { status: 404 });
    }
   const pending = await prisma.sentTest.findFirst({
      where: { studentId, testId, engine, attempts: { none: {} } },
      select: { id: true },
    });
    if (pending) {
      return NextResponse.json({ error: "duplicate" }, { status: 409 });
    }
    if (engine === "mcq" && (await sendLimitReached(testId, [studentId])).has(studentId)) {
      return NextResponse.json({ error: SEND_LIMIT_ERROR }, { status: 403 });
    }
    const sentTest = await prisma.sentTest.create({ data: { studentId, testId, ...settings, engine } })
    // notification მოსწავლის ტელეფონზე — პასუხის გაგზავნის შემდეგ, ფონზე
    after(() => notifyNewTest([studentId]));
    return NextResponse.json({ sentTest });
  }

  const group = await prisma.group.findUnique({ where: { id: groupId } });
  if (!group || group.teacherId !== teacherId) {
    return NextResponse.json({ error: "ჯგუფი ვერ მოიძებნა" }, { status: 404 });
  }
  const students = await prisma.student.findMany({
    where: { groupId },
    select: { id: true },
  });
  if (students.length === 0) {
    return NextResponse.json(
      { error: "ჯგუფში მოსწავლე არ არის დამატებული, ტესტი ვერ გაიგზავნება" },
      { status: 400 }
    );
  }

  const pending = await prisma.sentTest.findMany({
    where: {
      testId,
      studentId: { in: students.map((s) => s.id) },
      engine,
      attempts: { none: {} },
    },
    select: { studentId: true },
  });
  const pendingIds = new Set(pending.map((p) => p.studentId));
  // ვისაც უკვე ორჯერ აქვს გაგზავნილი, აღარ ეგზავნება (FlashCards-ს ლიმიტი არ აქვს)
  const limited =
    engine === "mcq" ? await sendLimitReached(testId, students.map((s) => s.id)) : new Set<string>();
  const toSend = students.filter((s) => !pendingIds.has(s.id) && !limited.has(s.id));
  if (toSend.length === 0) {
    if (pendingIds.size === 0) {
      return NextResponse.json({ error: SEND_LIMIT_ERROR }, { status: 403 });
    }
    return NextResponse.json({ error: "duplicate" }, { status: 409 });
  }

  const sentAt = new Date();
  const result = await prisma.sentTest.createMany({
    data: toSend.map((s) => ({ studentId: s.id, testId, sentAt, ...settings, engine })),
  });
  // notification მოსწავლეების ტელეფონებზე — პასუხის გაგზავნის შემდეგ, ფონზე
  after(() => notifyNewTest(toSend.map((s) => s.id)));
  return NextResponse.json({ count: result.count });
}