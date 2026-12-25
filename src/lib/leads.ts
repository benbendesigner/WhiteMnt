import type { Lead, LeadStatus } from "@/generated/prisma/client";

/** Kinds of shop on the Leads page. `color` is the pin and dot color. */
export const LEAD_KINDS = [
  { key: "harness", label: "Harness shops", color: "#1D6B48", about: "Build wire harnesses, cable assemblies or box builds. The main buyers and sellers of cut, strip and crimp machines." },
  { key: "panel", label: "Panel builders", color: "#B4410F", about: "Build and wire industrial control panels. Many still wire by hand and buy their first automatic cutter used." },
  { key: "ems", label: "Contract electronics", color: "#2B5C8A", about: "Build circuit boards and electronics for other companies, often with cable and harness work alongside." },
  { key: "dist", label: "Wire distributors", color: "#8A5A00", about: "Stock wire and cable. Many cut to length, mark or spool for customers." },
  { key: "inhouse", label: "In-house wiring", color: "#7A3F98", about: "Plants that make HVAC equipment, lighting, appliances or machinery and wire their own products." },
] as const;

export const LEAD_STATUSES: { key: LeadStatus; label: string }[] = [
  { key: "NOT_CONTACTED", label: "Not contacted" },
  { key: "CONTACTED", label: "Contacted" },
  { key: "REPLIED", label: "Replied" },
  { key: "NOT_A_FIT", label: "Not a fit" },
];

/** How sure we are that the shop is real and still running. */
export const CHECK_STATUSES = [
  { key: "open", label: "Confirmed open" },
  { key: "site", label: "Website found" },
  { key: "dir", label: "Directory only" },
  { key: "closed", label: "Closed or moved" },
  { key: "un", label: "Not checked yet" },
] as const;

export const EMPLOYEE_BANDS = ["1-10", "11-50", "51-200", "201-500", "500+", "Unknown"];

export const NOTES_MAX = 4000;

/** What the Leads page needs, with dates as strings so it can cross to the browser. */
export type LeadRow = Omit<Lead, "createdAt" | "checkedOn" | "outreachAt" | "key"> & {
  checkedOn: string | null;
  outreachAt: string | null;
};

export type OutreachChange = { status?: LeadStatus; notes?: string };
export type OutreachStamp = { outreachAt: string; outreachBy: string | null };

export type LatLon = [number, number];

export type Places = { zips: Record<string, LatLon>; towns: Record<string, LatLon> };

const PLACE_STATES = ["MA", "NH", "CT", "RI", "ME", "VT", "NY", "NJ", "PA"];

/** Finds a ZIP ("01608") or town ("Worcester MA", "Worcester") in the Northeast. */
export function findPlace(places: Places, input: string): { at: LatLon; label: string } | null {
  const text = input.trim();
  const zip = text.match(/^\d{5}/)?.[0];
  if (zip) return places.zips[zip] ? { at: places.zips[zip], label: zip } : null;

  const clean = text.toLowerCase().replace(/\./g, "");
  const withState = clean.match(/^(.*?)[,\s]+(me|nh|vt|ma|ri|ct|ny|nj|pa)$/);
  if (withState) {
    const at = places.towns[`${withState[1].trim()}|${withState[2].toUpperCase()}`];
    return at ? { at, label: text } : null;
  }
  for (const s of PLACE_STATES) {
    const at = places.towns[`${clean}|${s}`];
    if (at) return { at, label: `${text}, ${s}` };
  }
  return null;
}

/** Straight-line miles between two points. */
export function milesBetween(a: LatLon, b: LatLon): number {
  const rad = (x: number) => (x * Math.PI) / 180;
  const h =
    Math.sin(rad(b[0] - a[0]) / 2) ** 2 +
    Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2;
  return 7917.5 * Math.asin(Math.sqrt(h));
}
