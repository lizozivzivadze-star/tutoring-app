import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { prisma } from "@/lib/prisma";
import { getCurrentTesterId } from "@/lib/current-teacher";

export const runtime = "nodejs";

const MAX_BYTES = 5 * 1024 * 1024; // 5MB — ატვირთვის ზედა ზღვარი
const SIZE = 200; // px — WebP ვერსიის ზომა (წყარო 100×100-ია, retina ეკრანებისთვის მარაგით)

// icon-ის ჩვენება (WebP). მისამართს ?v=<iconUpdatedAt> ახლავს, ამიტომ
// შეიძლება სამუდამოდ დაიქეშოს — icon-ის შეცვლისას მისამართიც იცვლება.
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ themeId: string }> }
) {
  const { themeId } = await params;
  const icon = await prisma.themeIcon.findUnique({
    where: { themeId },
    select: { webp: true },
  });
  if (!icon) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  return new NextResponse(new Uint8Array(icon.webp), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}

// icon-ის ატვირთვა (მხოლოდ თემის მფლობელი ტესტერი). ატვირთული ფაილი
// ინახება წყაროდ, ხოლო აპისთვის WebP-ად გადაკეთებული ვერსია მზადდება.
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ themeId: string }> }
) {
  const { themeId } = await params;
  const testerId = await getCurrentTesterId();
  if (!testerId) {
    return NextResponse.json({ error: "not authenticated" }, { status: 401 });
  }
  const theme = await prisma.theme.findUnique({ where: { id: themeId } });
  if (!theme || theme.testerId !== testerId) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!file || typeof file === "string") {
    return NextResponse.json({ error: "ფაილი ვერ მოიძებნა" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "ფაილი ძალიან დიდია" }, { status: 400 });
  }

  const source = Buffer.from(await file.arrayBuffer());
  let webp: Buffer;
  try {
    webp = await sharp(source)
      .rotate()
      .resize(SIZE, SIZE, { fit: "cover" })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    return NextResponse.json(
      { error: "სურათი ვერ წაიკითხა — სცადეთ jpg ან png" },
      { status: 400 }
    );
  }

  const now = new Date();
  const data = {
    webp: new Uint8Array(webp),
    source: new Uint8Array(source),
    sourceType: file.type || "application/octet-stream",
  };
  await prisma.$transaction([
    prisma.themeIcon.upsert({
      where: { themeId },
      create: { themeId, ...data },
      update: data,
    }),
    prisma.theme.update({ where: { id: themeId }, data: { iconUpdatedAt: now } }),
  ]);

  return NextResponse.json({ iconUpdatedAt: now });
}
