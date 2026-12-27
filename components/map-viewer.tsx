"use client";

import { useEffect, useRef, useState } from "react";

const MAX_SCALE = 5;
const TAP_SCALE = 2.5; // დაჭერით გადიდება
const TAP_MOVE = 8; // px — ამაზე მეტი მოძრაობა უკვე გადაწევაა
const TAP_MS = 350;

type View = { s: number; x: number; y: number };

// რუკა, რომელიც თავისსავე ჩარჩოში დიდდება: ორი თითით, ან ერთი დაჭერით (მეორე დაჭერა აპატარავებს).
// გადიდებული თითით გადაიწევა. გადიდებამდე ერთი თითი გვერდს ჩვეულებრივად ასქროლებს.
// ზომას მშობელი ელემენტი განსაზღვრავს.
export default function MapViewer({ mapId }: { mapId: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const boxEl = boxRef.current;
    const innerEl = imgRef.current;
    if (!boxEl || !innerEl) return;
    const box: HTMLDivElement = boxEl;
    const inner: HTMLDivElement = innerEl;
    let view: View = { s: 1, x: 0, y: 0 };

    function apply(next: View, animate = false) {
      const s = Math.max(1, Math.min(MAX_SCALE, next.s));
      const clamp = (v: number, size: number) => Math.min(0, Math.max(size * (1 - s), v));
      view = { s, x: clamp(next.x, box.clientWidth), y: clamp(next.y, box.clientHeight) };
      inner.style.transition = animate ? "transform 220ms ease-out" : "none";
      inner.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.s})`;
      box.style.touchAction = view.s > 1 ? "none" : "pan-y";
    }

    // (px, py) წერტილი ეკრანზე ადგილზე რჩება
    function zoomAt(from: View, s: number, px: number, py: number, toX = px, toY = py): View {
      const k = Math.max(1, Math.min(MAX_SCALE, s)) / from.s;
      return { s: from.s * k, x: toX - (px - from.x) * k, y: toY - (py - from.y) * k };
    }

    function local(p: { clientX: number; clientY: number }) {
      const r = box.getBoundingClientRect();
      return { x: p.clientX - r.left, y: p.clientY - r.top };
    }

    function tap(p: { x: number; y: number }) {
      apply(view.s > 1 ? { s: 1, x: 0, y: 0 } : zoomAt(view, TAP_SCALE, p.x, p.y), true);
    }

    // ერთი თითი / მაუსი
    let pan: { x: number; y: number; from: View; at: number; moved: boolean } | null = null;
    // ორი თითი
    let pinch: { d: number; x: number; y: number; from: View } | null = null;

    function twoFingers(e: TouchEvent) {
      const a = local(e.touches[0]);
      const b = local(e.touches[1]);
      return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    }

    function onTouchStart(e: TouchEvent) {
      if (e.touches.length === 2) {
        if (e.cancelable) e.preventDefault();
        pan = null;
        pinch = { ...twoFingers(e), from: view };
      } else if (e.touches.length === 1) {
        pan = { ...local(e.touches[0]), from: view, at: Date.now(), moved: false };
      }
    }
    function onTouchMove(e: TouchEvent) {
      if (pinch && e.touches.length === 2) {
        if (e.cancelable) e.preventDefault();
        const now = twoFingers(e);
        apply(zoomAt(pinch.from, (pinch.from.s * now.d) / pinch.d, pinch.x, pinch.y, now.x, now.y));
        return;
      }
      if (!pan || e.touches.length !== 1) return;
      const p = local(e.touches[0]);
      if (Math.hypot(p.x - pan.x, p.y - pan.y) > TAP_MOVE) pan.moved = true;
      if (view.s > 1) {
        if (e.cancelable) e.preventDefault();
        apply({ s: view.s, x: pan.from.x + p.x - pan.x, y: pan.from.y + p.y - pan.y });
      }
    }
    function onTouchEnd(e: TouchEvent) {
      if (pinch) {
        pinch = null;
        // ერთი თითი დარჩა — იქიდან გადაწევა გრძელდება
        pan =
          e.touches.length === 1
            ? { ...local(e.touches[0]), from: view, at: 0, moved: true }
            : null;
        if (e.cancelable) e.preventDefault();
        return;
      }
      if (pan && !pan.moved && Date.now() - pan.at < TAP_MS) {
        if (e.cancelable) e.preventDefault();
        tap(pan);
      }
      pan = null;
    }
    function onTouchCancel() {
      pan = null;
      pinch = null;
    }

    // კომპიუტერი: დაწკაპუნება, გადათრევა, თაჩპედით გადიდება
    function onMouseDown(e: MouseEvent) {
      if (e.button !== 0) return;
      e.preventDefault();
      pan = { ...local(e), from: view, at: Date.now(), moved: false };
    }
    function onMouseMove(e: MouseEvent) {
      if (!pan) return;
      const p = local(e);
      if (Math.hypot(p.x - pan.x, p.y - pan.y) > TAP_MOVE) pan.moved = true;
      if (pan.moved && view.s > 1) {
        apply({ s: view.s, x: pan.from.x + p.x - pan.x, y: pan.from.y + p.y - pan.y });
      }
    }
    function onMouseUp() {
      if (pan && !pan.moved) tap(pan);
      pan = null;
    }
    function onWheel(e: WheelEvent) {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const p = local(e);
      apply(zoomAt(view, view.s * Math.exp(-e.deltaY / 150), p.x, p.y));
    }

    const ro = new ResizeObserver(() => apply(view));
    ro.observe(box);
    box.addEventListener("touchstart", onTouchStart, { passive: false });
    box.addEventListener("touchmove", onTouchMove, { passive: false });
    box.addEventListener("touchend", onTouchEnd, { passive: false });
    box.addEventListener("touchcancel", onTouchCancel);
    box.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    box.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      ro.disconnect();
      box.removeEventListener("touchstart", onTouchStart);
      box.removeEventListener("touchmove", onTouchMove);
      box.removeEventListener("touchend", onTouchEnd);
      box.removeEventListener("touchcancel", onTouchCancel);
      box.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      box.removeEventListener("wheel", onWheel);
    };
  }, []);

  return (
    <div ref={boxRef} className="relative h-full w-full overflow-hidden bg-white select-none">
      <div ref={imgRef} className="h-full w-full origin-top-left">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={attempt}
          src={`/api/maps/${mapId}${attempt ? `?r=${attempt}` : ""}`}
          alt="რუკა"
          draggable={false}
          onLoad={() => setFailed(false)}
          onError={() => setFailed(true)}
          className={`h-full w-full object-contain ${failed ? "invisible" : ""}`}
        />
      </div>
      {failed && (
        <button
          type="button"
          onTouchStart={(e) => e.stopPropagation()}
          onClick={() => setAttempt((a) => a + 1)}
          className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-danger"
        >
          რუკა ვერ ჩაიტვირთა. დააჭირეთ თავიდან ჩასატვირთად.
        </button>
      )}
    </div>
  );
}
