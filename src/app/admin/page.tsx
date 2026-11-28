import { prisma } from "@/lib/prisma";
import { getListingStats, getSiteTotals, getTopRegions, getZeroResultSearches } from "@/lib/tracking";
import { regionLabel } from "@/lib/regions";
import { missingInfo, MISSING_LABEL } from "@/lib/listing-health";
import TodayView, { type TodayData } from "@/components/admin/TodayView";

export const metadata = { title: "Today" };

/** A date this many days back from now. */
function daysAgo(days: number) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

/** Views needed before "no inquiries" or a conversion rate means anything. */
const MIN_VIEWS = 10;

export default async function AdminToday() {
  const since7 = daysAgo(7);
  const since30 = daysAgo(30);
  const [machines, inquiryGroups, unread, latest, stats, zeroSearches, totals7, totals30, inquiries7, inquiries30, regions7, regions30] = await Promise.all([
    prisma.machine.findMany({
      where: { status: { in: ["ACTIVE", "PENDING", "DRAFT"] } },
      select: {
        id: true,
        title: true,
        category: true,
        manufacturer: true,
        status: true,
        images: true,
        price: true,
        callForPrice: true,
        description: true,
        updatedAt: true,
      },
    }),
    prisma.contactInquiry.groupBy({ by: ["machineId"], _count: { _all: true } }),
    prisma.contactInquiry.count({ where: { read: false } }),
    prisma.contactInquiry.findMany({ orderBy: { createdAt: "desc" }, take: 3 }),
    getListingStats(),
    getZeroResultSearches(30, 10),
    getSiteTotals(7),
    getSiteTotals(30),
    prisma.contactInquiry.count({ where: { createdAt: { gt: since7 } } }),
    prisma.contactInquiry.count({ where: { createdAt: { gt: since30 } } }),
    getTopRegions(7),
    getTopRegions(30),
  ]);

  const labelRegions = (rows: Awaited<ReturnType<typeof getTopRegions>>) =>
    rows.map((r) => ({ label: regionLabel(r.country, r.region), visitors: r.visitors }));

  const inquiries: Record<number, number> = {};
  for (const g of inquiryGroups) if (g.machineId !== null) inquiries[g.machineId] = g._count._all;

  const withHealth = machines.map((m) => ({
    ...m,
    price: m.price === null ? null : Number(m.price),
    missing: missingInfo({ ...m, price: m.price === null ? null : Number(m.price) }),
    thumb: Array.isArray(m.images) ? ((m.images[0] as { cloudinaryId?: string } | undefined)?.cloudinaryId ?? null) : null,
    views: stats[m.id]?.views ?? 0,
    clicks: stats[m.id]?.clicks ?? 0,
    inquiries: inquiries[m.id] ?? 0,
  }));

  const active = withHealth.filter((m) => m.status === "ACTIVE");
  const drafts = withHealth.filter((m) => m.status === "DRAFT");

  const data: TodayData = {
    totals: {
      week: { ...totals7, inquiries: inquiries7 },
      month: { ...totals30, inquiries: inquiries30 },
    },
    regions: { week: labelRegions(regions7), month: labelRegions(regions30) },
    unread,
    latest: latest.map((i) => ({
      id: i.id,
      name: i.name,
      email: i.email,
      machineId: i.machineId,
      machineName: i.machineName,
      message: i.message,
      read: i.read,
      createdAt: i.createdAt.toISOString(),
    })),
    draftCount: drafts.length,
    noPhotoCount: active.filter((m) => m.missing.includes("photo")).length,
    unknownMakerCount: active.filter((m) => m.missing.includes("maker")).length,
    trackingStarted: Object.keys(stats).length > 0,
    viewsNoInquiries: active
      .filter((m) => m.views >= MIN_VIEWS && m.inquiries === 0)
      .sort((a, b) => b.views - a.views)
      .slice(0, 5)
      .map(pickRow),
    topPerformers: active
      .filter((m) => m.views >= MIN_VIEWS && m.inquiries > 0)
      .sort((a, b) => b.inquiries / b.views - a.inquiries / a.views)
      .slice(0, 4)
      .map(pickRow),
    closestDrafts: drafts
      .sort((a, b) => a.missing.length - b.missing.length || +b.updatedAt - +a.updatedAt)
      .slice(0, 5)
      .map((m) => ({ ...pickRow(m), missing: m.missing.map((k) => MISSING_LABEL[k]) })),
    zeroSearches: zeroSearches.map((s) => ({ query: s.query, n: s.n })),
  };

  return <TodayView data={data} />;
}

function pickRow(m: {
  id: number;
  title: string;
  category: string;
  thumb: string | null;
  views: number;
  clicks: number;
  inquiries: number;
}) {
  return {
    id: m.id,
    title: m.title,
    category: m.category,
    thumb: m.thumb,
    views: m.views,
    clicks: m.clicks,
    inquiries: m.inquiries,
    missing: [] as string[],
  };
}
