import { NextResponse, after } from "next/server";
import { prisma } from "@/lib/prisma";
import { computePools, ensureDrills, type DrillKind } from "@/lib/pools";
import { notifyNewTest } from "@/lib/push";

// ჯგუფების ტაბი, „გამეორება და გამოსწორება": თითო მოსწავლის pool-ები და გაგზავნა
type Owner = { teacherId: string } | { testerId: string };

export async function redoRows(owner: Owner) {
  const groups = await prisma.group.findMany({
    where: owner,
    orderBy: { order: "asc" },
    select: {
      name: true,
      students: { orderBy: { order: "asc" }, select: { id: true, name: true, surname: true } },
    },
  });
  const ids = groups.flatMap((g) => g.students.map((s) => s.id));
  const pools = await computePools(ids);
  return groups.flatMap((g) =>
    g.students.map((s) => ({
      groupName: g.name,
      studentId: s.id,
      studentName: [s.name, s.surname].filter(Boolean).join(" ") || "—",
      random: pools.get(s.id)?.random.length ?? 0,
      crash: pools.get(s.id)?.crash.length ?? 0,
    }))
  );
}

// მოსწავლეს ღია რენდომ/ქრეშ ტესტი „ეგზავნება": აღინიშნება და ტელეფონზე შეტყობინება მიდის
export async function sendDrill(owner: Owner, studentId: unknown, kind: unknown) {
  if (typeof studentId !== "string" || (kind !== "random" && kind !== "crash")) {
    return NextResponse.json({ error: "invalid request" }, { status: 400 });
  }
  const student = await prisma.student.findFirst({ where: { id: studentId, group: owner }, select: { id: true } });
  if (!student) return NextResponse.json({ error: "მოსწავლე ვერ მოიძებნა" }, { status: 404 });
  const { drills } = await ensureDrills(studentId);
  const d = drills[kind as DrillKind];
  if (!d) return NextResponse.json({ error: "გასაგზავნი შეკითხვა არ არის" }, { status: 400 });
  await prisma.drill.update({ where: { id: d.id }, data: { sentAt: new Date() } });
  after(() => notifyNewTest([studentId]));
  return NextResponse.json({ ok: true });
}
