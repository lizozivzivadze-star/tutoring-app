import { NextRequest, NextResponse } from "next/server";
import { getCurrentTesterId } from "@/lib/current-teacher";
import { redoRows, sendDrill } from "@/lib/redo";

export async function GET() {
  const testerId = await getCurrentTesterId();
  if (!testerId) return NextResponse.json({ error: "not authenticated" }, { status: 401 });
  return NextResponse.json({ rows: await redoRows({ testerId }) });
}

export async function POST(req: NextRequest) {
  const testerId = await getCurrentTesterId();
  if (!testerId) return NextResponse.json({ error: "not authenticated" }, { status: 401 });
  const { studentId, kind } = await req.json().catch(() => ({}));
  return sendDrill({ testerId }, studentId, kind);
}
