import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { resolveTarget } from "@/lib/done-tests";

// გაგზავნამდე შემოწმება: არჩეულ მოსწავლეს/ჯგუფს ეს ტესტი უკვე გაკეთებული აქვს?
// ?testId=...&studentId=... ან &groupId=...
// ტესტის ძველი ვერსიები (replacedById) იგივე ტესტად ითვლება.
export async function GET(req: NextRequest) {
  const target = await resolveTarget(req.nextUrl.searchParams);
  if (!target.ok) return target.response;
  const { studentIds } = target;

  const testId = req.nextUrl.searchParams.get("testId");
  if (!testId) {
    return NextResponse.json({ error: "invalid request" }, { status: 400 });
  }

  // ეს ტესტი + მისი ყველა ძველი ვერსია
  const ids = new Set([testId]);
  let frontier = [testId];
  for (let i = 0; i < 50 && frontier.length > 0; i++) {
    const older = await prisma.test.findMany({
      where: { replacedById: { in: frontier } },
      select: { id: true },
    });
    frontier = older.map((t) => t.id).filter((id) => !ids.has(id));
    frontier.forEach((id) => ids.add(id));
  }

  const done = await prisma.testAttempt.findMany({
    where: { studentId: { in: studentIds }, sentTest: { testId: { in: Array.from(ids) } } },
    distinct: ["studentId"],
    select: { studentId: true },
  });

  return NextResponse.json({ done: done.length, groupSize: studentIds.length });
}
