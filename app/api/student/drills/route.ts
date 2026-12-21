import { NextResponse } from "next/server";
import { getCurrentStudentId } from "@/lib/current-student";
import { ensureDrills } from "@/lib/pools";

// მოსწავლის რენდომ/ქრეშ ტესტები: pool-ების რაოდენობები და ღია ტესტები (საჭიროებისას აიწყობა)
export async function GET() {
  const studentId = await getCurrentStudentId();
  if (!studentId) {
    return NextResponse.json({ error: "not authenticated" }, { status: 401 });
  }
  return NextResponse.json(await ensureDrills(studentId));
}
