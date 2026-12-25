import type { Lead, LeadStatus } from "@/generated/prisma/client";
import { CHECK_STATUSES, EMPLOYEE_BANDS, LEAD_KINDS, LEAD_STATUSES, NOTES_MAX, findPlace, type Places } from "./leads";

/** Export and import share these columns, so a downloaded file can be edited and loaded back. */
const COLUMNS = [
  "id", "kind", "name", "city", "state", "type", "makes", "employees", "employees_source",
  "industries", "industries_source", "certifications", "equipment", "growth_signs",
  "check_status", "check_note", "checked_on", "site_read", "source", "lat", "lon",
  "outreach_status", "outreach_notes",
] as const;

type Column = (typeof COLUMNS)[number];
export type LeadInput = Omit<Lead, "id" | "createdAt" | "outreachAt" | "outreachBy">;

const cell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// "11-50" turns into a date when a CSV is opened in Excel, so it's written "11 to 50".
const bandOut = (b: string) => b.replace(/^(\d+)-(\d+)$/, "$1 to $2");
const bandIn = (b: string) => {
  const s = b.trim().replace(/\s*(?:to|–|-)\s*/i, "-");
  return EMPLOYEE_BANDS.includes(s) ? s : "Unknown";
};

export function leadsToCsv(leads: LeadInput[]): string {
  const rows = leads.map((l) => {
    const r: Record<Column, unknown> = {
      id: l.key,
      kind: LEAD_KINDS.find((k) => k.key === l.kind)?.label ?? l.kind,
      name: l.name,
      city: l.city,
      state: l.state,
      type: l.type,
      makes: l.makes,
      employees: bandOut(l.employees),
      employees_source: l.employeesSource,
      industries: l.industries.join("; "),
      industries_source: l.industriesSource,
      certifications: l.certifications.join("; "),
      equipment: l.equipment,
      growth_signs: l.growthSigns,
      check_status: CHECK_STATUSES.find((c) => c.key === l.checkStatus)?.label ?? "",
      check_note: l.checkNote,
      checked_on: l.checkedOn?.toISOString().slice(0, 10),
      site_read: l.siteRead,
      source: l.source,
      lat: l.lat,
      lon: l.lon,
      outreach_status: LEAD_STATUSES.find((s) => s.key === l.status)?.label,
      outreach_notes: l.notes,
    };
    return COLUMNS.map((c) => cell(r[c])).join(",");
  });
  return [COLUMNS.join(","), ...rows].join("\n");
}

/** Splits CSV text into rows, honoring quoted commas, quotes and line breaks. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field === "") quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((f) => f.trim()));
}

const byLabel = <T extends { key: string; label: string }>(list: readonly T[], v: string) => {
  const s = v.trim().toLowerCase();
  return list.find((x) => x.label.toLowerCase() === s || x.key.toLowerCase() === s)?.key as T["key"] | undefined;
};
const list = (v: string) => v.split(";").map((s) => s.trim()).filter(Boolean);
const coord = (v: string, max: number) => {
  const n = Number(v);
  return v.trim() && Number.isFinite(n) && Math.abs(n) <= max ? n : null;
};

export function csvToLeads(
  text: string,
  places: Places
): { leads: LeadInput[]; skipped: string[]; error?: string } {
  const [head, ...body] = parseCsv(text);
  const cols = (head ?? []).map((h) => h.trim().toLowerCase());
  const missing = ["kind", "name", "city", "state"].filter((c) => !cols.includes(c));
  if (missing.length) {
    return { leads: [], skipped: [], error: `This file is missing these columns: ${missing.join(", ")}.` };
  }

  const leads = new Map<string, LeadInput>();
  const skipped: string[] = [];
  body.forEach((r, i) => {
    const get = (c: Column) => (r[cols.indexOf(c)] ?? "").trim();
    const name = get("name");
    const city = get("city");
    const state = get("state").toUpperCase();
    const kind = byLabel(LEAD_KINDS, get("kind"));
    if (!name || !city || !/^[A-Z]{2}$/.test(state) || !kind) {
      skipped.push(`Row ${i + 2}${name ? ` (${name})` : ""}`);
      return;
    }
    const key = get("id") || `${name}-${city}-${state}`.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    if (leads.has(key)) {
      skipped.push(`Row ${i + 2} (${name}, repeated id)`);
      return;
    }
    let lat = coord(get("lat"), 90);
    let lon = coord(get("lon"), 180);
    if (lat === null || lon === null) [lat, lon] = findPlace(places, `${city} ${state}`)?.at ?? [null, null];

    const checked = get("checked_on") ? new Date(get("checked_on")) : null;
    leads.set(key, {
      key, kind, name, city, state, lat, lon,
      type: get("type"),
      makes: get("makes"),
      employees: bandIn(get("employees")),
      employeesSource: get("employees_source"),
      industries: list(get("industries")),
      industriesSource: get("industries_source"),
      certifications: list(get("certifications")),
      equipment: get("equipment"),
      growthSigns: get("growth_signs"),
      checkStatus: byLabel(CHECK_STATUSES, get("check_status")) ?? "un",
      checkNote: get("check_note"),
      checkedOn: checked && !Number.isNaN(+checked) ? new Date(checked.toISOString().slice(0, 10)) : null,
      siteRead: [1, 2].includes(Number(get("site_read"))) ? Number(get("site_read")) : 0,
      source: get("source"),
      status: (byLabel(LEAD_STATUSES, get("outreach_status")) ?? "NOT_CONTACTED") as LeadStatus,
      notes: get("outreach_notes").slice(0, NOTES_MAX),
    });
  });
  return { leads: [...leads.values()], skipped };
}
