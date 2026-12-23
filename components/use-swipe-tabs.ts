"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { pagerDrag, switchTab } from "@/components/tab-pager";

// tab-ებს შორის გადასვლა swipe-ით (ტელეფონზე) — ეკრანი თითს მიჰყვება.
// თითი მარცხნივ → შემდეგი tab, მარჯვნივ → წინა tab; ბოლო tab-იდან მარცხნივ → სენდვიჩის მენიუ.
// თითის აღებისას: თუ ეკრანი საკმარისად გაიწია ან სწრაფად „გაკარი" — გადადის, თუ არა — უკან ბრუნდება.
// მუშაობს გვერდის ნებისმიერ ადგილას. გრძელ სათაურზე, რომელიც ბოლომდე არ ჩანს: ნელა გაწევა
// ტექსტს ასქროლებს (წასაკითხად), სწრაფი „გაკვრა" კი აქაც გადადის.
// გამონაკლისი: 6-წერტილიანი გადასათრევი, შესავსები ველები და გახსნილი ფანჯრები.
// მუშაობს მხოლოდ თვითონ tab-ის მთავარ გვერდზე (არა ტესტის რედაქტირებაში
// და სხვა შიდა გვერდებზე), რომ შეუნახავი ცვლილებები არ დაიკარგოს.
const LOCK_PX = 10; // ამდენი px-ის მერე წყდება: გვერდზე გაწევაა თუ ზემოთ-ქვემოთ სქროლი
const COMMIT_RATIO = 0.25; // ეკრანის სიგანის ამდენ ნაწილზე გაწევა — გადადის
const FLICK_SPEED = 0.25; // px/ms: სწრაფი „გაკვრა" მოკლე მანძილზეც გადადის
const FLICK_MIN_PX = 15;
const TEXT_FLICK_SPEED = 0.35; // px/ms: გრძელ სათაურზე ამაზე ნელი მოძრაობა ტექსტის სქროლია
const X_BIAS = 0.7; // ცერა თითი რკალს ხაზავს: ოდნავ დახრილი გაწევაც გვერდზე გაწევად ითვლება

export function useSwipeTabs(hrefs: string[], pathname: string) {
  const router = useRouter();

  useEffect(() => {
    const index = hrefs.indexOf(pathname);
    if (index === -1) return;
    const last = index === hrefs.length - 1;

    let start: { x: number; y: number } | null = null;
    let axis: "x" | "y" | null = null;
    let menu = false; // ბოლო tab-ზე თითი მარცხნივ: სენდვიჩის მენიუ მიჰყვება
    let samples: { x: number; t: number }[] = [];

    let scroller: Element | null = null; // გრძელი სათაური/ცხრილი თითის ქვეშ
    let scrollFrom = 0;
    let text = false; // ამ შეხებით ტექსტი სქროლავს და არა ეკრანი

    // ელემენტი, რომელიც თვითონ იჭერს თითს (6-წერტილიანი გადათრევა) — იქ swipe არ გვინდა
    function blocked(el: Element | null) {
      while (el && el !== document.body) {
        if (getComputedStyle(el).touchAction === "none") return true;
        el = el.parentElement;
      }
      return false;
    }

    // ელემენტი, რომელიც თვითონ სქროლავს ჰორიზონტალურად (გრძელი სახელები, ცხრილები)
    function findScroller(el: Element | null) {
      while (el && el !== document.body) {
        const s = getComputedStyle(el);
        if (
          (s.overflowX === "auto" || s.overflowX === "scroll") &&
          el.scrollWidth > el.clientWidth + 2
        ) {
          return el;
        }
        el = el.parentElement;
      }
      return null;
    }

    // დარჩა ტექსტს ამ მხარეს გასასქროლი?
    function hasRoom(el: Element, dx: number) {
      return dx < 0
        ? el.scrollLeft + el.clientWidth < el.scrollWidth - 2
        : el.scrollLeft > 2;
    }

    function onStart(e: TouchEvent) {
      start = null;
      axis = null;
      menu = false;
      text = false;
      scroller = null;
      samples = [];
      if (e.touches.length !== 1) return;
      const target = e.target as Element;
      if (target.closest("input, textarea, select, .fixed, [data-no-swipe]")) return;
      if (blocked(target)) return;
      scroller = findScroller(target);
      scrollFrom = scroller?.scrollLeft ?? 0;
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      samples = [{ x: start.x, t: performance.now() }];
    }

    function follow(dx: number) {
      const toMenu = last && dx < 0;
      if (toMenu) {
        menu = true;
        window.dispatchEvent(new CustomEvent("side-menu-drag", { detail: dx }));
      } else if (menu) {
        window.dispatchEvent(new CustomEvent("side-menu-drag", { detail: 0 }));
      }
      pagerDrag()?.move(toMenu ? 0 : dx);
    }

    function finish(commit: boolean, dx: number, vx: number) {
      const toMenu = last && dx < 0;
      if (menu) {
        window.dispatchEvent(new CustomEvent("side-menu-drag-end", { detail: commit && toMenu }));
        menu = false;
      }
      const pager = pagerDrag();
      if (pager) {
        pager.end(commit && !toMenu, vx);
        return;
      }
      // ტაბების ეკრანების გარეშე (ადმინი): ჩვეულებრივი გადასვლა
      if (!commit) return;
      const next = dx < 0 ? index + 1 : index - 1;
      if (next >= 0 && next < hrefs.length) router.push(hrefs[next]);
    }

    function onMove(e: TouchEvent) {
      if (!start) return;
      if (e.touches.length !== 1) {
        if (axis === "x" && !text) finish(false, 0, 0);
        start = null;
        return;
      }
      const x = e.touches[0].clientX;
      const dx = x - start.x;
      const dy = e.touches[0].clientY - start.y;
      if (!axis) {
        if (Math.abs(dx) < LOCK_PX && Math.abs(dy) < LOCK_PX) return;
        axis = Math.abs(dx) > Math.abs(dy) * X_BIAS ? "x" : "y";
        if (axis === "y") {
          start = null; // ჩვეულებრივი სქროლია
          return;
        }
        text = !!scroller && hasRoom(scroller, dx);
      }
      // გვერდზე გაწევისას გვერდი ზემოთ-ქვემოთ არ სქროლავს და pull-to-refresh არ ერევა
      if (e.cancelable) e.preventDefault();
      e.stopImmediatePropagation();
      const now = performance.now();
      samples.push({ x, t: now });
      while (samples.length > 2 && now - samples[0].t > 100) samples.shift();
      if (text) scroller!.scrollLeft = scrollFrom - dx;
      else follow(dx);
    }

    // სწრაფი „გაკვრა" გრძელ სათაურზე: ტექსტი ადგილზე ბრუნდება და ეკრანი გადადის
    function flickFromText(dx: number) {
      scroller!.scrollLeft = scrollFrom;
      if (last && dx < 0) {
        window.dispatchEvent(new CustomEvent("side-menu-drag-end", { detail: true }));
        return;
      }
      const next = hrefs[dx < 0 ? index + 1 : index - 1];
      if (next && !switchTab(next)) router.push(next);
    }

    function onEnd(e: TouchEvent) {
      if (!start) return;
      const wasX = axis === "x";
      const x = e.changedTouches[0].clientX;
      const dx = x - start.x;
      start = null;
      if (!wasX) return;
      const now = performance.now();
      const first = samples[0];
      const vx = first && now > first.t ? (x - first.x) / (now - first.t) : 0;
      if (text) {
        if (
          Math.abs(vx) > TEXT_FLICK_SPEED &&
          Math.abs(dx) > FLICK_MIN_PX &&
          Math.sign(vx) === Math.sign(dx)
        ) {
          flickFromText(dx);
        }
        return;
      }
      const commit =
        Math.abs(dx) > window.innerWidth * COMMIT_RATIO ||
        (Math.abs(vx) > FLICK_SPEED && Math.abs(dx) > FLICK_MIN_PX && Math.sign(vx) === Math.sign(dx));
      finish(commit, dx, vx);
    }

    function onCancel() {
      if (start && axis === "x" && !text) finish(false, 0, 0);
      start = null;
    }

    // ბრაუზერს მხოლოდ ზემოთ-ქვემოთ სქროლი რჩება, გვერდზე გაწევას სულ ეს კოდი იღებს (globals.css)
    document.documentElement.classList.add("swipe-tabs");
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: false, capture: true });
    window.addEventListener("touchend", onEnd, { passive: true });
    window.addEventListener("touchcancel", onCancel, { passive: true });
    return () => {
      document.documentElement.classList.remove("swipe-tabs");
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove, { capture: true });
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onCancel);
    };
  }, [hrefs, pathname, router]);
}
