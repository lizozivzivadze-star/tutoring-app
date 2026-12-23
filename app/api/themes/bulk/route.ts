import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentTesterId } from "@/lib/current-teacher";

const MAX_THEMES = 500;

// თემების სიის ერთიანად დამატება („+ სია"): არსებულ სიას ქვემოდან ემატება,
// ფაილის თანმიმდევრობით. ან ყველა ემატება, ან (შეცდომისას) არცერთი.
export async function POST(req: NextRequest) {
  const testerId = await getCurrentTesterId();
  if (!testerId) {
    return NextResponse.json({ error: "not authenticated" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const names: string[] = Array.isArray(body?.names)
    ? body.names
        .filter((n: unknown): n is string => typeof n === "string")
        .map((n: string) => n.trim())
        .filter(Boolean)
    : [];
  if (names.length === 0) {
    return NextResponse.json({ error: "სიაში თემები ვერ მოიძებნა" }, { status: 400 });
  }
  if (names.length > MAX_THEMES) {
    return NextResponse.json(
      { error: `ერთ სიაში მაქსიმუმ ${MAX_THEMES} თემა შეიძლება იყოს` },
      { status: 400 }
    );
  }

  const last = await prisma.theme.findFirst({
    where: { testerId },
    orderBy: { order: "desc" },
    select: { order: true },
  });
  const start = (last?.order ?? -1) + 1;

  const { count } = await prisma.theme.createMany({
    data: names.map((name, i) => ({ name, testerId, order: start + i })),
  });

  return NextResponse.json({ count });
}
