"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useCallback, useTransition, useState } from "react";
import { InputBase } from "@/components/ui/Input";
import { NativeSelect } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { ChevronRightIcon, XIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  categories: string[];
  manufacturers: string[];
  categoryCounts: Record<string, number>;
  manufacturerCounts: Record<string, number>;
  total: number;
  showSearch?: boolean;
}

const CATEGORY_GROUPS = [
  {
    label: "Crimping",
    categories: ["Crimp Tools", "Applicators", "Crimping Presses", "Crimp Tool Accessories"],
  },
  {
    label: "Hand Tools",
    categories: ["Hand Tools", "Insertion & Removal Tools", "Screwdrivers", "Assembly & Harnessing Tools"],
  },
  {
    label: "Wire Processing & Spooling",
    categories: ["Wire Processing", "Spooling Equipment"],
  },
  {
    label: "Test & Measurement",
    categories: ["Test Equipment", "Measuring Equipment", "Fiber Optic Equipment"],
  },
  {
    label: "Heat & Soldering",
    categories: ["Heat Tools", "Heat tools", "Soldering Equipment", "Ovens"],
  },
  {
    label: "Shop & Other",
    categories: [
      "Connectors & Terminals",
      "Shop Equipment",
      "Label Printers",
      "Industrial Equipment",
      "Power Supplies",
    ],
  },
];

function groupTotal(group: (typeof CATEGORY_GROUPS)[0], counts: Record<string, number>) {
  return group.categories.reduce((sum, cat) => sum + (counts[cat] ?? 0), 0);
}

function findGroupForCategory(cat: string) {
  return CATEGORY_GROUPS.find((g) => g.categories.includes(cat))?.label ?? null;
}

export default function SearchAndFilter({
  categories,
  manufacturers,
  categoryCounts,
  manufacturerCounts,
  total,
  showSearch = true,
}: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [, startTransition] = useTransition();

  const q = params.get("q") ?? "";
  const category = params.get("category") ?? "";
  const manufacturer = params.get("manufacturer") ?? "";
  const sort = params.get("sort") ?? "newest";
  const hasFilters = q || category || manufacturer;

  const MFG_INITIAL = 8;
  const [showAllMfg, setShowAllMfg] = useState(!!manufacturer);

  // Auto-open the group that contains the current filter
  const autoOpen = category ? findGroupForCategory(category) : null;
  const [openGroups, setOpenGroups] = useState<Set<string>>(
    autoOpen ? new Set([autoOpen]) : new Set()
  );

  const update = useCallback(
    (key: string, value: string) => {
      const next = new URLSearchParams(params.toString());
      if (value) next.set(key, value);
      else next.delete(key);
      next.delete("page");
      startTransition(() => router.push(`${pathname}?${next.toString()}`));
    },
    [params, pathname, router]
  );

  function toggleGroup(label: string) {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  }

  return (
    <div className="space-y-6">
      {showSearch && (
        <div>
          <InputBase
            type="search"
            placeholder="Search machines..."
            defaultValue={q}
            onChange={(e) => update("q", (e.target as HTMLInputElement).value)}
          />
          <p className="mt-1.5 text-xs text-muted-foreground">
            {total} machine{total !== 1 ? "s" : ""} found
          </p>
        </div>
      )}

      <NativeSelect
        label="Sort"
        value={sort}
        onChange={(e) => update("sort", e.target.value)}
      >
        <option value="newest">Newest First</option>
        <option value="oldest">Oldest First</option>
        <option value="price_asc">Price: Low to High</option>
        <option value="price_desc">Price: High to Low</option>
      </NativeSelect>

      {/* Category accordion */}
      <div>
        <p className="mb-2 border-b border-border pb-2 text-xs font-semibold text-foreground">
          Category
        </p>

        {/* All equipment */}
        <button
          type="button"
          onClick={() => update("category", "")}
          className={cn(
            "flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors",
            !category
              ? "bg-foreground text-background"
              : "text-foreground hover:bg-muted"
          )}
        >
          <span>All equipment</span>
          <span className={cn("text-xs font-semibold", !category ? "text-background/70" : "text-muted-foreground")}>
            {total}
          </span>
        </button>

        {/* Groups */}
        {CATEGORY_GROUPS.map((group) => {
          const count = groupTotal(group, categoryCounts);
          if (count === 0) return null;

          const isOpen = openGroups.has(group.label);
          const groupActive = group.categories.includes(category);

          return (
            <div key={group.label}>
              <button
                type="button"
                onClick={() => toggleGroup(group.label)}
                aria-expanded={isOpen}
                className={cn(
                  "flex w-full items-center gap-2 px-3 py-2.5 text-sm transition-colors",
                  groupActive ? "font-semibold text-foreground" : "font-medium text-foreground hover:bg-muted rounded-lg"
                )}
              >
                <ChevronRightIcon
                  className={cn("size-3.5 shrink-0 transition-transform", isOpen && "rotate-90")}
                  strokeWidth={2.5}
                />
                <span className="flex-1 text-left">{group.label}</span>
                <span className="text-xs font-semibold text-muted-foreground">{count}</span>
              </button>

              {isOpen && (
                <div className="mb-1">
                  {group.categories.map((cat) => {
                    const catCount = categoryCounts[cat] ?? 0;
                    if (!categories.includes(cat) && catCount === 0) return null;
                    const checked = category === cat;
                    return (
                      <label
                        key={cat}
                        className={cn(
                          "flex cursor-pointer items-center gap-2.5 py-2 pl-8 pr-3 text-sm transition-colors",
                          catCount === 0 ? "pointer-events-none opacity-30" : "hover:text-foreground"
                        )}
                      >
                        <input
                          type="radio"
                          name="category"
                          value={cat}
                          checked={checked}
                          onChange={() => update("category", cat)}
                          className="size-3.5 accent-primary cursor-pointer"
                        />
                        <span className={cn("flex-1", checked ? "font-medium text-foreground" : "text-muted-foreground")}>
                          {cat}
                        </span>
                        <span className="text-xs tabular-nums text-muted-foreground/60">{catCount}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Manufacturer */}
      {manufacturers.length > 0 && (
        <div>
          <p className="mb-2 border-b border-border pb-2 text-xs font-semibold text-foreground">
            Manufacturer
          </p>
          <div className="space-y-1.5">
            <RadioOption
              name="manufacturer"
              value=""
              checked={!manufacturer}
              onChange={() => update("manufacturer", "")}
              label="All Manufacturers"
            />
            {(showAllMfg ? manufacturers : manufacturers.slice(0, MFG_INITIAL)).map((m) => {
              const count = manufacturerCounts[m] ?? 0;
              const dimmed = !!category && count === 0;
              return (
                <RadioOption
                  key={m}
                  name="manufacturer"
                  value={m}
                  checked={manufacturer === m}
                  onChange={() => update("manufacturer", m)}
                  label={m}
                  count={count}
                  dimmed={dimmed}
                />
              );
            })}
            {manufacturers.length > MFG_INITIAL && (
              <button
                type="button"
                onClick={() => setShowAllMfg((v) => !v)}
                className="pt-1 text-sm font-semibold text-primary transition-colors hover:text-foreground"
              >
                {showAllMfg
                  ? "Show less"
                  : `+ See all ${manufacturers.length}`}
              </button>
            )}
          </div>
        </div>
      )}

      {hasFilters && (
        <Button
          variant="ghost"
          size="sm"
          className="w-full text-muted-foreground"
          onClick={() => router.push(pathname)}
        >
          <XIcon className="mr-1 size-3.5" />
          Clear all filters
        </Button>
      )}
    </div>
  );
}

function RadioOption({
  name,
  value,
  checked,
  onChange,
  label,
  count,
  dimmed = false,
}: {
  name: string;
  value: string;
  checked: boolean;
  onChange: () => void;
  label: string;
  count?: number;
  dimmed?: boolean;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-center gap-2 text-sm transition-opacity",
        dimmed && "pointer-events-none opacity-30"
      )}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onChange}
        className="size-3.5 accent-primary cursor-pointer"
      />
      <span
        className={cn(
          "flex-1 transition-colors",
          checked ? "font-medium text-foreground" : "text-muted-foreground"
        )}
      >
        {label}
      </span>
      {count !== undefined && (
        <span className="text-xs tabular-nums text-muted-foreground/60">{count}</span>
      )}
    </label>
  );
}
