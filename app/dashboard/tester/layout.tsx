import TesterTabs from "./tester-tabs";
import HideOnScroll from "@/components/hide-on-scroll";
import { prisma } from "@/lib/prisma";
import { getCurrentTesterId } from "@/lib/current-teacher";
import DashboardMain from "./dashboard-main";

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

<DashboardMain>{children}</DashboardMain>
    </div>
  );
}