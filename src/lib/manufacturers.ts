/**
 * Manufacturer name cleanup.
 *
 * Listings were imported with several spellings of the same company
 * (AMP, TE, TE Connectivity/AMP, Tyco/TE ...), which splits the public
 * manufacturer filter. Every manufacturer value is run through
 * `normalizeManufacturer()` on save, and scripts/normalize-manufacturers.ts
 * uses the same map to clean up existing rows.
 *
 * To merge another spelling, add it to MANUFACTURER_ALIASES (key = any
 * spelling, value = the one name that should show on the site).
 */

export const TE_CONNECTIVITY = "TE Connectivity (AMP)";

export const MANUFACTURER_ALIASES: Record<string, string> = {
  // TE Connectivity bought AMP (via Tyco). Buyers search for all three names.
  "amp": TE_CONNECTIVITY,
  "amp/tyco": TE_CONNECTIVITY,
  "tyco": TE_CONNECTIVITY,
  "tyco/te": TE_CONNECTIVITY,
  "tyco/amp": TE_CONNECTIVITY,
  "te": TE_CONNECTIVITY,
  "te connectivity": TE_CONNECTIVITY,
  "te connectivity/amp": TE_CONNECTIVITY,
  "te connectivity (amp)": TE_CONNECTIVITY,
  "te/amp": TE_CONNECTIVITY,
  "amp/te": TE_CONNECTIVITY,
};

/** Single names that all mean TE. Any slash combo of these (AMP/Tyco/TE) maps to TE too. */
const TE_PARTS = new Set(["amp", "tyco", "te", "te connectivity"]);

/** Names that should be fixed by hand rather than merged automatically. */
export const NEEDS_REVIEW = new Set(["unknown", "n/a", "na", "none", "custom", "-"]);

function collapse(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").replace(/\s*\/\s*/g, "/");
}

function aliasKey(raw: string): string {
  return collapse(raw).toLowerCase();
}

/** Looks up the alias map, including any slash combination of TE names. */
export function manufacturerAlias(raw: string): string | undefined {
  const key = aliasKey(raw);
  if (MANUFACTURER_ALIASES[key]) return MANUFACTURER_ALIASES[key];
  const parts = key.split("/").filter(Boolean);
  if (parts.length > 1 && parts.every((p) => TE_PARTS.has(p))) return TE_CONNECTIVITY;
  return undefined;
}

/** Loose key used to spot near-duplicates: "Pana-Vise" ~ "panavise". */
export function manufacturerKey(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Returns the display name to store for a manufacturer.
 * Known aliases map to their canonical name; if `known` is given, a
 * value that matches an existing name ignoring case/spacing/punctuation
 * reuses that existing spelling.
 */
export function normalizeManufacturer(raw: string, known: string[] = []): string {
  const cleaned = collapse(raw);
  if (!cleaned) return cleaned;
  const alias = manufacturerAlias(cleaned);
  if (alias) return alias;
  const key = manufacturerKey(cleaned);
  const match = known.find((k) => manufacturerKey(k) === key);
  return match ?? cleaned;
}

/** Normalized, de-duplicated, alphabetical list for pick lists. */
export function dedupeManufacturers(names: string[]): string[] {
  const byKey = new Map<string, string>();
  for (const n of names) {
    const norm = normalizeManufacturer(n);
    if (!norm) continue;
    const key = manufacturerKey(norm);
    if (!byKey.has(key)) byKey.set(key, norm);
  }
  return [...byKey.values()].sort((a, b) => a.localeCompare(b));
}

function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

/** Existing names that look like the typed one (for "did you mean" hints). */
export function similarManufacturers(input: string, existing: string[], limit = 3): string[] {
  const key = manufacturerKey(input);
  if (key.length < 2) return [];
  const alias = manufacturerAlias(input);
  const scored = existing
    .map((name) => {
      const k = manufacturerKey(name);
      let score = Infinity;
      if (alias && name === alias) score = 0;
      else if (k === key) score = 0;
      else if (k.startsWith(key) || key.startsWith(k)) score = 1;
      else if (key.length >= 4 && (k.includes(key) || key.includes(k))) score = 2;
      else {
        const d = editDistance(k, key);
        if (d <= (key.length > 6 ? 2 : 1)) score = 2 + d;
      }
      return { name, score };
    })
    .filter((s) => s.score !== Infinity)
    .sort((a, b) => a.score - b.score || a.name.localeCompare(b.name));
  return scored.slice(0, limit).map((s) => s.name);
}
