"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSwipeTabs } from "@/components/use-swipe-tabs";
import { HomeIcon } from "@/components/menu-icons";
import SideMenu from "@/components/side-menu";
import { switchTab } from "@/components/tab-pager";

// მენიუ: home | ჯგუფები | ტესტები | სენდვიჩი.
// დაშორებები (justify-around): კიდესა და ხატულას შორის X, ელემენტებს შორის 2X.
const TABS = [
  { href: "/dashboard/tester", label: "მთავარი", icon: true },
  { href: "/dashboard/tester/groups", label: "ჯგუფები", icon: false },
  { href: "/dashboard/tester/tests", label: "ტესტები", icon: false },
];
const HREFS = TABS.map((t) => t.href);

const ITEM = "relative flex items-center pt-[1.125rem] pb-[0.9375rem] text-[17.5px] whitespace-nowrap transition-colors";
// აქტიური პუნქტის ხაზი (სენდვიჩის ერთი ხაზის ზომა და ფორმა)
const LINE = "after:absolute after:bottom-2 after:left-1/2 after:-translate-x-1/2 after:w-5 after:h-[2.6px] after:bg-[url(/icons/ui/line.svg)] after:bg-[length:100%_100%]";
// ხატულების დასაჭერი არე გვერდებზე უხილავად ფართოვდება — დაშორებებს არ ცვლის
const HIT = "before:absolute before:inset-y-0 before:-inset-x-3";

export default function TesterTabs() {
  const pathname = usePathname();
  useSwipeTabs(HREFS, pathname);
  const activeHref = [...TABS]
    .sort((a, b) => b.href.length - a.href.length)
    .find((t) => pathname === t.href || pathname.startsWith(t.href + "/"))?.href;

  return (
    <nav className="bg-menu-bg flex justify-around">
      {TABS.map((tab) => {
        const active = tab.href === activeHref;
        if (tab.icon) {
          return (
            <Link
              key={tab.href}
              href={tab.href}
              onClick={(e) => switchTab(tab.href) && e.preventDefault()}
              aria-label={tab.label}
              className={`${ITEM} ${HIT} ${active ? LINE : ""}`}
            >
              <span className="flex items-center h-[1.5em]">
                <HomeIcon />
              </span>
            </Link>
          );
        }
        return (
          <Link
            key={tab.href}
            href={tab.href}
            onClick={(e) => switchTab(tab.href) && e.preventDefault()}
            className={`${ITEM} ${
              active ? `font-bold text-marker ${LINE}` : "font-medium text-ink-soft hover:text-marker"
            }`}
          >
            {/* უხილავი bold ასლი სიგანეს იტოვებს, რომ გადართვისას მენიუ არ "ხტუნავდეს" */}
            <span className="grid">
              <span aria-hidden="true" className="invisible col-start-1 row-start-1 font-bold">
                {tab.label}
              </span>
              <span className="col-start-1 row-start-1 text-center">{tab.label}</span>
            </span>
          </Link>
        );
      })}
      {/* სენდვიჩი — გვერდითი მენიუ (M5) */}
      <SideMenu buttonClassName={`${ITEM} ${HIT}`} showCancelPending cancelEndpoint="/api/tester/cancel-pending-tests" />
    </nav>
  );
}
