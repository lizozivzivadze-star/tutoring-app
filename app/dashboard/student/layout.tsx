"use client";

import { usePathname } from "next/navigation";
import HideOnScroll from "@/components/hide-on-scroll";
import TabPager from "@/components/tab-pager";
import StudentTabs from "./student-tabs";
import StudentDashboard from "./page";
import StudentTestsPage from "./tests/page";
import StudentScorePage from "./score/page";

// მოსწავლის ტაბების ეკრანები (tab-pager.tsx): home | ტესტები | cert — მეხსიერებაში,
// swipe-ით გადასაწევი. ტესტის შესრულება და შედეგები (შიდა გვერდები) მენიუს გარეშე იხსნება.
const TABS = [
  { href: "/dashboard/student", content: <StudentDashboard /> },
  { href: "/dashboard/student/tests", content: <StudentTestsPage /> },
  { href: "/dashboard/student/score", content: <StudentScorePage /> },
];

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const onTab = TABS.some((t) => t.href === pathname);

  return (
    <div className={onTab ? "min-h-screen" : undefined}>
      {onTab && (
        <HideOnScroll>
          <div data-app-menu>
            <StudentTabs />
          </div>
        </HideOnScroll>
      )}
      <TabPager tabs={TABS}>{children}</TabPager>
    </div>
  );
}
