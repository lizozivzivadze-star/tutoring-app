"use client";

import { Activity, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { usePathname } from "next/navigation";

// ტაბების ეკრანები — როგორც აპლიკაციებში.
// • ყველა ტაბის გვერდი მეხსიერებაში რჩება. გადართვისას (swipe ან ტაბზე დაჭერა)
//   სერვერთან მიმართვა და loading bar აღარ არის: მთელი ეკრანი გვერდზე გადაიწევა
//   და შემდეგი ეკრანი მაშინვე ჩანს.
// • dashboard-ის გახსნის შემდეგ დანარჩენი ტაბები ფონზე, თანმიმდევრობით იტვირთება.
// • ეკრანიდან გასული ტაბი „იძინებს" (React <Activity hidden>): არაფერს ითხოვს,
//   მაგრამ ყველაფერი ახსოვს. ისევ გამოჩენისას მონაცემებს ჩუმად ანახლებს —
//   ძველი ეგრევე ჩანს, ახალი ზედ ჯდება (loading bar-ის გარეშე).
// • თითოეული ტაბი თავის სქროლის ადგილს იმახსოვრებს.
// შიდა გვერდები (ტესტის გახსნა, მოსწავლის შედეგები...) ჩვეულებრივად იხსნება — children.

const SLIDE_MS = 300;
const SLIDE_EASE = "cubic-bezier(0.25, 0.8, 0.25, 1)";
const PRELOAD_START_MS = 600; // პირველი ეკრანის გამოჩენიდან
const PRELOAD_GAP_MS = 500; // ფონზე ჩატვირთვებს შორის
const PRELOAD_AWAKE_MS = 2000; // ფონზე ჩატვირთული ტაბი ამდენ ხანს „ფხიზლობს", რომ მონაცემები მოითხოვოს

// ძველი „უკან დაბრუნებისას აღდგენის" ჩანაწერები (არქივი, ჯგუფების სქროლი).
// ტაბები ახლა თავად ინახავს მდგომარეობას, ამიტომ შიდა გვერდზე გასვლისას ვშლით,
// რომ ფონზე ჩატვირთვისას ძველმა აღდგენამ ეკრანი არ გადაქაჩოს.
const RESTORE_KEYS = ["archiveReturn", "teacherGroupsScroll", "testerGroupsScroll"];

const OFFSCREEN: CSSProperties = {
  position: "absolute",
  top: 0,
  left: 0,
  width: "100%",
  height: 0,
  overflow: "hidden",
  visibility: "hidden",
  pointerEvents: "none",
};

let registered: string[] | null = null;

// ტაბიდან ტაბზე გადასვლა სერვერის გარეშე (swipe და ტაბის ღილაკები).
// false — თუ ახლა ტაბზე არ ვართ: მაშინ ჩვეულებრივი ნავიგაცია მუშაობს.
export function switchTab(href: string): boolean {
  if (!registered || !registered.includes(href)) return false;
  if (!registered.includes(window.location.pathname)) return false;
  if (window.location.pathname !== href) window.history.pushState(null, "", href);
  return true;
}

function clearRestoreKeys() {
  try {
    RESTORE_KEYS.forEach((k) => sessionStorage.removeItem(k));
  } catch {}
}

type Tab = { href: string; content: ReactNode };
type Slide = { from: number; to: number; dir: 1 | -1; dy: number; minH: number; run: boolean };

export default function TabPager({ tabs, children }: { tabs: Tab[]; children: ReactNode }) {
  const pathname = usePathname();
  const index = tabs.findIndex((t) => t.href === pathname);
  const onTab = index !== -1;

  const [active, setActive] = useState(Math.max(index, 0));
  const [slide, setSlide] = useState<Slide | null>(null);
  const [mounted, setMounted] = useState<Set<number>>(() => new Set(onTab ? [index] : []));
  const [awake, setAwake] = useState<Set<number>>(() => new Set());
  const [scrollTo, setScrollTo] = useState<{ y: number } | null>(null);
  const pagerRef = useRef<HTMLDivElement>(null);
  const scrolls = useRef<number[]>(tabs.map(() => 0));
  const prevIndex = useRef(index);
  const live = useRef({ active, slide, onTab, mounted });

  // ბოლო მდგომარეობა listener-ებისთვის (პირველი effect-ია, რომ დანარჩენებმა ახალი წაიკითხონ)
  useLayoutEffect(() => {
    live.current = { active, slide, onTab, mounted };
  });

  // რეგისტრაცია, სქროლის დამახსოვრება და ფონზე ჩატვირთვა
  useEffect(() => {
    const hrefs = tabs.map((t) => t.href);
    registered = hrefs;
    clearRestoreKeys();

    const onScroll = () => {
      const s = live.current;
      if (!s.onTab || s.slide || window.location.pathname !== hrefs[s.active]) return;
      scrolls.current[s.active] = window.scrollY;
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    const timers: ReturnType<typeof setTimeout>[] = [];
    hrefs.forEach((_, i) => {
      timers.push(
        setTimeout(() => {
          if (live.current.mounted.has(i)) return;
          setMounted((m) => new Set(m).add(i));
          setAwake((a) => new Set(a).add(i));
          timers.push(
            setTimeout(
              () =>
                setAwake((a) => {
                  const n = new Set(a);
                  n.delete(i);
                  return n;
                }),
              PRELOAD_AWAKE_MS
            )
          );
        }, PRELOAD_START_MS + i * PRELOAD_GAP_MS)
      );
    });

    return () => {
      registered = null;
      window.removeEventListener("scroll", onScroll);
      timers.forEach(clearTimeout);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // მისამართი შეიცვალა: ტაბიდან ტაბზე — გადაწევა; შიდა გვერდიდან/შიდა გვერდზე — ანიმაციის გარეშე
  useLayoutEffect(() => {
    const prev = prevIndex.current;
    prevIndex.current = index;

    // ტაბების ისტორიაში სქროლს თავად ვმართავთ, შიდა გვერდებზე — ბრაუზერი (როგორც აქამდე)
    const mode = onTab ? "manual" : "auto";
    const t = setTimeout(() => {
      try {
        window.history.scrollRestoration = mode;
      } catch {}
    });
    const cleanup = () => clearTimeout(t);
    if (index === prev) return cleanup;

    const { active: current, slide: running } = live.current;

    if (!onTab) {
      clearRestoreKeys();
      if (running) {
        setActive(running.to);
        setSlide(null);
      }
      return cleanup;
    }

    setMounted((m) => (m.has(index) ? m : new Set(m).add(index)));

    if (prev === -1 || running) {
      setSlide(null);
      setActive(index);
      setScrollTo({ y: scrolls.current[index] });
      return cleanup;
    }
    if (current === index) return cleanup;

    const s = window.scrollY;
    scrolls.current[current] = s;
    const top = (pagerRef.current?.getBoundingClientRect().top ?? 0) + s;
    setSlide({
      from: current,
      to: index,
      dir: index > current ? 1 : -1,
      dy: s - scrolls.current[index],
      minH: Math.max(0, s + window.innerHeight - top),
      run: false,
    });
    return cleanup;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  // გადაწევის დაწყება: საწყისი მდებარეობა ჯერ იხატება, მერე ირთვება მოძრაობა
  useLayoutEffect(() => {
    if (!slide || slide.run) return;
    void pagerRef.current?.offsetHeight;
    const raf = requestAnimationFrame(() => setSlide((s) => (s && !s.run ? { ...s, run: true } : s)));
    return () => cancelAnimationFrame(raf);
  }, [slide]);

  // გადაწევის დასასრული: ახალი ეკრანი თავის ადგილზე, თავისი სქროლით
  useEffect(() => {
    if (!slide?.run) return;
    const t = setTimeout(() => {
      setActive(slide.to);
      setSlide(null);
      setScrollTo({ y: scrolls.current[slide.to] });
    }, SLIDE_MS);
    return () => clearTimeout(t);
  }, [slide]);

  useLayoutEffect(() => {
    if (scrollTo) window.scrollTo({ top: scrollTo.y, behavior: "instant" });
  }, [scrollTo]);

  const shown = (i: number) =>
    onTab && (slide ? i === slide.from || i === slide.to : i === active);

  function paneStyle(i: number): CSSProperties | undefined {
    const transition = slide?.run ? `transform ${SLIDE_MS}ms ${SLIDE_EASE}` : "none";
    if (onTab && slide && i === slide.from) {
      return {
        position: "relative",
        transform: `translateX(${slide.run ? -slide.dir * 100 : 0}%)`,
        transition,
        willChange: "transform",
      };
    }
    if (onTab && slide && i === slide.to) {
      return {
        position: "absolute",
        top: 0,
        left: 0,
        width: "100%",
        transform: `translate(${slide.run ? 0 : slide.dir * 100}%, ${slide.dy}px)`,
        transition,
        willChange: "transform",
      };
    }
    return shown(i) ? undefined : OFFSCREEN;
  }

  return (
    <>
      <div
        ref={pagerRef}
        className="relative"
        style={onTab && slide ? { overflow: "hidden", minHeight: slide.minH } : undefined}
      >
        {tabs.map((tab, i) => {
          const isShown = shown(i);
          const isMounted = mounted.has(i) || (onTab && i === index);
          return (
            <div key={tab.href} style={paneStyle(i)} aria-hidden={isShown ? undefined : true} inert={!isShown}>
              {isMounted && (
                <Activity mode={isShown || awake.has(i) ? "visible" : "hidden"}>{tab.content}</Activity>
              )}
            </div>
          );
        })}
      </div>
      {!onTab && children}
    </>
  );
}
