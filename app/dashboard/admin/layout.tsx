import AdminTabs from "./admin-tabs";
import HideOnScroll from "@/components/hide-on-scroll";
import { prisma } from "@/lib/prisma";
import { getCurrentAdminId } from "@/lib/current-admin";

export default async function AdminDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const id = await getCurrentAdminId();
  const admin = id
    ? await prisma.admin.findUnique({ where: { id }, select: { name: true } })
    : null;

  return (
    <div className="min-h-screen">
      <HideOnScroll>
        <AdminTabs />
      </HideOnScroll>

<main className="py-8 mx-auto w-[90%]">{children}</main>
    </div>
  );
}