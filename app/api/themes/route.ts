import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentTeacherId, getCurrentTesterId } from "@/lib/current-teacher";

export async function GET() {
  const testerId = await getCurrentTesterId();
  const teacherId = testerId ? null : await getCurrentTeacherId();

  if (!testerId && !teacherId) {
    return NextResponse.json({ error: "not authenticated" }, { status: 401 });
  }

  const themes = await prisma.theme.findMany({
    where: testerId
      ? { testerId }
      : { tester: { teacherAccess: { some: { teacherId: teacherId! } } } },
    orderBy: { order: "asc" },
    include: {
      tests: {
        where: { replacedById: null }, // ძველი ვერსიები არ ჩანს
        orderBy: { order: "asc" },
        select: {
          id: true,
          type: true,
          order: true,
          title: true,
          published: true,
          activated: true,
          updatedAt: true,
          publishedAt: true,
          publishedSnapshot: true,
          _count: { select: { questions: true } },
        },
      },
    },
  });

  // შეკითხვების რაოდენობა ბოლო გამოქვეყნებულ ვერსიაში (მასწავლებლის
  // „ტესტები" ტაბის სტატისტიკისთვის). თავად snapshot კლიენტს არ ეგზავნება.
  const result = themes.map((th) => ({
    ...th,
    tests: th.tests.map(({ publishedSnapshot, ...t }) => {
      const qs = (publishedSnapshot as { questions?: unknown[] } | null)?.questions;
      return { ...t, publishedQuestionCount: Array.isArray(qs) ? qs.length : 0 };
    }),
  }));

  return NextResponse.json({ themes: result });
}

export async function POST(req: NextRequest) {
  const testerId = await getCurrentTesterId();
  if (!testerId) {
    return NextResponse.json({ error: "not authenticated" }, { status: 401 });
  }

  const { name } = await req.json();
  if (!name?.trim()) {
    return NextResponse.json({ error: "სახელი აუცილებელია" }, { status: 400 });
  }

  const last = await prisma.theme.findFirst({
    where: { testerId },
    orderBy: { order: "desc" },
  });

  const theme = await prisma.theme.create({
    data: {
      name: name.trim(),
      testerId,
      order: (last?.order ?? -1) + 1,
    },
    include: { tests: true },
  });

  return NextResponse.json({ theme });
}