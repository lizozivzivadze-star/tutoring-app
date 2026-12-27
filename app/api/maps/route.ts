import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentTesterId } from "@/lib/current-teacher";

export const runtime = "nodejs";

const MAX_BYTES = 4 * 1024 * 1024; // 4MB (Vercel 4.5MB-ზე დიდ მოთხოვნას არ იღებს)
const MAX_SIDE = 1600; // px — გადიდებისას წარწერები რომ იკითხებოდეს
const UNUSED_AFTER_MS = 24 * 60 * 60 * 1000;

async function toWebp(source: Buffer): Promise<Buffer | null> {
  const sharp = (await import("sharp")).default;
  try {
    return await sharp(source)
      .rotate()
      .resize(MAX_SIDE, MAX_SIDE, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 88 })
      .toBuffer();
  } catch {
    return null; // სურათი არ არის ან დაზიანებულია
  }
}

// ამ ტესტერის ერთ დღეზე ძველი სურათები, რომლებსაც აღარცერთი ტესტი აღარ იყენებს
// (შეცვლილი, წაშლილი ან შეუნახავი), იშლება, რომ ბაზაში ადგილი არ დაიკავოს.
async function removeUnused(testerId: string) {
  const old = await prisma.mapImage.findMany({
    where: { testerId, createdAt: { lt: new Date(Date.now() - UNUSED_AFTER_MS) } },
    select: { id: true },
  });
  if (old.length === 0) return;
  const tests = await prisma.test.findMany({
    where: { type: "type2" },
    select: { mapImageId: true, publishedSnapshot: true },
  });
  const used = new Set<string>();
  for (const t of tests) {
    if (t.mapImageId) used.add(t.mapImageId);
    const snap = (t.publishedSnapshot as { mapImageId?: string | null } | null)?.mapImageId;
    if (snap) used.add(snap);
  }
  const unused = old.map((m) => m.id).filter((id) => !used.has(id));
  if (unused.length > 0) await prisma.mapImage.deleteMany({ where: { id: { in: unused } } });
}

// რუკის ატვირთვა (მხოლოდ ტესტერი). აბრუნებს სურათის id-ს, ტესტზე ის Save/Publish-ისას ებმება.
export async function POST(req: NextRequest) {
  const testerId = await getCurrentTesterId();
  if (!testerId) {
    return NextResponse.json({ error: "not authenticated" }, { status: 401 });
  }

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!file || typeof file === "string") {
    return NextResponse.json({ error: "ფაილი ვერ მოიძებნა" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "ფაილი ძალიან დიდია" }, { status: 400 });
  }

  try {
    const image = await toWebp(Buffer.from(await file.arrayBuffer()));
    if (!image) {
      return NextResponse.json(
        { error: "სურათი ვერ წაიკითხა — სცადეთ სხვა ფაილი (jpg ან png)" },
        { status: 400 }
      );
    }
    await removeUnused(testerId).catch((e) => console.error("map cleanup failed", e));
    const map = await prisma.mapImage.create({
      data: { testerId, image: new Uint8Array(image) },
      select: { id: true },
    });
    return NextResponse.json({ id: map.id });
  } catch (e) {
    console.error("map upload failed", e);
    return NextResponse.json({ error: "რუკა ვერ აიტვირთა, სცადეთ თავიდან" }, { status: 500 });
  }
}
