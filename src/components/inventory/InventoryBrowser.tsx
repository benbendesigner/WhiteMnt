"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronDownIcon, SearchIcon, XIcon } from "lucide-react";
import MachineCard from "./MachineCard";
import LoadMoreGrid from "./LoadMoreGrid";
import FilterSidebar from "./FilterSidebar";
import MobileFiltersButton from "./MobileFilterBar";
import { track } from "@/lib/track-client";
import { cn } from "@/lib/utils";
import {
  applyFilters,
  filtersToSearch,
  isDefaultView,
  parseFilters,
  type CategoryGroup,
  type InventoryFilters,
  type InventoryItem,
} from "@/lib/inventory-filters";

const PAGE_SIZE = 24;
const FEATURED_COUNT = 3;
const RETURN_KEY = "inventory:return";

/* Sticky offsets. The navbar publishes its height as --nav-h; the toolbar is h-14. */
const TOOLBAR_H = "3.5rem";
const BELOW_TOOLBAR = `calc(var(--nav-h,72px) + ${TOOLBAR_H})`;

/**
 * The whole inventory, filtered in the browser. Every active listing is sent
 * once, so search, filters and sort update instantly without a request, a
 * reload or a scroll back to the top. Filters are mirrored into the URL with
 * replaceState so a filtered view can be shared and comes back on "Back".
 */
export default function InventoryBrowser({
  items,
  groups,
}: {
  items: InventoryItem[];
  groups: CategoryGroup[];
}) {
  const params = useSearchParams();
  const [filters, setFilters] = useState<InventoryFilters>(() => parseFilters(params));
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const resultsRef = useRef<HTMLDivElement>(null);
  const lastWritten = useRef(filtersToSearch(filters));

  // Typing stays responsive; the grid catches up a beat later.
  const shown = useDeferredValue(filters);
  const { results, categoryCounts, manufacturerCounts, categoryTotal } = useMemo(
    () => applyFilters(items, shown, groups),
    [items, shown, groups]
  );

  const defaultView = isDefaultView(shown);
  const featured = useMemo(
    () => (defaultView ? items.filter((m) => m.featured).slice(0, FEATURED_COUNT) : []),
    [defaultView, items]
  );
  const list = useMemo(() => {
    if (!featured.length) return results;
    const ids = new Set(featured.map((m) => m.id));
    return results.filter((m) => !ids.has(m.id));
  }, [results, featured]);

  // Manufacturers with matches, most listings first. The selected one stays so it can be cleared.
  const manufacturers = useMemo(() => {
    const names = Object.entries(manufacturerCounts).map(([name, count]) => ({ name, count }));
    if (filters.manufacturer && !names.some((m) => m.name.toLowerCase() === filters.manufacturer.toLowerCase())) {
      names.push({ name: filters.manufacturer, count: 0 });
    }
    return names.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [manufacturerCounts, filters.manufacturer]);

  /* ---------- URL sync ---------- */

  // Write filters to the URL. Search text waits until typing pauses.
  useEffect(() => {
    const search = filtersToSearch(filters);
    if (search === lastWritten.current) return;
    const t = setTimeout(() => {
      lastWritten.current = search;
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${search}`);
    }, 300);
    return () => clearTimeout(t);
  }, [filters]);

  // Follow the URL when it changes from outside, e.g. a "Browse inventory" link while already here.
  useEffect(() => {
    const search = filtersToSearch(parseFilters(params));
    if (search !== lastWritten.current) {
      lastWritten.current = search;
      setFilters(parseFilters(params));
      setVisibleCount(PAGE_SIZE);
    }
  }, [params]);

  // Searches that find nothing tell the team what people want that isn't
  // listed. Logged once typing has settled, once per query per visit.
  const zeroQuery = results.length === 0 ? shown.q.trim().toLowerCase() : "";
  const loggedQueries = useRef(new Set<string>());
  useEffect(() => {
    if (zeroQuery.length < 2 || loggedQueries.current.has(zeroQuery)) return;
    const t = setTimeout(() => {
      loggedQueries.current.add(zeroQuery);
      track("search_zero", { query: zeroQuery });
    }, 1500);
    return () => clearTimeout(t);
  }, [zeroQuery]);

  /* ---------- Changing filters ---------- */

  const change = (next: Partial<InventoryFilters>) => {
    setFilters((f) => ({ ...f, ...next }));
    setVisibleCount(PAGE_SIZE);
  };

  // When results change while scrolled past their top, bring the top of the
  // results back into view (just under the sticky toolbar) instead of leaving
  // the visitor stranded halfway down a shorter list.
  const resultsKey = filtersToSearch(shown);
  const firstRender = useRef(true);
  useLayoutEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const el = resultsRef.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "start" });
  }, [resultsKey]);

  /* ---------- Keep the visitor's place when they come back from a listing ---------- */

  useEffect(() => {
    let saved: { search: string; visibleCount: number; scrollY: number } | null = null;
    try {
      saved = JSON.parse(sessionStorage.getItem(RETURN_KEY) ?? "null");
      sessionStorage.removeItem(RETURN_KEY);
    } catch {
      return;
    }
    if (!saved || saved.search !== window.location.search) return;
    const { visibleCount: count, scrollY } = saved;
    // Show the same number of cards, then wait for them to render before
    // scrolling back to where the visitor was.
    requestAnimationFrame(() => {
      setVisibleCount(count);
      requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, scrollY)));
    });
  }, []);

  const rememberPlace = (e: React.MouseEvent) => {
    if (!(e.target as HTMLElement).closest('a[href^="/inventory/"]')) return;
    try {
      sessionStorage.setItem(
        RETURN_KEY,
        JSON.stringify({ search: window.location.search, visibleCount, scrollY: window.scrollY })
      );
    } catch {
      /* storage unavailable: nothing to restore later */
    }
  };

  /* ---------- Active filter chips ---------- */

  const groupLabel = groups.find((g) => g.slug === filters.group)?.label;
  const chips = [
    filters.q.trim() && { key: "q", label: `“${filters.q.trim()}”`, clear: { q: "" } },
    filters.category
      ? { key: "category", label: filters.category, clear: { category: "" } }
      : groupLabel && { key: "group", label: groupLabel, clear: { group: "" } },
    filters.manufacturer && { key: "mfg", label: filters.manufacturer, clear: { manufacturer: "" } },
  ].filter(Boolean) as Chip[];

  const clearAll = () => change({ q: "", group: "", category: "", manufacturer: "" });

  const panelProps = {
    filters,
    groups,
    categoryCounts,
    categoryTotal,
    manufacturers,
    onChange: change,
  };

  return (
    <>
      {/* Slim sticky toolbar: search and sort stay in reach while scrolling. */}
      <div className="sticky top-[var(--nav-h,72px)] z-30 border-b border-border bg-background">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-2.5 px-5 sm:px-8">
          <form
            role="search"
            className="min-w-0 flex-1 sm:max-w-xs lg:max-w-sm"
            onSubmit={(e) => {
              e.preventDefault();
              (document.activeElement as HTMLElement | null)?.blur();
            }}
          >
            <label className="flex h-10 items-center gap-2.5 rounded-control border border-input bg-card px-3.5 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30">
              <SearchIcon className="size-4 shrink-0 text-muted-foreground" strokeWidth={2} aria-hidden />
              <span className="sr-only">Search inventory</span>
              <input
                type="text"
                inputMode="search"
                enterKeyHint="search"
                value={filters.q}
                onChange={(e) => change({ q: e.target.value })}
                placeholder="Model, maker or part #"
                className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              />
              {filters.q && (
                <button
                  type="button"
                  onClick={() => change({ q: "" })}
                  aria-label="Clear search"
                  className="-mr-1.5 flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <XIcon className="size-4" />
                </button>
              )}
            </label>
          </form>

          {/* Count and active filters, kept in view while scrolling. */}
          <div className="hidden min-w-0 flex-1 sm:block">
            <ResultSummary
              count={results.length}
              chips={chips.filter((c) => c.key !== "q")}
              onClear={change}
              onClearAll={clearAll}
              showClearAll={chips.length > 1}
              singleLine
            />
          </div>

          <MobileFiltersButton {...panelProps} resultCount={results.length} className="lg:hidden" />

          <label className="relative ml-auto hidden shrink-0 lg:block">
            <span className="sr-only">Sort</span>
            <select
              value={filters.sort}
              onChange={(e) => change({ sort: e.target.value as InventoryFilters["sort"] })}
              className="h-10 cursor-pointer appearance-none rounded-control border border-input bg-card pr-9 pl-3.5 text-sm font-medium text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
            <ChevronDownIcon
              className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
          </label>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-5 py-6 sm:px-8">
        <div className="flex gap-8">
          <aside
            aria-label="Filters"
            className="hidden w-60 shrink-0 self-start overflow-y-auto overscroll-contain pr-1 pb-4 lg:block"
            style={{
              position: "sticky",
              top: `calc(${BELOW_TOOLBAR} + 1.5rem)`,
              maxHeight: `calc(100dvh - ${BELOW_TOOLBAR} - 1.5rem)`,
            }}
          >
            <FilterSidebar {...panelProps} />
          </aside>

          <div
            ref={resultsRef}
            className="min-w-0 flex-1"
            style={{ scrollMarginTop: `calc(${BELOW_TOOLBAR} + 1rem)` }}
            onClickCapture={rememberPlace}
          >
            {/* Phones: the toolbar has no room, so the summary sits above the results. */}
            <div className="mb-5 sm:hidden">
              <ResultSummary count={results.length} chips={chips} onClear={change} onClearAll={clearAll} />
            </div>

            {featured.length > 0 && (
              <section className="mb-10">
                <span className="eyebrow mb-4 block">Featured</span>
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {featured.map((m) => (
                    <MachineCard key={m.id} machine={m} />
                  ))}
                </div>
              </section>
            )}

            {results.length === 0 ? (
              <EmptyState query={filters.q.trim()} hasFilters={chips.length > 0} onClear={clearAll} />
            ) : (
              list.length > 0 && (
                <>
                  {featured.length > 0 && (
                    <p className="mb-4 text-xs font-semibold text-muted-foreground">More equipment</p>
                  )}
                  <LoadMoreGrid
                    machines={list}
                    visibleCount={visibleCount}
                    onShowMore={() => setVisibleCount(list.length)}
                  />
                </>
              )
            )}
          </div>
        </div>
      </div>

    </>
  );
}

type Chip = { key: string; label: string; clear: Partial<InventoryFilters> };

function ResultSummary({
  count,
  chips,
  onClear,
  onClearAll,
  showClearAll = chips.length > 1,
  singleLine = false,
}: {
  count: number;
  chips: Chip[];
  onClear: (c: Partial<InventoryFilters>) => void;
  onClearAll: () => void;
  showClearAll?: boolean;
  singleLine?: boolean;
}) {
  return (
    <div
      aria-live="polite"
      className={cn(
        "flex min-h-8 items-center gap-2",
        singleLine ? "flex-nowrap overflow-x-auto [scrollbar-width:none]" : "flex-wrap"
      )}
    >
      <span className="mr-1 shrink-0 text-sm font-semibold whitespace-nowrap text-foreground">
        {count} {count === 1 ? "machine" : "machines"}
      </span>
      {chips.map((c) => (
        <button
          key={c.key}
          type="button"
          onClick={() => onClear(c.clear)}
          aria-label={`Remove filter ${c.label}`}
          className="flex h-8 max-w-56 shrink-0 items-center gap-1.5 rounded-full border border-border bg-card pr-2 pl-3 text-sm font-medium text-foreground transition-colors hover:border-foreground/40"
        >
          <span className="truncate">{c.label}</span>
          <XIcon className="size-3.5 shrink-0 text-muted-foreground" />
        </button>
      ))}
      {showClearAll && (
        <button
          type="button"
          onClick={onClearAll}
          className="shrink-0 px-1 text-sm font-semibold whitespace-nowrap text-primary hover:text-foreground"
        >
          Clear all
        </button>
      )}
    </div>
  );
}

function EmptyState({ query, hasFilters, onClear }: { query: string; hasFilters: boolean; onClear: () => void }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-xl border border-border bg-card px-6 py-14 text-center">
      <div className="flex flex-col gap-1">
        <p className="text-lg font-semibold text-foreground">
          {query ? `Nothing matches “${query}” right now` : "Nothing matches these filters"}
        </p>
        <p className="max-w-md text-sm text-muted-foreground">
          Our inventory changes often, and not everything we can source is listed. Tell us what you
          need and we’ll look for it.
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2.5">
        <Link
          href="/contact"
          className="rounded-control bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Tell us what you need
        </Link>
        {hasFilters && (
          <button
            type="button"
            onClick={onClear}
            className="rounded-control border border-border bg-background px-5 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
          >
            Clear filters
          </button>
        )}
      </div>
    </div>
  );
}
