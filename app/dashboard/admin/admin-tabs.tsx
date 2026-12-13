"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSwipeTabs } from "@/components/use-swipe-tabs";

const TABS = [
  { href: "/dashboard/admin/texts", label: "ტექსტები" },
  { href: "/dashboard/admin/site", label: "საიტი" },
  { href: "/dashboard/admin/rules", label: "წესები" },
  { href: "/dashboard/admin/speed", label: "სიჩქარე" },
];
const HREFS = TABS.map((t) => t.href);

export default function AdminTabs() {
  const pathname = usePathname();
  useSwipeTabs(HREFS, pathname);

  return (
    <nav className="bg-menu-bg px-6 flex justify-center gap-5">
      {TABS.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`px-4 pt-[1.125rem] pb-[0.9375rem] text-[17.5px] relative transition-colors ${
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
