"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useSwipeTabs } from "@/components/use-swipe-tabs";
import { HomeIcon, CertIcon } from "@/components/menu-icons";
import SideMenu from "@/components/side-menu";
import { switchTab } from "@/components/tab-pager";

// მოსწავლის მენიუ: home | ტესტები | cert | სენდვიჩი.
// დაშორებები (justify-around): კიდესა და ხატულას შორის X, ელემენტებს შორის 2X.
// home, ტესტები და cert (საპროგნოზო ქულა) — swipe-ითაც; სენდვიჩი — გვერდითი მენიუ (B4).
const HOME = "/dashboard/student";
const TESTS = "/dashboard/student/tests";
const SCORE = "/dashboard/student/score";
const HREFS = [HOME, TESTS, SCORE];
const ITEM = "relative flex items-center pt-[1.125rem] pb-[0.9375rem] text-[17.5px] whitespace-nowrap transition-colors";
// აქტიური პუნქტის ხაზი (სენდვიჩის ერთი ხაზის ზომა და ფორმა)
const LINE = "after:absolute after:bottom-2 after:left-1/2 after:-translate-x-1/2 after:w-5 after:h-[2.6px] after:bg-[url(/icons/ui/line.svg)] after:bg-[length:100%_100%]";
// ხატულების დასაჭერი არე გვერდებზე უხილავად ფართოვდება — დაშორებებს არ ცვლის
const HIT = "before:absolute before:inset-y-0 before:-inset-x-3";

// home-ის წითელი წრე: მასწავლებლის გამოგზავნილი გაუკეთებელი ტესტები (FlashCards-ის ჩათვლით)
// + ღია რენდომ ტესტი + ღია ქრეშ ტესტი. მენიუ ყველა ტაბისთვის ერთია,
// რიცხვს კი ის გვერდები აწვდიან, რომლებიც ამ მონაცემს ტვირთავენ (home, ტესტები).
// ორივე ნაწილი სხვადასხვა მოთხოვნით მოდის; სანამ ორივე არ ვიცით, წრე არ ჩანს (რიცხვი რომ არ ახტეს).
let sentCount: number | null = null;
let drillCount: number | null = null;
const totalCount = () => (sentCount === null || drillCount === null ? 0 : sentCount + drillCount);
function announce() {
  const n = totalCount();
  window.dispatchEvent(new CustomEvent("student-pending-count", { detail: n }));
  // იგივე რიცხვი ტელეფონის ეკრანზე, აპის აიქონზე
  if (sentCount === null || drillCount === null) return;
  try {
    if (n > 0) navigator.setAppBadge?.(n)?.catch(() => {});
    else navigator.clearAppBadge?.()?.catch(() => {});
  } catch {}
}
export function setStudentPendingCount(n: number) {
  sentCount = n;
  announce();
}
export function setStudentDrills(drills: { random: unknown; crash: unknown } | null) {
  if (drills) drillCount = (drills.random ? 1 : 0) + (drills.crash ? 1 : 0);
  else drillCount ??= 0; // ვერ ჩაიტვირთა — ბოლო ცნობილი რიცხვი რჩება
  announce();
}

export default function StudentTabs() {
  const pathname = usePathname();
  const [pendingCount, setPendingCount] = useState(totalCount);
  useEffect(() => {
    const onCount = (e: Event) => setPendingCount((e as CustomEvent<number>).detail);
    window.addEventListener("student-pending-count", onCount);
    setPendingCount(totalCount());
    return () => window.removeEventListener("student-pending-count", onCount);
  }, []);
  useSwipeTabs(HREFS, pathname);
  const testsActive = pathname === TESTS || pathname.startsWith(TESTS + "/");
  const scoreActive = pathname === SCORE;

  return (
    <nav className="bg-menu-bg flex justify-around">
      <Link href={HOME} onClick={(e) => switchTab(HOME) && e.preventDefault()} aria-label="მთავარი" className={`${ITEM} ${HIT} ${testsActive || scoreActive ? "" : LINE}`}>
        <span className="relative flex items-center h-[1.5em]">
          <HomeIcon />
          {/* წითელი წრე: მასწავლებლის ტესტები + რენდომი + ქრეში */}
          {pendingCount > 0 && (
            <span
              aria-label={`ახალი ტესტი: ${pendingCount}`}
              className="absolute -top-2 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600
                         text-white text-[11px] leading-[18px] font-bold text-center"
            >
              {pendingCount}
            </span>
          )}
        </span>
      </Link>

      <Link
        href={TESTS}
        onClick={(e) => switchTab(TESTS) && e.preventDefault()}
        className={`${ITEM} ${
          testsActive ? `font-bold text-marker ${LINE}` : "font-medium text-ink-soft hover:text-marker"
        }`}
      >
        {/* უხილავი bold ასლი სიგანეს იტოვებს, რომ გადართვისას მენიუ არ "ხტუნავდეს" */}
        <span className="grid">
          <span aria-hidden="true" className="invisible col-start-1 row-start-1 font-bold">
            ტესტები
          </span>
          <span className="col-start-1 row-start-1 text-center">ტესტები</span>
        </span>
      </Link>

      <Link href={SCORE} onClick={(e) => switchTab(SCORE) && e.preventDefault()} aria-label="საპროგნოზო ქულა" className={`${ITEM} ${HIT} ${scoreActive ? `text-marker ${LINE}` : "text-ink-soft"}`}>
        <span className="flex items-center h-[1.5em]">
          <CertIcon />
        </span>
      </Link>

      {/* სენდვიჩი — გვერდითი მენიუ (B4) */}
      <SideMenu variant="student" buttonClassName={`${ITEM} ${HIT}`} />
    </nav>
  );
}
