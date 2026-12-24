import { prisma } from "@/lib/prisma";
import { ensureDrills } from "@/lib/pools";
import { sendPush, vapidConfigured } from "@/lib/web-push";

// მოსწავლის გაუკეთებელი, მასწავლებლის გამოგზავნილი ტესტების რაოდენობა —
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

// აპის აიქონის წითელი წრე: მასწავლებლის ტესტები + რენდომი + ქრეში (როგორც აპის შიგნით)
async function badgeCount(studentId: string) {
  const [sent, open] = await Promise.all([
    pendingCount(studentId),
    ensureDrills(studentId)
      .then(({ drills }) => (drills.random ? 1 : 0) + (drills.crash ? 1 : 0))
      .catch(() => 0),
  ]);
  return sent + open;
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
    counts.set(id, await badgeCount(id));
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
