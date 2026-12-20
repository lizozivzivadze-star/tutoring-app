"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { switchTab } from "@/components/tab-pager";

// tab-ებს შორის გადასვლა swipe-ით (ტელეფონზე).
// swipe left (თითი მარცხნივ) → შემდეგი tab, swipe right → წინა tab.
// მუშაობს მხოლოდ თვითონ tab-ის მთავარ გვერდზე (არა ტესტის რედაქტირებაში
// და სხვა შიდა გვერდებზე), რომ შეუნახავი ცვლილებები არ დაიკარგოს.
const MIN_DX = 60; // მინიმუმ რამდენი px უნდა გაიაროს თითმა ჰორიზონტალურად
const MAX_MS = 700; // ნელი გადათრევა swipe არ არის

export function useSwipeTabs(hrefs: string[], pathname: string) {
  const router = useRouter();

  useEffect(() => {
    const index = hrefs.indexOf(pathname);
    if (index === -1) return;

    let start: { x: number; y: number; t: number } | null = null;

    // ელემენტი, რომელიც თვითონ სქროლავს ჰორიზონტალურად (გრძელი სახელები,
    // ცხრილები) ან თვითონ იჭერს თითს (6-წერტილიანი გადათრევა) — იქ swipe არ გვინდა.
    function blocked(el: Element | null) {
      while (el && el !== document.body) {
        const s = getComputedStyle(el);
        if (s.touchAction === "none") return true;
        if (
          (s.overflowX === "auto" || s.overflowX === "scroll") &&
          el.scrollWidth > el.clientWidth
        ) {
          return true;
        }
        el = el.parentElement;
      }
      return false;
    }

    function onStart(e: TouchEvent) {
      start = null;
      if (e.touches.length !== 1) return;
      const target = e.target as Element;
      if (target.closest("input, textarea, select, .fixed, [data-no-swipe]")) return;
      if (blocked(target)) return;
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
    }

    function onEnd(e: TouchEvent) {
      if (!start) return;
      const touch = e.changedTouches[0];
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      const dt = Date.now() - start.t;
      start = null;

      if (dt > MAX_MS || Math.abs(dx) < MIN_DX || Math.abs(dx) < Math.abs(dy) * 1.5) return;

      const next = dx < 0 ? index + 1 : index - 1;
      if (next < 0) return;
      // ბოლო tab-იდან მარცხნივ swipe → სენდვიჩის მენიუ იხსნება (side-menu.tsx უსმენს)
      if (next >= hrefs.length) {
        window.dispatchEvent(new Event("open-side-menu"));
        return;
      }
      // ეკრანის გადაწევა სერვერის გარეშე (tab-pager.tsx); სადაც ის არ არის (ადმინი) — ჩვეულებრივად
      if (!switchTab(hrefs[next])) router.push(hrefs[next]);
    }

    function onCancel() {
      start = null;
    }

    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchend", onEnd, { passive: true });
    window.addEventListener("touchcancel", onCancel, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onCancel);
    };
  }, [hrefs, pathname, router]);
}
