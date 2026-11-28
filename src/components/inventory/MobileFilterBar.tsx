"use client";

import { useState } from "react";
import { SlidersHorizontalIcon, XIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger, SheetClose } from "@/components/ui/sheet";
import { CategoryFilter, ManufacturerFilter, type FilterPanelProps } from "./FilterSidebar";

/** Bottom bar with Category and Manufacturer sheets, for screens below lg. */
export default function MobileFilterBar(props: FilterPanelProps) {
  const { filters, groups, onChange } = props;
  const [openSheet, setOpenSheet] = useState<"category" | "manufacturer" | null>(null);
  const close = () => setOpenSheet(null);

  const categoryLabel =
    filters.category || groups.find((g) => g.slug === filters.group)?.label || "All";
  const categoryActive = categoryLabel !== "All";
  const manufacturerActive = !!filters.manufacturer;

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:hidden">
      <div className="flex divide-x divide-border overflow-hidden rounded-xl border border-border">
        <Sheet open={openSheet === "category"} onOpenChange={(o) => setOpenSheet(o ? "category" : null)}>
          <Trigger label="Category" value={categoryLabel} active={categoryActive} />
          <FilterSheet
            title="Category"
            canClear={categoryActive}
            onClear={() => onChange({ group: "", category: "" })}
          >
            <CategoryFilter {...props} onPicked={close} />
          </FilterSheet>
        </Sheet>

        <Sheet open={openSheet === "manufacturer"} onOpenChange={(o) => setOpenSheet(o ? "manufacturer" : null)}>
          <Trigger label="Manufacturer" value={filters.manufacturer || "All"} active={manufacturerActive} />
          <FilterSheet
            title="Manufacturer"
            canClear={manufacturerActive}
            onClear={() => onChange({ manufacturer: "" })}
          >
            <ManufacturerFilter {...props} onPicked={close} showAllInitially />
          </FilterSheet>
        </Sheet>
      </div>
    </div>
  );
}

function Trigger({ label, value, active }: { label: string; value: string; active: boolean }) {
  return (
    <SheetTrigger className="flex min-w-0 flex-1 items-center gap-2 px-4 py-3 text-left transition-colors hover:bg-muted active:bg-muted">
      <SlidersHorizontalIcon className="size-3.5 shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <p className="text-[11px] font-semibold text-muted-foreground">{label}</p>
        <p className={cn("truncate text-sm font-medium leading-tight", active ? "text-primary" : "text-foreground")}>
          {value}
        </p>
      </div>
    </SheetTrigger>
  );
}

function FilterSheet({
  title,
  canClear,
  onClear,
  children,
}: {
  title: string;
  canClear: boolean;
  onClear: () => void;
  children: React.ReactNode;
}) {
  return (
    <SheetContent
      side="bottom"
      showCloseButton={false}
      className="max-h-[80vh] rounded-t-2xl px-0 pb-[env(safe-area-inset-bottom)]"
    >
      <SheetHeader className="border-b border-border px-4 pb-3">
        <div className="flex items-center justify-between">
          <SheetTitle>{title}</SheetTitle>
          {canClear && (
            <button
              type="button"
              onClick={onClear}
              className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
            >
              <XIcon className="size-3.5" /> Clear
            </button>
          )}
        </div>
      </SheetHeader>
      <div className="overflow-y-auto px-4 py-3">{children}</div>
      <div className="border-t border-border p-4">
        <SheetClose className="w-full rounded-control bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground">
          Done
        </SheetClose>
      </div>
    </SheetContent>
  );
}
