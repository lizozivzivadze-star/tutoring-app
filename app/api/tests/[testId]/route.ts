import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentTesterId } from "@/lib/current-teacher";
import { MAP_REQUIRED_ERROR, ownsMap } from "@/lib/test-map";

async function loadOwned(testId: string, testerId: string) {
  const test = await prisma.test.findUnique({
    where: { id: testId },
    include: {
      theme: true,
      questions: {
        orderBy: { order: "asc" },
        include: { options: { orderBy: { order: "asc" } } },
      },
      _count: { select: { sentTests: true } },
    },
  });
  if (!test || test.theme.testerId !== testerId) return null;
  // შედეგი (გაკეთება) თუ უკვე აქვს, შეკითხვების შეცვლა ახალ ვერსიას ქმნის
  const attemptCount = await prisma.testAttempt.count({
    where: { sentTest: { testId } },
  });
  return { ...test, hasResults: attemptCount > 0 };
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ testId: string }> }
) {
  const { testId } = await params;
  const testerId = await getCurrentTesterId();
  if (!testerId) {
    return NextResponse.json({ error: "not authenticated" }, { status: 401 });
  }

  const test = await loadOwned(testId, testerId);
  if (!test) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  return NextResponse.json({
    test: { ...test, locked: test.hasResults },
  });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ testId: string }> }
) {
  const { testId } = await params;
  const testerId = await getCurrentTesterId();
  if (!testerId) {
    return NextResponse.json({ error: "not authenticated" }, { status: 401 });
  }

  const existing = await loadOwned(testId, testerId);
  if (!existing) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const { themeId, title, instruction, published, questions, republish, activated, mapImageId } =
    await req.json();

  // ტესტი უკვე გაკეთებულია (აქვს შედეგები) და შეკითხვები იცვლება →
  // ახალი ვერსია იქმნება, ძველი უცვლელი რჩება (იხ. ქვემოთ, newVersion)
  const newVersion = Boolean(questions) && existing.hasResults;

  if (themeId && themeId !== existing.themeId) {
    const newTheme = await prisma.theme.findUnique({ where: { id: themeId } });
    if (!newTheme || newTheme.testerId !== testerId) {
      return NextResponse.json({ error: "not found" }, { status: 404 });
    }
  }

  if (!title?.trim()) {
    return NextResponse.json({ error: "სათაური აუცილებელია" }, { status: 400 });
  }
    if (activated === true && !(published ?? existing.published)) {
    return NextResponse.json(
      { error: "გასააქტიურებლად ჯერ გამოაქვეყნეთ ტესტი" },
      { status: 400 }
    );
  }

  // რუკის ანალიზი: mapImageId თუ არ მოვიდა, ძველი რუკა რჩება
  const isMap = existing.type === "type2";
  const finalMapId: string | null =
    isMap && mapImageId !== undefined ? mapImageId || null : existing.mapImageId;
  if (
    (finalMapId && finalMapId !== existing.mapImageId && !(await ownsMap(finalMapId, testerId))) ||
    (isMap && !finalMapId && (published ?? existing.published))
  ) {
    return NextResponse.json({ error: MAP_REQUIRED_ERROR }, { status: 400 });
  }

  if (questions) {
    if (!Array.isArray(questions) || questions.length === 0) {
      return NextResponse.json(
        { error: "მინიმუმ ერთი კითხვაა საჭირო" },
        { status: 400 }
      );
    }
    for (const q of questions) {
      if (!q.prompt?.trim()) {
        return NextResponse.json({ error: "ყველა კითხვას სჭირდება ტექსტი" }, { status: 400 });
      }
      if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 4) {
        return NextResponse.json(
          { error: "თითო კითხვას სჭირდება 2-დან 4-მდე პასუხი" },
          { status: 400 }
        );
      }
      if (!q.options.some((o: { isCorrect?: boolean }) => o.isCorrect)) {
        return NextResponse.json(
          { error: "ყველა კითხვას სჭირდება მონიშნული სწორი პასუხი" },
          { status: 400 }
        );
      }
    }
  }

  const test = await prisma.$transaction(async (tx) => {
    if (questions && !newVersion) {
      // სრული ჩანაცვლება — უსაფრთხოა მხოლოდ იმიტომ, რომ ტესტს ჯერ შედეგი
      // არ აქვს (შედეგიანზე newVersion გზა მუშაობს), ანუ ამ შეკითხვებზე
      // მიბმული AttemptAnswer ჯერ არ არსებობს.
      await tx.question.deleteMany({ where: { testId } });
    }

    const finalTitle = title.trim();
    const finalInstruction = instruction?.trim() || null;
    const now = new Date();

    // Built from the incoming payload (or, if questions weren't part
    // of this save, from the existing rows) — not from a post-update
    // read — so the snapshot can be written in the SAME update call
    // as publishedAt/updatedAt. Doing it in a second .update() call
    // was the bug: Prisma bumps @updatedAt on every .update(), so a
    // second call always left updatedAt newer than publishedAt, even
    // seconds after a fresh publish.
    const snapshot = republish
      ? {
          title: finalTitle,
          instruction: finalInstruction,
          ...(isMap && { mapImageId: finalMapId }),
          questions: (
            questions ??
            existing.questions.map((q) => ({
              prompt: q.prompt,
              options: q.options.map((o) => ({
                text: o.text,
                isCorrect: o.isCorrect,
              })),
            }))
          ).map(
            (q: {
              prompt: string;
              options: { text: string; isCorrect: boolean }[];
            }) => ({
              prompt: q.prompt.trim ? q.prompt.trim() : q.prompt,
              options: q.options.map((o) => ({
                text: o.text.trim ? o.text.trim() : o.text,
                isCorrect: Boolean(o.isCorrect),
              })),
            })
          ),
        }
      : undefined;

    const questionCreate = questions
      ? {
          create: questions.map(
            (
              q: { prompt: string; options: { text: string; isCorrect: boolean }[] },
              qIndex: number
            ) => ({
              prompt: q.prompt.trim(),
              order: qIndex,
              options: {
                create: q.options.map(
                  (o: { text: string; isCorrect: boolean }, oIndex: number) => ({
                    text: o.text.trim(),
                    isCorrect: Boolean(o.isCorrect),
                    order: oIndex,
                  })
                ),
              },
            })
          ),
        }
      : undefined;

    if (newVersion) {
      // ახალი ვერსია ძველის ადგილას (იგივე თემა და პოზიცია).
      const created = await tx.test.create({
        data: {
          themeId: themeId ?? existing.themeId,
          type: existing.type,
          order: existing.order,
          title: finalTitle,
          instruction: finalInstruction,
          mapImageId: finalMapId,
          published: published ?? existing.published,
          activated:
            typeof activated === "boolean" ? activated : existing.activated,
          publishedAt: republish ? now : existing.publishedAt,
          // Publish-ისას updatedAt = publishedAt ზუსტად, თორემ Prisma შექმნისას
          // updatedAt-ს რამდენიმე მილიწამით გვიან წერს და ტესტი „draft“-ად ჩანს
          ...(republish && { updatedAt: now }),
          publishedSnapshot: republish
            ? snapshot
            : existing.publishedSnapshot ?? Prisma.JsonNull,
          questions: questionCreate,
        },
        include: { questions: { include: { options: true } } },
      });
      // ყველა გაგზავნა ახალ ვერსიაზე გადადის: გასაკეთებელიც და ხელახლა
      // გასაკეთებელიც ახალ ვერსიას ხსნის. ძველი შედეგების შეკითხვები და
      // პასუხები (AttemptAnswer) ძველ ვერსიაზე რჩება მიბმული და არ იცვლება.
      await tx.sentTest.updateMany({
        where: { testId },
        data: { testId: created.id },
      });
      // ძველი ვერსია იმალება
      await tx.test.update({
        where: { id: testId },
        data: { replacedById: created.id, activated: false },
      });
      return created;
    }

    const updated = await tx.test.update({
      where: { id: testId },
      data: {
        themeId: themeId ?? existing.themeId,
        title: finalTitle,
        instruction: finalInstruction,
        mapImageId: finalMapId,
        published: published ?? existing.published,
        ...(typeof activated === "boolean" && { activated }),
        ...(republish && {
          publishedAt: now,
          updatedAt: now,
          publishedSnapshot: snapshot,
        }),
        ...(questionCreate && { questions: questionCreate }),
      },
      include: { questions: { include: { options: true } } },
    });

    return updated;
  });

  // ახალი ვერსიის შემდეგ შეკითხვები ისევ თავისუფლად იცვლება (შედეგი ჯერ არ აქვს)
  return NextResponse.json({ test: { ...test, locked: newVersion ? false : existing.hasResults } });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ testId: string }> }
) {
  const { testId } = await params;
  const testerId = await getCurrentTesterId();
  if (!testerId) {
    return NextResponse.json({ error: "not authenticated" }, { status: 401 });
  }

  const existing = await loadOwned(testId, testerId);
  if (!existing) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  // Deletable unconditionally — cascades to SentTest/TestAttempt/
  // AttemptAnswer (schema: onDelete Cascade), wiping any student
  // history tied to this test.
  await prisma.test.delete({ where: { id: testId } });

  return NextResponse.json({ ok: true });
}
