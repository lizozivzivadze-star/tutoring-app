"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSwipeTabs } from "@/components/use-swipe-tabs";

const TABS = [
  { href: "/dashboard/teacher", label: "დაიწყე ტესტი" },
  { href: "/dashboard/teacher/tests", label: "ტესტები" },
  { href: "/dashboard/teacher/groups", label: "ჯგუფები" },
];
const HREFS = TABS.map((t) => t.href);

export default function TeacherTabs() {
  const pathname = usePathname();
  useSwipeTabs(HREFS, pathname);
  const activeHref = [...TABS]
    .sort((a, b) => b.href.length - a.href.length)
    .find((t) => pathname === t.href || pathname.startsWith(t.href + "/"))?.href;

  return (
    <nav className="bg-menu-bg px-[0.35rem] flex justify-center gap-1">
      {TABS.map((tab) => {
        const active = tab.href === activeHref;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`flex-auto text-center px-2 pt-[1.125rem] pb-[0.9375rem] text-[17.5px] whitespace-nowrap relative transition-colors ${
              active ? "font-bold text-marker after:absolute after:bottom-2 after:left-1/2 after:-translate-x-1/2 after:w-[25px] after:h-[3px] after:rounded-full after:bg-marker" : "font-medium text-ink-soft hover:text-marker"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}