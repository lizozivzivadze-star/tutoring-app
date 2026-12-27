import { prisma } from "@/lib/prisma";

// რუკის ანალიზი: რუკა ამავე ტესტერის ატვირთული უნდა იყოს
export async function ownsMap(mapImageId: unknown, testerId: string) {
  if (typeof mapImageId !== "string") return false;
  return (await prisma.mapImage.count({ where: { id: mapImageId, testerId } })) > 0;
}

export const MAP_REQUIRED_ERROR = "ატვირთეთ რუკა";
