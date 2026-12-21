import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { drillTitle } from "@/lib/pools";

// დასრულებული რენდომ/ქრეშ ტესტები არქივის („ყველა გაკეთებული ტესტი") სტრიქონებად.
// kind-ით არქივი მათ ფერით გამოყოფს (რენდომი — ოქროსფრად, ქრეში — წითლად).
export async function drillArchiveRows(where: Prisma.DrillWhereInput) {
  const drills = await prisma.drill.findMany({
    where: { ...where, completedAt: { not: null } },
    orderBy: { completedAt: "desc" },
    select: {
      id: true,
      kind: true,
      questionIds: true,
      completedAt: true,
      score: true,
      durationSeconds: true,
      student: {
        select: {
          id: true,
          name: true,
          surname: true,
          order: true,
          group: { select: { id: true, name: true, order: true } },
        },
      },
    },
  });
  return drills.map((d) => {
    const total = (d.questionIds as string[]).length;
    return {
      eventKey: `drill:${d.id}`,
      sentAt: d.completedAt!.toISOString(),
      testId: "",
      testTitle: drillTitle(total),
      groupId: d.student.group?.id ?? null,
      groupName: d.student.group?.name ?? "ჯგუფის გარეშე",
      groupOrder: d.student.group?.order ?? 9999,
      studentId: d.student.id,
      studentName: [d.student.name, d.student.surname].filter(Boolean).join(" ") || "—",
      studentOrder: d.student.order,
      attemptId: d.id,
      durationSeconds: d.durationSeconds,
      score: d.score ?? 0,
      total,
      attempts: 1,
      canRetake: false,
      kind: d.kind,
    };
  });
}

// ჩვეულებრივი და რენდომ/ქრეშ სტრიქონები ერთად, თარიღით (ახლიდან ძველისკენ)
export function withDrills(rows: Record<string, unknown>[], drillRows: Record<string, unknown>[]) {
  return [...rows, ...drillRows].sort((a, b) => String(b.sentAt).localeCompare(String(a.sentAt)));
}
