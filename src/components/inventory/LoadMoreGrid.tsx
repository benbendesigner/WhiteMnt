"use client";

import MachineCard from "./MachineCard";
import type { MachineCardData } from "@/types";

export default function LoadMoreGrid({
  machines,
  visibleCount,
  onShowMore,
}: {
  machines: MachineCardData[];
  visibleCount: number;
  onShowMore: () => void;
}) {
  const visible = machines.slice(0, visibleCount);
  const remaining = machines.length - visible.length;

  return (
    <div className="space-y-8">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((m) => (
          <MachineCard key={m.id} machine={m} />
        ))}
      </div>

      {remaining > 0 && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={onShowMore}
            className="rounded-control border border-border bg-card px-6 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
          >
            See {remaining} more {remaining === 1 ? "item" : "items"}
          </button>
        </div>
      )}
    </div>
  );
}
