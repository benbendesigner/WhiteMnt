import { prisma } from "@/lib/prisma";
import ListingsTable from "@/components/admin/ListingsTable";
import { Button } from "@/components/ui/Button";
import { DownloadIcon } from "lucide-react";
import { serializeMachine } from "@/types";
import { getListingStats } from "@/lib/tracking";
import { MISSING_LABEL, type MissingKey } from "@/lib/listing-health";

const TABS = { active: "ACTIVE", draft: "DRAFT", pending: "PENDING", sold: "SOLD", all: "ALL" } as const;

export const metadata = { title: "Listings" };

export default async function AdminListingsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const sp = await searchParams;
  const tab = TABS[String(sp.tab ?? "active") as keyof typeof TABS] ?? "ACTIVE";
  const missingParam = String(sp.missing ?? "");
  const missing = missingParam === "any" || missingParam in MISSING_LABEL ? (missingParam as MissingKey | "any") : "";

  const [machines, inquiryGroups, stats] = await Promise.all([
    prisma.machine.findMany({ orderBy: { dateListed: "desc" } }),
    prisma.contactInquiry.groupBy({ by: ["machineId"], _count: { _all: true } }),
    getListingStats(),
  ]);

  const inquiryMap: Record<number, number> = {};
  for (const g of inquiryGroups) {
    if (g.machineId !== null) inquiryMap[g.machineId] = g._count._all;
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-[32px] font-bold tracking-[-0.035em] text-foreground">Listings</h1>
        <Button size="sm" variant="outline" render={<a href="/api/admin/export/listings" />}>
          <DownloadIcon className="mr-1 size-4" />
          Export CSV
        </Button>
      </div>
      <ListingsTable machines={machines.map(serializeMachine)} inquiryMap={inquiryMap} stats={stats} initialTab={tab} initialMissing={missing} />
    </div>
  );
}
