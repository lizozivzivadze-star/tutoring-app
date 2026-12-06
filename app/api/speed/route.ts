import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";

const KINDS = new Set(["nav", "route", "api"]);
const ms = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 120000 ? Math.round(v) : null;
const str = (v: unknown, max = 120) => (typeof v === "string" && v ? v.slice(0, max) : null);

// სიჩქარის ნიმუშების მიღება (ბრაუზერი აგზავნის პაკეტებად, sendBeacon-ით)
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) return new NextResponse(null, { status: 204 });

  const body = await req.json().catch(() => null);
  const samples: unknown[] = Array.isArray(body?.samples) ? body.samples.slice(0, 50) : [];
  const role = session.user.role ?? null;

  const data = samples
    .map((s) => s as Record<string, unknown>)
    .filter((s) => KINDS.has(s.kind as string) && typeof s.page === "string")
    .map((s) => ({
      kind: s.kind as string,
      page: str(s.page) ?? "/",
      name: str(s.name),
      role,
      device: str(s.device, 20),
      os: str(s.os, 20),
      firstLoad: s.firstLoad === true,
      ttfb: ms(s.ttfb),
      fcp: ms(s.fcp),
      lcp: ms(s.lcp),
      duration: ms(s.duration),
    }));

  if (data.length > 0) {
    await prisma.speedSample.createMany({ data }).catch(() => {});
  }
  return new NextResponse(null, { status: 204 });
}
