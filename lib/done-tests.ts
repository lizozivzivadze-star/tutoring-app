import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentTeacherId, getCurrentTesterId } from "@/lib/current-teacher";

// „გაკეთებული ტესტების" საერთო ნაწილი: ვინ ითხოვს (მასწავლებელი/ტესტერი)
// და რომელ მოსწავლეებს ეხება (?studentId=... ან ?groupId=..., მხოლოდ საკუთარი).
export async function resolveTarget(
  params: URLSearchParams
): Promise<
  | { ok: true; testerId: string | null; teacherId: string | null; studentIds: string[] }
  | { ok: false; response: NextResponse }
> {
  const testerId = await getCurrentTesterId();
  const teacherId = testerId ? null : await getCurrentTeacherId();
  if (!testerId && !teacherId) {
    return { ok: false, response: NextResponse.json({ error: "not authenticated" }, { status: 401 }) };
  }

  const studentId = params.get("studentId");
  const groupId = params.get("groupId");
  if ((!studentId && !groupId) || (studentId && groupId)) {
    return { ok: false, response: NextResponse.json({ error: "invalid request" }, { status: 400 }) };
  }

  const owns = (g: { teacherId: string | null; testerId: string | null } | null) =>
    !!g && (testerId ? g.testerId === testerId : g.teacherId === teacherId);

  if (studentId) {
    const student = await prisma.student.findUnique({
      where: { id: studentId },
      select: { group: { select: { teacherId: true, testerId: true } } },
    });
    if (!student || !owns(student.group)) {
      return {
        ok: false,
        response: NextResponse.json({ error: "მოსწავლე ვერ მოიძებნა" }, { status: 404 }),
      };
    }
    return { ok: true, testerId, teacherId, studentIds: [studentId] };
  }

  const group = await prisma.group.findUnique({
    where: { id: groupId! },
    select: { teacherId: true, testerId: true, students: { select: { id: true } } },
  });
  if (!group || !owns(group)) {
    return {
      ok: false,
      response: NextResponse.json({ error: "ჯგუფი ვერ მოიძებნა" }, { status: 404 }),
    };
  }
  return { ok: true, testerId, teacherId, studentIds: group.students.map((s) => s.id) };
}

// ტესტის ძველი ვერსია -> მიმდინარე ვერსია (replacedById ჯაჭვით)
export async function currentVersionResolver(testIds: string[]) {
  const next = new Map<string, string | null>();
  let unknown = Array.from(new Set(testIds));
  while (unknown.length > 0) {
    const rows = await prisma.test.findMany({
      where: { id: { in: unknown } },
      select: { id: true, replacedById: true },
    });
    rows.forEach((r) => next.set(r.id, r.replacedById));
    unknown = rows
      .map((r) => r.replacedById)
      .filter((id): id is string => !!id && !next.has(id));
  }
  return (id: string) => {
    let cur = id;
    for (let i = 0; i < 50; i++) {
      const n = next.get(cur);
      if (!n) break;
      cur = n;
    }
    return cur;
  };
}
