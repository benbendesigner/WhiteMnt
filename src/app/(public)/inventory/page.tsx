import { Suspense } from "react";
import type { Metadata } from "next";
import { SearchIcon } from "lucide-react";
import { prisma } from "@/lib/prisma";
import LoadMoreGrid from "@/components/inventory/LoadMoreGrid";
import MachineCard from "@/components/inventory/MachineCard";
import SearchAndFilter from "@/components/inventory/SearchAndFilter";
import MobileFilterBar from "@/components/inventory/MobileFilterBar";
import type { FilterParams } from "@/types";
import { Prisma } from "@/generated/prisma/client";
import { SITE_NAME } from "@/lib/constants";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Inventory",
  description: `Browse all available used wire processing equipment at ${SITE_NAME}.`,
};

const INITIAL_COUNT = 24;
const FEATURED_COUNT = 3;

/**
 * The featured row is a curated view of the whole catalogue, so it only makes
 * sense on the unfiltered, default-sorted page. Any search, filter, or sort
 * change means the visitor is looking for something specific and the row is
 * dropped.
 */
function isDefaultView({ q, category, manufacturer, sort }: FilterParams) {
  return !q && !category && !manufacturer && (!sort || sort === "newest");
}

async function getInventory(params: FilterParams) {
  const { q, category, manufacturer, sort = "newest" } = params;

  const where: Prisma.MachineWhereInput = {
    status: { in: ["ACTIVE", "PENDING"] },
    ...(q && {
      OR: [
        { title: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
        { model: { contains: q, mode: "insensitive" } },
        { manufacturer: { contains: q, mode: "insensitive" } },
      ],
    }),
    ...(category && { category: { equals: category, mode: "insensitive" } }),
    ...(manufacturer && { manufacturer: { equals: manufacturer, mode: "insensitive" } }),
  };

  const orderBy: Prisma.MachineOrderByWithRelationInput =
    sort === "oldest" ? { dateListed: "asc" }
    : sort === "price_asc" ? { price: "asc" }
    : sort === "price_desc" ? { price: "desc" }
    : { dateListed: "desc" };

  const machines = await prisma.machine.findMany({ where, orderBy });

  const featured = isDefaultView(params)
    ? await prisma.machine.findMany({
        where: { status: { in: ["ACTIVE", "PENDING"] }, featured: true },
        orderBy: { dateListed: "desc" },
        take: FEATURED_COUNT,
      })
    : [];

  // Nothing should appear twice: whatever is in the featured row comes out of
  // the list below it.
  const featuredIds = new Set(featured.map((m) => m.id));

  return {
    featured,
    machines: machines.filter((m) => !featuredIds.has(m.id)),
    total: machines.length,
  };
}

async function getFilterOptions() {
  const [cats, mfgs] = await Promise.all([
    prisma.machine.findMany({
      where: { status: { in: ["ACTIVE", "PENDING"] } },
      select: { category: true },
      distinct: [Prisma.MachineScalarFieldEnum.category],
    }),
    prisma.machine.groupBy({
      by: ["manufacturer"],
      where: { status: { in: ["ACTIVE", "PENDING"] } },
      _count: { _all: true },
      orderBy: { _count: { manufacturer: "desc" } },
    }),
  ]);
  return {
    categories: cats.map((c) => c.category).sort(),
    manufacturers: mfgs.map((m) => m.manufacturer),
  };
}

async function getCounts(params: FilterParams) {
  const { q, category, manufacturer } = params;

  const searchWhere = q
    ? {
        OR: [
          { title: { contains: q, mode: "insensitive" as const } },
          { description: { contains: q, mode: "insensitive" as const } },
          { model: { contains: q, mode: "insensitive" as const } },
          { manufacturer: { contains: q, mode: "insensitive" as const } },
        ],
      }
    : {};

  const [catGroups, mfgGroups] = await Promise.all([
    prisma.machine.groupBy({
      by: ["category"],
      where: {
        status: { in: ["ACTIVE", "PENDING"] },
        ...searchWhere,
        ...(manufacturer && { manufacturer: { equals: manufacturer, mode: "insensitive" } }),
      },
      _count: { _all: true },
    }),
    prisma.machine.groupBy({
      by: ["manufacturer"],
      where: {
        status: { in: ["ACTIVE", "PENDING"] },
        ...searchWhere,
        ...(category && { category: { equals: category, mode: "insensitive" } }),
      },
      _count: { _all: true },
    }),
  ]);

  return {
    categoryCounts: Object.fromEntries(catGroups.map((g) => [g.category, g._count._all])),
    manufacturerCounts: Object.fromEntries(mfgGroups.map((g) => [g.manufacturer, g._count._all])),
  };
}

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const params = await searchParams;
  const [{ featured, machines, total }, { categories, manufacturers }, { categoryCounts, manufacturerCounts }] = await Promise.all([
    getInventory(params),
    getFilterOptions(),
    getCounts(params),
  ]);

  // Hide manufacturers with no matches for the current search/category
  // (keep the selected one so it can be cleared).
  const selectedMfg = (params.manufacturer ?? "").toLowerCase();
  const visibleManufacturers = manufacturers.filter(
    (m) => (manufacturerCounts[m] ?? 0) > 0 || m.toLowerCase() === selectedMfg
  );

  const toCardData = (m: (typeof machines)[number]) => ({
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
    images: Array.isArray(m.images) ? (m.images as { cloudinaryId: string; altText?: string; sortOrder?: number }[]) : [],
  });

  const featuredWithImages = featured.map(toCardData);
  const machinesWithImages = machines.map(toCardData);

  const q = params.q ?? "";

  return (
    <>
      {/* Page header */}
      <div className="border-b border-border">
        <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-14">
          <h1 className="text-[36px] font-bold tracking-[-0.04em] text-foreground sm:text-[44px] sm:leading-[1.05]">
            Inventory
          </h1>
          <p className="mt-1 text-base text-muted-foreground">
            {total} machine{total !== 1 ? "s" : ""} available
          </p>

          <form action="/inventory" method="get" role="search" className="mt-6 flex gap-2.5 sm:max-w-xl">
            {/* preserve non-search params */}
            {params.category && <input type="hidden" name="category" value={params.category} />}
            {params.manufacturer && <input type="hidden" name="manufacturer" value={params.manufacturer} />}
            {params.sort && params.sort !== "newest" && <input type="hidden" name="sort" value={params.sort} />}
            <label className="flex h-12 min-w-0 flex-1 items-center gap-3 rounded-control border border-input bg-card px-4 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30">
              <SearchIcon className="size-4 shrink-0 text-muted-foreground" strokeWidth={2} aria-hidden />
              <span className="sr-only">Search inventory</span>
              <input
                type="search"
                name="q"
                defaultValue={q}
                placeholder="Search model, manufacturer or part number"
                className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              />
            </label>
            <button
              type="submit"
              className="h-12 shrink-0 rounded-control bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary/90"
            >
              Search
            </button>
          </form>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
        <div className="flex flex-col gap-8 lg:flex-row">
          <aside className="hidden w-full lg:block lg:w-60 lg:flex-shrink-0">
            <Suspense fallback={null}>
              <SearchAndFilter
                categories={categories}
                manufacturers={visibleManufacturers}
                categoryCounts={categoryCounts}
                manufacturerCounts={manufacturerCounts}
                total={total}
                showSearch={false}
              />
            </Suspense>
          </aside>

          <div className="flex-1 pb-24 lg:pb-0">
            {featuredWithImages.length > 0 && (
              <section className="mb-10">
                <span className="eyebrow mb-4 block">Featured</span>
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {featuredWithImages.map((m) => (
                    <MachineCard key={m.id} machine={m} />
                  ))}
                </div>
              </section>
            )}

            {/* Suppress the list entirely when the featured row already
                accounts for every visible listing, so the grid does not fall
                through to its "no machines found" state. */}
            {(machinesWithImages.length > 0 || featuredWithImages.length === 0) && (
              <>
                <p className="mb-4 text-xs font-semibold text-muted-foreground">
                  {featuredWithImages.length > 0 ? "More equipment" : "All equipment"}
                </p>
                <LoadMoreGrid machines={machinesWithImages} initialCount={INITIAL_COUNT} />
              </>
            )}
          </div>
        </div>

        <Suspense fallback={null}>
          <MobileFilterBar
            categories={categories}
            manufacturers={visibleManufacturers}
            categoryCounts={categoryCounts}
            manufacturerCounts={manufacturerCounts}
          />
        </Suspense>
      </div>
    </>
  );
}
