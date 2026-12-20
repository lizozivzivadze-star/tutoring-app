import TeacherTabs from "./teacher-tabs";
import HideOnScroll from "@/components/hide-on-scroll";
import { prisma } from "@/lib/prisma";
import { getCurrentTeacherId } from "@/lib/current-teacher";
import DashboardMain from "./dashboard-main";
import TabPager from "@/components/tab-pager";
import StartTab from "./page";
import GroupsTab from "./groups/page";
import TestsTab from "./tests/page";

// ტაბების ეკრანები (tab-pager.tsx): მთავარი | ჯგუფები | ტესტები — მეხსიერებაში, swipe-ით გადასაწევი.
// შიდა გვერდები (children) ჩვეულებრივად იხსნება.
const BASE = "/dashboard/teacher";

export default async function TeacherDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const id = await getCurrentTeacherId();
  const teacher = id
    ? await prisma.teacher.findUnique({ where: { id }, select: { name: true } })
    : null;

  return (
    <div className="min-h-screen">
      <HideOnScroll>
        <div data-app-menu>
          <TeacherTabs />
        </div>
      </HideOnScroll>

      <TabPager
        tabs={[
          { href: BASE, content: <DashboardMain><StartTab /></DashboardMain> },
          { href: `${BASE}/groups`, content: <DashboardMain><GroupsTab /></DashboardMain> },
          { href: `${BASE}/tests`, content: <DashboardMain><TestsTab /></DashboardMain> },
        ]}
      >
        <DashboardMain>{children}</DashboardMain>
      </TabPager>
    </div>
  );
}