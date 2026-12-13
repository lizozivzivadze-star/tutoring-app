import TeacherTabs from "./teacher-tabs";
import HideOnScroll from "@/components/hide-on-scroll";
import { prisma } from "@/lib/prisma";
import { getCurrentTeacherId } from "@/lib/current-teacher";
import DashboardMain from "./dashboard-main";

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

<DashboardMain>{children}</DashboardMain>
    </div>
  );
}