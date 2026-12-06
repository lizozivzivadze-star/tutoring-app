import { NextResponse } from "next/server";

// VAPID-ის საჯარო გასაღები (ტელეფონს გამოწერისთვის სჭირდება)
export async function GET() {
  const key = process.env.VAPID_PUBLIC_KEY;
  if (!key) return NextResponse.json({ error: "not configured" }, { status: 503 });
  return NextResponse.json({ key });
}
