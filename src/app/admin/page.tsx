import { prisma } from "@/lib/prisma";
import ListingsTable from "@/components/admin/ListingsTable";
import { Button } from "@/components/ui/Button";
import { DownloadIcon } from "lucide-react";
import { serializeMachine } from "@/types";

export default async function AdminDashboard() {
  const [machines, inquiryGroups] = await Promise.all([
    prisma.machine.findMany({ orderBy: { dateListed: "desc" } }),
    prisma.contactInquiry.groupBy({ by: ["machineId"], _count: { _all: true } }),
  ]);

  const inquiryMap: Record<number, number> = {};
  for (const g of inquiryGroups) {
    if (g.machineId !== null) inquiryMap[g.machineId] = g._count._all;
  }

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold tracking-tight text-foreground">Listings</h1>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" render={<a href="/api/admin/export/listings" />}>
            <DownloadIcon className="mr-1 size-4" />
            Export CSV
          </Button>
        </div>
      </div>

      <div className="mt-5">
        <ListingsTable machines={machines.map(serializeMachine)} inquiryMap={inquiryMap} />
      </div>
    </div>
  );
}
