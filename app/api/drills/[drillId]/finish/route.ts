import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentStudentId } from "@/lib/current-student";
import { ensureDrills, type DrillKind } from "@/lib/pools";

// რენდომ/ქრეშ ტესტის დასრულება (ბოლო შეკითხვა ან ეკრანიდან გასვლა). ნაპასუხები ითვლება;
// უპასუხო შეკითხვები თავიანთ pool-ში რჩება. იმავე სახის შემდეგი ტესტი მაშინვე აიწყობა.
export async function POST(req: NextRequest, { params }: { params: Promise<{ drillId: string }> }) {
  const { drillId } = await params;
  const studentId = await getCurrentStudentId();
  if (!studentId) return NextResponse.json({ error: "not authenticated" }, { status: 401 });

  // sendBeacon-ით (ეკრანიდან გასვლისას) ტექსტად მოდის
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
  const correct = drill.answers.filter((a) => a.correct).length;
  if (!drill.completedAt) {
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
    total: (drill.questionIds as string[]).length,
    poolLeft: pools[drill.kind as DrillKind] ?? 0,
  });
}
