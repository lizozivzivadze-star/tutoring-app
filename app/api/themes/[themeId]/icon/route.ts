import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentTesterId } from "@/lib/current-teacher";

export const runtime = "nodejs";

const MAX_BYTES = 4 * 1024 * 1024; // 4MB (Vercel 4.5MB-ზე დიდ მოთხოვნას არ იღებს)
const SIZE = 200; // px — აპში ნაჩვენები ვერსიის ზომა

// შენახული სურათის ტიპი ბაიტებიდან (WebP ან, თუ სერვერმა ვერ გადააკეთა, PNG/JPEG)
function mimeOf(b: Uint8Array) {
  if (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45) return "image/webp";
  if (b[0] === 0x89 && b[1] === 0x50) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
  return "application/octet-stream";
}

// WebP-ად გადაკეთება sharp-ით. sharp სერვერზე თუ ვერ ჩაიტვირთა,
// ვინახავთ ბრაუზერის მიერ უკვე დაპატარავებულ სურათს (icon მაინც გამოჩნდება).
async function toWebp(source: Buffer): Promise<Buffer | null> {
  try {
    const sharp = (await import("sharp")).default;
    return await sharp(source)
      .rotate()
      .resize(SIZE, SIZE, { fit: "cover" })
      .webp({ quality: 82 })
      .toBuffer();
  } catch (e) {
    console.error("theme icon: sharp conversion failed", e);
    return null;
  }
}

// icon-ის ჩვენება. მისამართს ?v=<iconUpdatedAt> ახლავს, ამიტომ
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
  const bytes = new Uint8Array(icon.webp);
  return new NextResponse(bytes, {
    headers: {
      "Content-Type": mimeOf(bytes),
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
  try {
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
    const webp = (await toWebp(source)) ?? source;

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
  } catch (e) {
    console.error("theme icon upload failed", e);
    // მიზეზი პირდაპირ ფანჯარაში გამოჩნდება, რომ დიაგნოსტიკა ადვილი იყოს
    const message = e instanceof Error ? e.message.split("\n").slice(-1)[0] : String(e);
    return NextResponse.json(
      { error: `icon ვერ შეინახა: ${message.slice(0, 200)}` },
      { status: 500 }
    );
  }
}
