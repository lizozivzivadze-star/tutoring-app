import { prisma } from "@/lib/prisma";

// რენდომ (გამეორება) და ქრეშ (შეცდომების გამოსწორება) ტესტების pool-ები.
// მოსწავლის ყველა ნაპასუხები შეკითხვა (mcq ტესტები + რენდომ/ქრეშ ტესტები) ორ ჯგუფადაა და
// ყოველთვის ბოლო პასუხი ითვლება (როგორც არქივში — ბოლო შედეგი):
//   random — ბოლოს სწორად ნაპასუხები;
//   crash  — ბოლოს არასწორად (ან mcq-ში უპასუხოდ დატოვებული).
// ითვლება მხოლოდ ბოლომდე დასრულებული ტესტები: შეწყვეტილი რენდომ/ქრეშ ტესტის პასუხები
// ინახება (გასაგრძელებლად), მაგრამ რიცხვებს დასრულებამდე არ ცვლის.

export type DrillKind = "random" | "crash";
export const DRILL_KINDS: DrillKind[] = ["random", "crash"];
export const DRILL_SIZE = 15;
export const DRILL_SECONDS = 30;

export const drillTitle = (count: number) => `${count} შეკითხვა სხვადასხვა თემიდან`;

export async function computePools(studentIds: string[]) {
  const [mcq, drill] = await Promise.all([
    prisma.attemptAnswer.findMany({
      where: {
        attempt: { studentId: { in: studentIds }, sentTest: { engine: "mcq" } },
        // რუკის ანალიზის შეკითხვებს რუკის გარეშე ვერ უპასუხებ — pool-ებში არ ხვდება
        question: { test: { type: { not: "type2" } } },
      },
      select: {
        questionId: true,
        selectedOptionId: true,
        attempt: { select: { studentId: true, completedAt: true } },
        question: { select: { options: { where: { isCorrect: true }, select: { id: true } } } },
      },
    }),
    prisma.drillAnswer.findMany({
      where: { drill: { studentId: { in: studentIds }, completedAt: { not: null } } },
      select: {
        questionId: true,
        correct: true,
        drill: { select: { studentId: true, completedAt: true } },
      },
    }),
  ]);

  type Ev = { q: string; t: number; ok: boolean };
  const events = new Map<string, Ev[]>();
  const add = (sid: string, ev: Ev) => {
    const list = events.get(sid);
    if (list) list.push(ev);
    else events.set(sid, [ev]);
  };
  for (const a of mcq) {
    const ok = !!a.selectedOptionId && a.question.options.some((o) => o.id === a.selectedOptionId);
    add(a.attempt.studentId, { q: a.questionId, t: a.attempt.completedAt.getTime(), ok });
  }
  for (const d of drill) {
    add(d.drill.studentId, { q: d.questionId, t: d.drill.completedAt!.getTime(), ok: d.correct });
  }

  const result = new Map<string, Record<DrillKind, string[]>>();
  for (const sid of studentIds) {
    const state = new Map<string, DrillKind>();
    for (const e of (events.get(sid) ?? []).sort((a, b) => a.t - b.t)) {
      state.set(e.q, e.ok ? "random" : "crash");
    }
    const pools: Record<DrillKind, string[]> = { random: [], crash: [] };
    state.forEach((kind, q) => pools[kind].push(q));
    result.set(sid, pools);
  }
  return result;
}

function sample<T>(list: T[], n: number) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, n);
}

// მოსწავლის ღია რენდომ/ქრეშ ტესტები. რომელიც არ აქვს (ან წინა დაასრულა) — ახლა აიწყობა,
// თუ შესაბამის pool-ში შეკითხვაა. ღია ტესტი pool-ს მიჰყვება, ანუ ყოველთვის min(15, pool)
// შეკითხვაა: დაუწყებელი თავიდან აიწყობა, დაწყებულში ნაპასუხები რჩება და მხოლოდ დარჩენილი ახლდება.
export async function ensureDrills(studentId: string) {
  const pools = (await computePools([studentId])).get(studentId)!;
  const open = await prisma.drill.findMany({
    where: { studentId, completedAt: null },
    orderBy: { createdAt: "desc" },
    select: { id: true, kind: true, questionIds: true, sentAt: true, answers: { select: { questionId: true } } },
  });
  const drills: Record<DrillKind, { id: string; count: number; title: string; sentAt: string | null } | null> = {
    random: null,
    crash: null,
  };
  for (const kind of DRILL_KINDS) {
    const pool = pools[kind];
    const started = open.find((o) => o.kind === kind && o.answers.length > 0);
    const found = started ?? open.find((o) => o.kind === kind);
    let d: { id: string; questionIds: unknown; sentAt: Date | null } | null = null;
    if (found && (started || pool.length > 0)) {
      d = found;
      const ids = found.questionIds as string[];
      const inPool = new Set(pool);
      const answered = new Set(found.answers.map((a) => a.questionId));
      const size = Math.min(DRILL_SIZE, pool.length);
      // ნაპასუხები + ისევ pool-ში მყოფი დარჩენილები, ძველი რიგით
      let next = started ? ids.filter((q) => answered.has(q) || inPool.has(q)) : ids.filter((q) => inPool.has(q));
      if (next.length < size) {
        const have = new Set(next);
        next = started
          ? [...next, ...sample(pool.filter((q) => !have.has(q)), size - next.length)]
          : sample(pool, DRILL_SIZE);
      }
      if (next.join() !== ids.join()) {
        d = await prisma.drill.update({
          where: { id: found.id },
          data: { questionIds: next },
          select: { id: true, questionIds: true, sentAt: true },
        });
      }
    }
    if (!d && pool.length > 0) {
      d = await prisma.drill.create({
        data: { studentId, kind, questionIds: sample(pool, DRILL_SIZE) },
        select: { id: true, questionIds: true, sentAt: true },
      });
    }
    if (d) {
      const count = (d.questionIds as string[]).length;
      drills[kind] = { id: d.id, count, title: drillTitle(count), sentAt: d.sentAt?.toISOString() ?? null };
    }
  }
  return { pools: { random: pools.random.length, crash: pools.crash.length }, drills };
}
