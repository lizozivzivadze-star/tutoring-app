import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

// შენახული სურათის ტიპი ბაიტებიდან (WebP ან, თუ სერვერმა ვერ გადააკეთა, PNG/JPEG)
function mimeOf(b: Uint8Array) {
  if (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45) return "image/webp";
  if (b[0] === 0x89 && b[1] === 0x50) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
  return "application/octet-stream";
}

// რუკის ჩვენება. ერთ id-ზე სურათი არასდროს იცვლება, ამიტომ სამუდამოდ იქეშება.
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ mapId: string }> }
) {
  const { mapId } = await params;
  const map = await prisma.mapImage.findUnique({
    where: { id: mapId },
    select: { image: true },
  });
  if (!map) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const bytes = new Uint8Array(map.image);
  return new NextResponse(bytes, {
    headers: {
      "Content-Type": mimeOf(bytes),
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
