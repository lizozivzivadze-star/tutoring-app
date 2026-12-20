import TesterTabs from "./tester-tabs";
import HideOnScroll from "@/components/hide-on-scroll";
import { prisma } from "@/lib/prisma";
import { getCurrentTesterId } from "@/lib/current-teacher";
import DashboardMain from "./dashboard-main";
import TabPager from "@/components/tab-pager";
import StartTab from "./page";
import GroupsTab from "./groups/page";
import TestsTab from "./tests/page";

// ტაბების ეკრანები (tab-pager.tsx): მთავარი | ჯგუფები | ტესტები — მეხსიერებაში, swipe-ით გადასაწევი.
// შიდა გვერდები (children) ჩვეულებრივად იხსნება.
const BASE = "/dashboard/tester";

export default async function TesterDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const id = await getCurrentTesterId();
  const tester = id
    ? await prisma.tester.findUnique({ where: { id }, select: { name: true } })
    : null;

  return (
    <div className="min-h-screen">
      <HideOnScroll>
        <div data-app-menu>
          <TesterTabs />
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