"use client";

import { useState } from "react";
import { SlidersHorizontalIcon, XIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger, SheetClose } from "@/components/ui/sheet";
import { CategoryFilter, ManufacturerFilter, type FilterPanelProps } from "./FilterSidebar";
import type { InventoryFilters } from "@/lib/inventory-filters";

/**
 * Below lg there is no sidebar: one "Filters" button in the sticky search bar
 * opens a sheet with sort, category and manufacturer together.
 */
export default function MobileFiltersButton({
  resultCount,
  className,
  ...props
}: FilterPanelProps & { resultCount: number; className?: string }) {
  const { filters, onChange } = props;
  const [open, setOpen] = useState(false);

  const active = [filters.category || filters.group, filters.manufacturer].filter(Boolean).length;
  const anything = active > 0 || filters.sort !== "newest";

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        className={cn(
          "flex h-10 shrink-0 items-center gap-2 rounded-control border px-3.5 text-sm font-semibold transition-colors",
          active ? "border-foreground bg-foreground text-background" : "border-input bg-card text-foreground hover:bg-muted",
          className
        )}
      >
        <SlidersHorizontalIcon className="size-4" aria-hidden />
        Filters
        {active > 0 && (
          <span className="min-w-5 rounded-full bg-background px-1.5 text-center text-xs leading-5 font-bold text-foreground">
            {active}
          </span>
        )}
      </SheetTrigger>

      <SheetContent
        side="bottom"
        showCloseButton={false}
        className="flex max-h-[85dvh] flex-col gap-0 rounded-t-2xl px-0 pb-[env(safe-area-inset-bottom)]"
      >
        <SheetHeader className="flex-row items-center justify-between border-b border-border px-4 pb-3">
          <SheetTitle>Filters</SheetTitle>
          {anything && (
            <button
              type="button"
              onClick={() => onChange({ group: "", category: "", manufacturer: "", sort: "newest" })}
              className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
            >
              <XIcon className="size-3.5" /> Reset
            </button>
          )}
        </SheetHeader>

        <div className="flex flex-col gap-6 overflow-y-auto px-4 py-4">
          <section aria-labelledby="m-sort" className="flex flex-col gap-2">
            <h3 id="m-sort" className="text-xs font-semibold text-foreground">Sort</h3>
            <div role="radiogroup" aria-labelledby="m-sort" className="grid grid-cols-2 gap-1 rounded-control border border-border bg-background p-1">
              {(["newest", "oldest"] as InventoryFilters["sort"][]).map((s) => (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={filters.sort === s}
                  onClick={() => onChange({ sort: s })}
                  className={cn(
                    "h-9 rounded-control text-sm font-semibold transition-colors",
                    filters.sort === s ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {s === "newest" ? "Newest first" : "Oldest first"}
                </button>
              ))}
            </div>
          </section>

          <section aria-labelledby="m-cat" className="flex flex-col gap-2">
            <h3 id="m-cat" className="text-xs font-semibold text-foreground">Category</h3>
            <CategoryFilter {...props} />
          </section>

          {props.manufacturers.length > 0 && (
            <section aria-labelledby="m-mfg" className="flex flex-col gap-2">
              <h3 id="m-mfg" className="text-xs font-semibold text-foreground">Manufacturer</h3>
              <ManufacturerFilter {...props} />
            </section>
          )}
        </div>

        <div className="border-t border-border p-4">
          <SheetClose className="h-11 w-full rounded-control bg-primary px-4 text-sm font-semibold text-primary-foreground">
            Show {resultCount} {resultCount === 1 ? "machine" : "machines"}
          </SheetClose>
        </div>
      </SheetContent>
    </Sheet>
  );
}
