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

// მასწავლებელი/ტესტერი ერთ ტესტს ერთ მოსწავლეს მაქსიმუმ 2-ჯერ უგზავნის
export const MAX_SENDS = 2;
export const SEND_LIMIT_ERROR = "ეს ტესტი უკვე ორჯერ არის გაგზავნილი, მეტჯერ ვეღარ გაიგზავნება.";

// მოსწავლის 🔄 იკეტება, როცა ტესტი სულ ამდენჯერ აქვს გაკეთებული: 2
// (ადმინის „წესებში" 0 = ხელახლა გაკეთება აკრძალულია, ანუ 1). ითვლება ყველა გაკეთება —
// თვითონ დაწყებულიც და მასწავლებლის გამოგზავნილიც.
export function maxAttempts(retakeSetting: number | null) {
  return 1 + Math.min(retakeSetting ?? 1, 1);
}

// ტესტის ყველა ვერსია (ძველიც და ახალიც), ამ ტესტის ჩათვლით
export async function allVersionIds(testId: string) {
  const current = (await currentVersionResolver([testId]))(testId);
  const ids = new Set([current, testId]);
  let layer = Array.from(ids);
  while (layer.length > 0) {
    const older = await prisma.test.findMany({
      where: { replacedById: { in: layer } },
      select: { id: true },
    });
    layer = older.map((t) => t.id).filter((id) => !ids.has(id));
    layer.forEach((id) => ids.add(id));
  }
  return Array.from(ids);
}

// ვის აქვს ეს ტესტი უკვე MAX_SENDS-ჯერ გაგზავნილი (ყველა ვერსია ერთად ითვლება)
export async function sendLimitReached(testId: string, studentIds: string[]) {
  const sends = await prisma.sentTest.findMany({
    where: {
      testId: { in: await allVersionIds(testId) },
      engine: "mcq",
      OR: [
        { studentId: { in: studentIds } },
        { group: { students: { some: { id: { in: studentIds } } } } },
      ],
    },
    select: { studentId: true, group: { select: { students: { select: { id: true } } } } },
  });
  const count = new Map<string, number>();
  for (const s of sends) {
    const ids = s.studentId ? [s.studentId] : s.group?.students.map((x) => x.id) ?? [];
    ids.forEach((id) => count.set(id, (count.get(id) ?? 0) + 1));
  }
  return new Set(studentIds.filter((id) => (count.get(id) ?? 0) >= MAX_SENDS));
}
