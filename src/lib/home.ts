import { publicImages } from "@/lib/public-images";
import { prisma } from "@/lib/prisma";
import type { MachineCardData } from "@/types";
import type { Prisma } from "@/generated/prisma/client";

const VISIBLE: Prisma.MachineWhereInput = { status: { in: ["ACTIVE", "PENDING"] } };

/**
 * Listings picked in the admin (Featured column) drive the homepage. When
 * nothing is featured yet we fall back to the newest listings so the page
 * never renders empty.
 */
export async function getHomepageData(): Promise<{
  curated: boolean;
  machines: MachineCardData[];
  activeCount: number;
}> {
  const [featured, activeCount] = await Promise.all([
    prisma.machine.findMany({
      where: { ...VISIBLE, featured: true },
      orderBy: { dateListed: "desc" },
      take: 8,
    }),
    prisma.machine.count({ where: { status: "ACTIVE" } }),
  ]);

  const machines =
    featured.length > 0
      ? featured
      : await prisma.machine.findMany({
          where: VISIBLE,
          orderBy: { dateListed: "desc" },
          take: 8,
        });

  return {
    curated: featured.length > 0,
    activeCount,
    machines: machines.map((m) => ({
      id: m.id,
      slug: m.slug,
      title: m.title,
      manufacturer: m.manufacturer,
      category: m.category,
      serialNumber: m.serialNumber,
      condition: m.condition,
      status: m.status,
      callForPrice: m.callForPrice,
      dateListed: m.dateListed,
      price: m.price !== null ? Number(m.price) : null,
      images: publicImages(m.images),
    })),
  };
}
