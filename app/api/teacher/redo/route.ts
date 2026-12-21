import { NextRequest, NextResponse } from "next/server";
import { getCurrentTeacherId } from "@/lib/current-teacher";
import { redoRows, sendDrill } from "@/lib/redo";

export async function GET() {
  const teacherId = await getCurrentTeacherId();
  if (!teacherId) return NextResponse.json({ error: "not authenticated" }, { status: 401 });
  return NextResponse.json({ rows: await redoRows({ teacherId }) });
}

export async function POST(req: NextRequest) {
  const teacherId = await getCurrentTeacherId();
  if (!teacherId) return NextResponse.json({ error: "not authenticated" }, { status: 401 });
  const { studentId, kind } = await req.json().catch(() => ({}));
  return sendDrill({ teacherId }, studentId, kind);
}
