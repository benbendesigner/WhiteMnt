"use client";

import { useState } from "react";
import { ChevronRightIcon, SearchIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { groupCount, type CategoryGroup, type InventoryFilters } from "@/lib/inventory-filters";

export type FilterPanelProps = {
  filters: InventoryFilters;
  groups: CategoryGroup[];
  categoryCounts: Record<string, number>;
  categoryTotal: number;
  /** Manufacturers to list, most listings first. */
  manufacturers: { name: string; count: number }[];
  onChange: (next: Partial<InventoryFilters>) => void;
};

const MFG_INITIAL = 8;

/** Category groups with their subcategories. Used by the sidebar and the mobile sheet. */
export function CategoryFilter({
  filters,
  groups,
  categoryCounts,
  categoryTotal,
  onChange,
  onPicked,
}: Omit<FilterPanelProps, "manufacturers"> & { onPicked?: () => void }) {
  const activeGroup =
    filters.group ||
    groups.find((g) => g.categories.some((c) => c.toLowerCase() === filters.category.toLowerCase()))?.slug ||
    "";
  const [open, setOpen] = useState<Set<string>>(new Set(activeGroup ? [activeGroup] : []));

  const toggle = (slug: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });

  const pick = (next: Partial<InventoryFilters>) => {
    onChange(next);
    onPicked?.();
  };

  const allActive = !filters.group && !filters.category;

  return (
    <div className="flex flex-col gap-0.5">
      <FilterButton
        active={allActive}
        label="All equipment"
        count={categoryTotal}
        onClick={() => pick({ group: "", category: "" })}
      />

      {groups.map((g) => {
        const count = groupCount(g, categoryCounts);
        const groupSelected = filters.group === g.slug && !filters.category;
        if (count === 0 && activeGroup !== g.slug) return null;
        const isOpen = open.has(g.slug);
        const subs = g.categories.filter(
          (c) => (categoryCounts[c] ?? 0) > 0 || c.toLowerCase() === filters.category.toLowerCase()
        );

        return (
          <div key={g.slug}>
            <div className="flex items-center">
              <button
                type="button"
                onClick={() => toggle(g.slug)}
                aria-expanded={isOpen}
                aria-label={`${isOpen ? "Hide" : "Show"} ${g.label} subcategories`}
                className="flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <ChevronRightIcon
                  className={cn("size-4 transition-transform", isOpen && "rotate-90")}
                  strokeWidth={2.5}
                />
              </button>
              <FilterButton
                active={groupSelected}
                partial={activeGroup === g.slug && !groupSelected}
                label={g.label}
                count={count}
                className="pl-1.5"
                onClick={() => {
                  setOpen((prev) => new Set(prev).add(g.slug));
                  pick({ group: g.slug, category: "" });
                }}
              />
            </div>

            {isOpen && subs.length > 0 && (
              <div className="mb-1 ml-9 flex flex-col gap-0.5">
                {subs.map((c) => (
                  <FilterButton
                    key={c}
                    size="sm"
                    active={filters.category.toLowerCase() === c.toLowerCase()}
                    label={c}
                    count={categoryCounts[c] ?? 0}
                    onClick={() => pick({ group: g.slug, category: c })}
                  />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Manufacturer list with a type-to-filter box. */
export function ManufacturerFilter({
  filters,
  manufacturers,
  onChange,
  onPicked,
  showAllInitially = false,
}: Pick<FilterPanelProps, "filters" | "manufacturers" | "onChange"> & {
  onPicked?: () => void;
  showAllInitially?: boolean;
}) {
  const [showAll, setShowAll] = useState(showAllInitially || !!filters.manufacturer);
  const [query, setQuery] = useState("");

  const selected = filters.manufacturer.toLowerCase();
  const typed = query.trim().toLowerCase();
  const matching = typed
    ? manufacturers.filter((m) => m.name.toLowerCase().includes(typed))
    : manufacturers;
  const list = typed || showAll ? matching : matching.slice(0, MFG_INITIAL);

  const pick = (name: string) => {
    onChange({ manufacturer: name });
    onPicked?.();
  };

  return (
    <div className="flex flex-col gap-2">
      {manufacturers.length > MFG_INITIAL && (
        <label className="flex h-9 items-center gap-2 rounded-control border border-input bg-card px-3 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30">
          <SearchIcon className="size-3.5 shrink-0 text-muted-foreground" strokeWidth={2} aria-hidden />
          <span className="sr-only">Filter manufacturers</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a manufacturer"
            className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </label>
      )}

      <div className="flex flex-col gap-0.5">
        {!typed && (
          <FilterButton size="sm" active={!selected} label="All manufacturers" onClick={() => pick("")} />
        )}
        {list.map((m) => (
          <FilterButton
            key={m.name}
            size="sm"
            active={selected === m.name.toLowerCase()}
            label={m.name}
            count={m.count}
            onClick={() => pick(m.name)}
          />
        ))}
        {typed && list.length === 0 && (
          <p className="px-3 py-2 text-sm text-muted-foreground">No manufacturers match “{query.trim()}”.</p>
        )}
      </div>

      {!typed && manufacturers.length > MFG_INITIAL && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          className="self-start px-3 text-sm font-semibold text-primary transition-colors hover:text-foreground"
        >
          {showAll ? "Show fewer" : `See all ${manufacturers.length}`}
        </button>
      )}
    </div>
  );
}

export default function FilterSidebar(props: FilterPanelProps) {
  return (
    <div className="flex flex-col gap-7">
      <section aria-labelledby="filter-category">
        <h2 id="filter-category" className="mb-2 border-b border-border pb-2 text-xs font-semibold text-foreground">
          Category
        </h2>
        <CategoryFilter {...props} />
      </section>

      {props.manufacturers.length > 0 && (
        <section aria-labelledby="filter-manufacturer">
          <h2
            id="filter-manufacturer"
            className="mb-2 border-b border-border pb-2 text-xs font-semibold text-foreground"
          >
            Manufacturer
          </h2>
          <ManufacturerFilter {...props} />
        </section>
      )}
    </div>
  );
}

function FilterButton({
  active,
  partial = false,
  label,
  count,
  size = "md",
  className,
  onClick,
}: {
  active: boolean;
  /** A subcategory inside this row is selected. */
  partial?: boolean;
  label: string;
  count?: number;
  size?: "sm" | "md";
  className?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex w-full min-w-0 items-center gap-2 rounded-lg px-3 text-left transition-colors",
        size === "md" ? "py-2 text-sm" : "py-1.5 text-sm",
        active
          ? "bg-foreground font-semibold text-background"
          : cn("text-foreground hover:bg-muted", partial ? "font-semibold" : "font-medium"),
        className
      )}
    >
      <span className="flex-1 truncate">{label}</span>
      {count !== undefined && (
        <span
          className={cn(
            "text-xs font-semibold tabular-nums",
            active ? "text-background/75" : "text-muted-foreground"
          )}
        >
          {count}
        </span>
      )}
    </button>
  );
}
