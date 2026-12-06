"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

// სიჩქარის ჩუმი გაზომვა რეალურ მომხმარებლებზე (ადმინის „სიჩქარე“ გვერდისთვის).
// ჩაიწერება: გვერდის გახსნა (სერვერის პასუხი, შიგთავსის გამოჩენა), tab-ის
// გადართვა და მონაცემების (/api/...) ჩატვირთვის დრო. პირადი მონაცემი — არა.

type Sample = Record<string, unknown>;

// id-ები მისამართიდან ამოიღება, რომ ერთნაირი გვერდები ერთად დაჯგუფდეს
const norm = (path: string) =>
  path
    .split("?")[0]
    .split("/")
    .map((seg) => (/^[a-z0-9]{20,}$/i.test(seg) || /^\d+$/.test(seg) ? ":id" : seg))
    .join("/");

function deviceInfo() {
  const ua = navigator.userAgent;
  const os = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
    ? "ios"
    : /Android/i.test(ua)
    ? "android"
    : "other";
  const device = /Mobi|Android|iPhone|iPad/i.test(ua) || os === "ios" ? "mobile" : "desktop";
  return { os, device };
}

export default function SpeedMonitor() {
  const pathname = usePathname();
  const queue = useRef<Sample[]>([]);
  const clickAt = useRef<number | null>(null);
  const lastPath = useRef<string | null>(null);
  const info = useRef<{ os: string; device: string } | null>(null);

  function push(s: Sample) {
    if (!info.current) info.current = deviceInfo();
    queue.current.push({ ...info.current, ...s });
  }

  function flush() {
    if (queue.current.length === 0) return;
    const samples = queue.current.splice(0, 50);
    const blob = new Blob([JSON.stringify({ samples })], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/speed", blob)) {
      fetch("/api/speed", { method: "POST", body: blob, keepalive: true }).catch(() => {});
    }
  }

  // გვერდის პირველი გახსნა + მონაცემების ჩატვირთვები + გაგზავნა
  useEffect(() => {
    if (typeof performance === "undefined") return;
    let firstLoad = false;
    try {
      firstLoad = !sessionStorage.getItem("speedSession");
      sessionStorage.setItem("speedSession", "1");
    } catch {}

    const page = norm(location.pathname);
    let fcp: number | null = null;
    let lcp: number | null = null;
    let navSent = false;

    const sendNav = () => {
      if (navSent) return;
      navSent = true;
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      push({
        kind: "nav",
        page,
        firstLoad,
        ttfb: nav ? nav.responseStart - nav.startTime : null,
        fcp,
        lcp,
        duration: nav && nav.loadEventEnd > 0 ? nav.loadEventEnd - nav.startTime : null,
      });
    };

    const observers: PerformanceObserver[] = [];
    const observe = (type: string, cb: (e: PerformanceEntry) => void) => {
      try {
        const o = new PerformanceObserver((list) => list.getEntries().forEach(cb));
        o.observe({ type, buffered: true });
        observers.push(o);
      } catch {}
    };
    observe("paint", (e) => {
      if (e.name === "first-contentful-paint") fcp = e.startTime;
    });
    observe("largest-contentful-paint", (e) => {
      lcp = e.startTime;
    });
    // /api/... ჩატვირთვები (ერთი და იგივე მისამართი 60 წამში ერთხელ — პერიოდული განახლება სიას არ ავსებს)
    const seen = new Map<string, number>();
    observe("resource", (e) => {
      const r = e as PerformanceResourceTiming;
      if (r.initiatorType !== "fetch") return;
      let url: URL;
      try {
        url = new URL(r.name);
      } catch {
        return;
      }
      if (url.origin !== location.origin || !url.pathname.startsWith("/api/")) return;
      if (url.pathname === "/api/speed") return;
      const name = norm(url.pathname);
      const now = Date.now();
      if ((seen.get(name) ?? 0) > now - 60000) return;
      seen.set(name, now);
      push({ kind: "api", page: norm(location.pathname), name, duration: r.duration, ttfb: r.responseStart > 0 ? r.responseStart - r.startTime : null });
    });

    // შიგთავსი 5 წამში ან ფანჯრის დამალვისას — გვერდის გახსნის ჩანაწერი იგზავნება
    const navTimer = setTimeout(sendNav, 5000);
    const flushTimer = setInterval(flush, 15000);
    const onHide = () => {
      if (document.visibilityState === "hidden") {
        sendNav();
        flush();
      }
    };
    document.addEventListener("visibilitychange", onHide);

    // tab-ის/ბმულის დაჭერის მომენტი (გადართვის დროის დასათვლელად)
    const onClick = (ev: MouseEvent) => {
      const a = (ev.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (a && a.origin === location.origin) clickAt.current = performance.now();
    };
    document.addEventListener("click", onClick, true);

    return () => {
      clearTimeout(navTimer);
      clearInterval(flushTimer);
      document.removeEventListener("visibilitychange", onHide);
      document.removeEventListener("click", onClick, true);
      observers.forEach((o) => o.disconnect());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // tab-ის გადართვა: ბმულზე დაჭერიდან ახალი გვერდის გამოჩენამდე
  useEffect(() => {
    const prev = lastPath.current;
    lastPath.current = pathname;
    if (prev === null || prev === pathname || clickAt.current === null) return;
    const started = clickAt.current;
    clickAt.current = null;
    requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        push({ kind: "route", page: norm(pathname), name: norm(prev), duration: performance.now() - started })
      )
    );
  }, [pathname]);

  return null;
}
