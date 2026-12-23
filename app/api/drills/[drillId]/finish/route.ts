import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentStudentId } from "@/lib/current-student";
import { ensureDrills, type DrillKind } from "@/lib/pools";

// რენდომ/ქრეშ ტესტის დასრულება — მხოლოდ ბოლო შეკითხვის შემდეგ (done: true). ეკრანიდან გასვლა
// ტესტს აღარ ასრულებს: აპის ძველი ვერსიის ასეთი მოთხოვნა (done-ის გარეშე) იგნორდება.
// დასრულებამდე არც არქივში ჩანს და არც pool-ების რიცხვებს ცვლის. ნაპასუხები ითვლება;
// უპასუხო შეკითხვები თავიანთ pool-ში რჩება. იმავე სახის შემდეგი ტესტი მაშინვე აიწყობა.
export async function POST(req: NextRequest, { params }: { params: Promise<{ drillId: string }> }) {
  const { drillId } = await params;
  const studentId = await getCurrentStudentId();
  if (!studentId) return NextResponse.json({ error: "not authenticated" }, { status: 401 });

  const body = await req.text().then((t) => {
    try {
      return JSON.parse(t);
    } catch {
      return {};
    }
  });
  const drill = await prisma.drill.findUnique({ where: { id: drillId }, include: { answers: true } });
  if (!drill || drill.studentId !== studentId) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const total = (drill.questionIds as string[]).length;
  const correct = drill.answers.filter((a) => a.correct).length;
  if (!drill.completedAt && (body?.done === true || drill.answers.length >= total)) {
    const d = Number(body?.durationSeconds);
    await prisma.drill.update({
      where: { id: drillId },
      data: {
        completedAt: new Date(),
        score: correct,
        durationSeconds: Number.isFinite(d) && d >= 0 ? Math.round(d) : null,
      },
    });
  }
  const { pools } = await ensureDrills(studentId);
  return NextResponse.json({
    correct,
    total,
    poolLeft: pools[drill.kind as DrillKind] ?? 0,
  });
}
