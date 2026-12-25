import type { ClosingBusiness } from "@/generated/prisma/client";
import { parseCsv } from "./leads-csv";

/** One row of the auction sheet. Text is kept as the sheet shows it. */
export type ClosingMachine = {
  lot: string;
  machine: string;
  model: string;
  year: string;
  bid: string;
  maxBid: string;
  score: string;
  label: string;
  resale: string;
  link: string;
};

export type ClosingInput = Pick<ClosingBusiness, "key" | "name" | "auctioneer" | "location" | "closes" | "closesOn"> & {
  machines: ClosingMachine[];
};

export type ClosingRow = Omit<ClosingBusiness, "key" | "machines" | "closesOn" | "importedAt" | "outreachAt"> & {
  machines: ClosingMachine[];
  closesOn: string | null;
  importedAt: string;
  outreachAt: string | null;
};

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** The date in text like "Jan 20, 2027, 9 AM ET". Null when there's no full date. */
function dateIn(text: string): Date | null {
  const m = text.match(/\b([A-Za-z]{3})[a-z]*\.? (\d{1,2}), (\d{4})/);
  const month = m ? MONTHS.indexOf(m[1].toLowerCase()) : -1;
  return m && month >= 0 ? new Date(Date.UTC(+m[3], month, +m[2])) : null;
}

/** "DeCosmo – WIREFAB (Worcester MA)" is auctioneer DeCosmo, business WIREFAB. */
function splitSeller(seller: string) {
  const [first, ...rest] = seller.split(/\s+[–—-]\s+/);
  if (!rest.length) return { auctioneer: "", name: seller };
  return { auctioneer: first, name: rest.join(" – ").replace(/\s*\([^)]*\)\s*$/, "") };
}

export function csvToClosing(text: string): { businesses: ClosingInput[]; error?: string } {
  const [head, ...body] = parseCsv(text);
  const cols = (head ?? []).map((h) => h.trim().toLowerCase());
  // Matched by how the heading starts: "Max bid at 20% margin" changes with the target.
  const col = (start: string) => cols.findIndex((c) => c.startsWith(start));
  const missing = ["Seller", "Machine", "Location", "Closes"].filter((c) => col(c.toLowerCase()) < 0);
  if (missing.length) {
    return {
      businesses: [],
      error: `This doesn't look like the auction sheet's Machines tab. Missing columns: ${missing.join(", ")}.`,
    };
  }

  const at = {
    seller: col("seller"), lot: col("lot"), machine: cols.indexOf("machine"), model: col("make"), year: col("year"),
    location: col("location"), closes: col("closes"), bid: col("current bid"), maxBid: col("max bid"),
    score: col("confidence score"), label: cols.indexOf("label"), resale: col("expected resale"),
    link: col("auction link"),
  };

  const businesses = new Map<string, ClosingInput>();
  for (const r of body) {
    const get = (k: keyof typeof at) => (r[at[k]] ?? "").trim();
    const key = get("seller");
    // The sheet ends with note rows, which have no machine.
    if (!key || !get("machine")) continue;
    let b = businesses.get(key);
    if (!b) {
      b = { key, ...splitSeller(key), location: get("location"), closes: get("closes"), closesOn: dateIn(get("closes")), machines: [] };
      businesses.set(key, b);
    }
    b.machines.push({
      lot: get("lot"), machine: get("machine"), model: get("model"), year: get("year"), bid: get("bid"),
      maxBid: get("maxBid"), score: get("score"), label: get("label"), resale: get("resale"),
      link: /^https?:\/\//i.test(get("link")) ? get("link") : "",
    });
  }
  if (!businesses.size) return { businesses: [], error: "No machines were found in that file." };
  return { businesses: [...businesses.values()] };
}

/** Whether the sale is over: marked closed in the sheet, or its date has passed. */
export function saleIsOver(b: Pick<ClosingRow, "closes" | "closesOn">, today: string) {
  return /^closed/i.test(b.closes) || (b.closesOn !== null && b.closesOn < today);
}
