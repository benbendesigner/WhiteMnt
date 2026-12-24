import type { MachineCardData } from "@/types";

/** A listing as the inventory page needs it: card data plus the model, for search. */
export type InventoryItem = MachineCardData & { model: string | null; featured: boolean };

export type InventorySort = "newest" | "oldest";

export type InventoryFilters = {
  q: string;
  /** Slug of a category group, e.g. "crimping". Ignored when `category` is set. */
  group: string;
  category: string;
  manufacturer: string;
  sort: InventorySort;
};

export type CategoryGroup = { label: string; slug: string; categories: string[] };

const GROUPS: Omit<CategoryGroup, "slug">[] = [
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
    categories: ["Heat Tools", "Soldering Equipment", "Ovens"],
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

/** Every category name the inventory filter groups, so new entries land in a filter. */
export const FILTER_CATEGORIES: string[] = GROUPS.flatMap((g) => g.categories);

const slugify = (s: string) =>
  s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const norm = (s: string) => s.trim().toLowerCase();

/**
 * The category groups for the categories that actually exist. Matching is
 * case-insensitive ("Heat tools" lands in Heat & Soldering), and any category
 * not mapped to a group goes into Shop & Other so nothing is unreachable.
 */
export function buildCategoryGroups(existing: string[]): CategoryGroup[] {
  const placed = new Set<string>();
  const groups = GROUPS.map((g) => {
    const wanted = new Set(g.categories.map(norm));
    const categories = existing.filter((c) => wanted.has(norm(c)));
    categories.forEach((c) => placed.add(c));
    return { label: g.label, slug: slugify(g.label), categories };
  });
  const leftovers = existing.filter((c) => !placed.has(c));
  if (leftovers.length) groups[groups.length - 1].categories.push(...leftovers);
  return groups.filter((g) => g.categories.length > 0);
}

export function parseFilters(params: URLSearchParams | Record<string, string | undefined>): InventoryFilters {
  const get = (k: string) =>
    (params instanceof URLSearchParams ? params.get(k) : params[k]) ?? "";
  return {
    q: get("q"),
    group: get("group"),
    category: get("category"),
    manufacturer: get("manufacturer"),
    sort: get("sort") === "oldest" ? "oldest" : "newest",
  };
}

export function filtersToSearch(f: InventoryFilters): string {
  const p = new URLSearchParams();
  if (f.q.trim()) p.set("q", f.q.trim());
  if (f.category) p.set("category", f.category);
  else if (f.group) p.set("group", f.group);
  if (f.manufacturer) p.set("manufacturer", f.manufacturer);
  if (f.sort !== "newest") p.set("sort", f.sort);
  const s = p.toString();
  return s ? `?${s}` : "";
}

export function isDefaultView(f: InventoryFilters) {
  return !f.q.trim() && !f.group && !f.category && !f.manufacturer && f.sort === "newest";
}

function matchesSearch(m: InventoryItem, q: string) {
  const terms = norm(q).split(/\s+/).filter(Boolean);
  if (!terms.length) return true;
  const hay = [m.title, m.model, m.manufacturer, m.category, m.serialNumber]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return terms.every((t) => hay.includes(t));
}

function matchesCategory(m: InventoryItem, f: InventoryFilters, groups: CategoryGroup[]) {
  if (f.category) return norm(m.category) === norm(f.category);
  if (f.group) {
    const g = groups.find((x) => x.slug === f.group);
    return g ? g.categories.some((c) => norm(c) === norm(m.category)) : true;
  }
  return true;
}

const matchesManufacturer = (m: InventoryItem, f: InventoryFilters) =>
  !f.manufacturer || norm(m.manufacturer) === norm(f.manufacturer);

const countBy = (items: InventoryItem[], key: (m: InventoryItem) => string) => {
  const out: Record<string, number> = {};
  for (const m of items) out[key(m)] = (out[key(m)] ?? 0) + 1;
  return out;
};

/**
 * Apply the filters and work out the counts for the sidebar. Each facet's
 * counts respect every other filter but not its own, so picking a manufacturer
 * still shows how many of theirs are in each category.
 */
export function applyFilters(items: InventoryItem[], f: InventoryFilters, groups: CategoryGroup[]) {
  const searched = items.filter((m) => matchesSearch(m, f.q));

  const results = searched
    .filter((m) => matchesCategory(m, f, groups) && matchesManufacturer(m, f))
    .sort((a, b) => {
      const d = new Date(b.dateListed).getTime() - new Date(a.dateListed).getTime();
      return f.sort === "oldest" ? -d : d;
    });

  const categoryCounts = countBy(searched.filter((m) => matchesManufacturer(m, f)), (m) => m.category);
  const manufacturerCounts = countBy(
    searched.filter((m) => matchesCategory(m, f, groups)),
    (m) => m.manufacturer
  );
  const categoryTotal = Object.values(categoryCounts).reduce((a, b) => a + b, 0);

  return { results, categoryCounts, manufacturerCounts, categoryTotal };
}

export const groupCount = (g: CategoryGroup, counts: Record<string, number>) =>
  g.categories.reduce((sum, c) => sum + (counts[c] ?? 0), 0);
