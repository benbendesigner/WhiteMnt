import { Suspense } from "react";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import InventoryBrowser from "@/components/inventory/InventoryBrowser";
import { buildCategoryGroups, type InventoryItem } from "@/lib/inventory-filters";
import { SITE_NAME } from "@/lib/constants";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Inventory",
  description: `Browse all available used wire processing equipment at ${SITE_NAME}.`,
};

/**
 * Every active listing, in the shape the cards and the in-browser filters
 * need. Searching, filtering and sorting all happen client-side in
 * InventoryBrowser, so this is the only query the page makes.
 */
async function getItems(): Promise<InventoryItem[]> {
  const machines = await prisma.machine.findMany({
    where: { status: { in: ["ACTIVE", "PENDING"] } },
    orderBy: { dateListed: "desc" },
    select: {
      id: true,
      slug: true,
      title: true,
      model: true,
      manufacturer: true,
      category: true,
      serialNumber: true,
      condition: true,
      status: true,
      callForPrice: true,
      featured: true,
      dateListed: true,
      price: true,
      images: true,
    },
  });

  return machines.map((m) => ({
    ...m,
    price: m.price !== null ? Number(m.price) : null,
    images: Array.isArray(m.images)
      ? (m.images as { cloudinaryId: string; altText?: string; sortOrder?: number }[])
      : [],
  }));
}

export default async function InventoryPage() {
  const items = await getItems();
  const groups = buildCategoryGroups([...new Set(items.map((m) => m.category))].sort());

  return (
    <>
      <div className="mx-auto max-w-7xl px-5 pt-8 pb-5 sm:px-8 sm:pt-12 sm:pb-6">
        <h1 className="text-[32px] font-bold tracking-[-0.04em] text-foreground sm:text-[44px] sm:leading-[1.05]">
          Inventory
        </h1>
        <p className="mt-1 text-base text-muted-foreground">
          {items.length} machine{items.length !== 1 ? "s" : ""} available
        </p>
      </div>

      {/* useSearchParams needs a Suspense boundary. */}
      <Suspense fallback={null}>
        <InventoryBrowser items={items} groups={groups} />
      </Suspense>
    </>
  );
}
