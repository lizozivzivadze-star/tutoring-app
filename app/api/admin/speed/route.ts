import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentAdminId } from "@/lib/current-admin";

type Stat = { count: number; median: number | null; p75: number | null; p95: number | null };

function stats(values: (number | null)[]): Stat {
  const v = values.filter((x): x is number => x != null).sort((a, b) => a - b);
  const at = (q: number) => (v.length ? v[Math.min(v.length - 1, Math.floor(q * v.length))] : null);
  return { count: v.length, median: at(0.5), p75: at(0.75), p95: at(0.95) };
}

// სიჩქარის შეჯამება ბოლო N დღეზე (ნაგულისხმევად 3)
export async function GET(req: NextRequest) {
  if (!(await getCurrentAdminId())) {
    return NextResponse.json({ error: "not authenticated" }, { status: 401 });
  }
  const days = Math.min(30, Math.max(1, Number(req.nextUrl.searchParams.get("days")) || 3));
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const rows = await prisma.speedSample.findMany({
    where: { createdAt: { gte: since } },
    select: {
      kind: true, page: true, name: true, role: true, device: true,
      firstLoad: true, ttfb: true, fcp: true, lcp: true, duration: true,
    },
  });

  const group = <T,>(items: T[], key: (x: T) => string) => {
    const m = new Map<string, T[]>();
    for (const it of items) {
      const k = key(it);
      m.set(k, [...(m.get(k) ?? []), it]);
    }
    return m;
  };

  const nav = rows.filter((r) => r.kind === "nav");
  const route = rows.filter((r) => r.kind === "route");
  const api = rows.filter((r) => r.kind === "api");

  const summary = (list: typeof rows) => ({
    samples: list.length,
    ttfb: stats(list.map((r) => r.ttfb)),
    fcp: stats(list.map((r) => r.fcp)),
    lcp: stats(list.map((r) => r.lcp)),
  });

  return NextResponse.json({
    days,
    total: rows.length,
    overview: {
      firstOpen: summary(nav.filter((r) => r.firstLoad)),
      allOpens: summary(nav),
      mobile: summary(nav.filter((r) => r.device === "mobile")),
      desktop: summary(nav.filter((r) => r.device === "desktop")),
      tabSwitch: stats(route.map((r) => r.duration)),
    },
    pages: [...group(nav, (r) => r.page)].map(([page, list]) => ({ page, ...summary(list) }))
      .sort((a, b) => b.samples - a.samples),
    routes: [...group(route, (r) => r.page)].map(([page, list]) => ({ page, ...stats(list.map((r) => r.duration)) }))
      .sort((a, b) => b.count - a.count),
    apis: [...group(api, (r) => r.name ?? "?")].map(([name, list]) => ({
      name,
      total: stats(list.map((r) => r.duration)),
      server: stats(list.map((r) => r.ttfb)),
    })).sort((a, b) => (b.total.median ?? 0) - (a.total.median ?? 0)),
    roles: [...group(nav, (r) => r.role ?? "?")].map(([role, list]) => ({ role, ...summary(list) })),
  });
}
