import { prisma } from "@/lib/prisma";
import { sendPush, vapidConfigured } from "@/lib/web-push";

// მოსწავლის გაუკეთებელი ტესტების რაოდენობა (აიქონის წითელი წრისთვის) —
// იგივე წესით, რაც მოსწავლის გვერდზე „ახალი ტესტები“.
export async function pendingCount(studentId: string) {
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: { groupId: true },
  });
  if (!student) return 0;
  return prisma.sentTest.count({
    where: {
      OR: [
        ...(student.groupId ? [{ groupId: student.groupId }] : []),
        { studentId },
      ],
      attempts: { none: { studentId, superseded: false } },
    },
  });
}

// ახალი ტესტის შეტყობინება მოსწავლეებს. შეცდომა ტესტის გაგზავნას არ აჩერებს.
export async function notifyNewTest(studentIds: string[]) {
  if (!vapidConfigured() || studentIds.length === 0) return;
  const subs = await prisma.pushSubscription.findMany({
    where: { studentId: { in: studentIds } },
  });
  if (subs.length === 0) return;

  const counts = new Map<string, number>();
  for (const id of new Set(subs.map((s) => s.studentId))) {
    counts.set(id, await pendingCount(id));
  }

  await Promise.allSettled(
    subs.map(async (sub) => {
      try {
        const res = await sendPush(sub, {
          title: "Tvinion",
          body: "მასწავლებლის ტესტი მოგივიდათ :)",
          badge: counts.get(sub.studentId) ?? 1,
          url: "/dashboard/student",
        });
        if (res.gone) {
          await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => {});
        } else if (!res.ok) {
          console.error("push failed", res.status, sub.endpoint.slice(0, 60));
        }
      } catch (e) {
        console.error("push error", e);
      }
    })
  );
}
