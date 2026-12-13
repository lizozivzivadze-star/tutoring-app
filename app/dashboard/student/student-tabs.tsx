"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSwipeTabs } from "@/components/use-swipe-tabs";
import { HomeIcon, CertIcon, SandwichIcon } from "@/components/menu-icons";

// მოსწავლის მენიუ: home | ტესტები | cert | სენდვიჩი.
// დაშორებები (justify-around): კიდესა და ხატულას შორის X, ელემენტებს შორის 2X.
// home, ტესტები და cert (საპროგნოზო ქულა) მუშაობს, swipe-ითაც; სენდვიჩი ჯერ არაფერს აკეთებს (B4 მერე).
const HOME = "/dashboard/student";
const TESTS = "/dashboard/student/tests";
const SCORE = "/dashboard/student/score";
const HREFS = [HOME, TESTS, SCORE];
const ITEM = "relative flex items-center pt-[1.125rem] pb-[0.9375rem] text-[17.5px] whitespace-nowrap transition-colors";
// აქტიური პუნქტის ხაზი (სენდვიჩის ერთი ხაზის ზომა)
const LINE = "after:absolute after:bottom-2 after:left-1/2 after:-translate-x-1/2 after:w-[25px] after:h-[3px] after:rounded-full after:bg-marker";
// ხატულების დასაჭერი არე გვერდებზე უხილავად ფართოვდება — დაშორებებს არ ცვლის
const HIT = "before:absolute before:inset-y-0 before:-inset-x-3";

export default function StudentTabs({ pendingCount = 0 }: { pendingCount?: number }) {
  const pathname = usePathname();
  useSwipeTabs(HREFS, pathname);
  const testsActive = pathname === TESTS || pathname.startsWith(TESTS + "/");
  const scoreActive = pathname === SCORE;

  return (
    <nav className="bg-menu-bg flex justify-around">
      <Link href={HOME} aria-label="მთავარი" className={`${ITEM} ${HIT} ${testsActive || scoreActive ? "" : LINE}`}>
        <span className="relative flex items-center h-[1.5em]">
          <HomeIcon />
          {/* წითელი წრე: გაუკეთებელი (მასწავლებლისგან მიღებული) ტესტების რაოდენობა */}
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

      <Link href={SCORE} aria-label="საპროგნოზო ქულა" className={`${ITEM} ${HIT} ${scoreActive ? LINE : ""}`}>
        <span className="flex items-center h-[1.5em]">
          <CertIcon />
        </span>
      </Link>

      <span className={ITEM}>
        <span className="flex items-center h-[1.5em]">
          <SandwichIcon />
        </span>
      </span>
    </nav>
  );
}
