"use client";

import { useMemo, useState } from "react";
import { ChevronDownIcon, SearchIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { updateLeadOutreach } from "@/actions/leads";
import LeadSheet from "@/components/admin/LeadSheet";
import LeadsMap from "@/components/admin/LeadsMap";
import LeadStatusSelect from "@/components/admin/LeadStatusSelect";
import type { LeadStatus } from "@/generated/prisma/client";
import {
  CHECK_STATUSES,
  EMPLOYEE_BANDS,
  LEAD_KINDS,
  LEAD_STATUSES,
  findPlace,
  milesBetween,
  type LatLon,
  type LeadRow,
  type Places,
} from "@/lib/leads";
import { cn } from "@/lib/utils";

const PAGE = 50;
const NO_FILTERS = { state: "", type: "", employees: "", industry: "", cert: "", check: "", status: "" };
type Filters = typeof NO_FILTERS;
type Edit = Partial<Pick<LeadRow, "status" | "notes" | "outreachAt" | "outreachBy">>;

const COLOR: Record<string, string> = Object.fromEntries(LEAD_KINDS.map((k) => [k.key, k.color]));

export default function LeadsBrowser({ leads: saved }: { leads: LeadRow[] }) {
  const [kind, setKind] = useState("");
  const [q, setQ] = useState("");
  const [f, setF] = useState<Filters>(NO_FILTERS);
  const [shown, setShown] = useState(PAGE);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [near, setNear] = useState("");
  const [origin, setOrigin] = useState<{ at: LatLon; label: string } | null>(null);
  const [nearError, setNearError] = useState("");
  // Changes made on this page, shown right away on top of the saved leads.
  const [edits, setEdits] = useState<Record<number, Edit>>({});

  const leads = useMemo(() => saved.map((l) => (edits[l.id] ? { ...l, ...edits[l.id] } : l)), [saved, edits]);
  const inKind = useMemo(() => leads.filter((l) => !kind || l.kind === kind), [leads, kind]);

  const options = useMemo(() => {
    const uniq = (values: string[]) => [...new Set(values.filter(Boolean))].sort();
    return {
      states: uniq(inKind.map((l) => l.state)),
      types: uniq(inKind.map((l) => l.type)),
      industries: uniq(inKind.flatMap((l) => l.industries)),
      certs: uniq(inKind.flatMap((l) => l.certifications)),
    };
  }, [inKind]);

  const miles = useMemo(() => {
    const m = new Map<number, number>();
    if (origin) for (const l of saved) if (l.lat !== null && l.lon !== null) m.set(l.id, milesBetween(origin.at, [l.lat, l.lon]));
    return m;
  }, [saved, origin]);

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = inKind.filter(
      (l) =>
        (!f.state || l.state === f.state) &&
        (!f.type || l.type === f.type) &&
        (!f.employees || l.employees === f.employees) &&
        (!f.industry || l.industries.includes(f.industry)) &&
        (!f.cert || l.certifications.includes(f.cert)) &&
        (!f.check || l.checkStatus === f.check) &&
        (!f.status || l.status === f.status) &&
        (!term || `${l.name} ${l.city} ${l.state} ${l.makes} ${l.equipment} ${l.notes}`.toLowerCase().includes(term))
    );
    return origin ? list.sort((a, b) => (miles.get(a.id) ?? Infinity) - (miles.get(b.id) ?? Infinity)) : list;
  }, [inKind, f, q, origin, miles]);

  const visible = rows.slice(0, shown);
  const selected = leads.find((l) => l.id === selectedId) ?? null;
  const filtersOn = !!q || Object.values(f).some(Boolean);
  const set = (key: keyof Filters) => (value: string) => {
    setF((prev) => ({ ...prev, [key]: value }));
    setShown(PAGE);
  };

  async function save(id: number, change: { status?: LeadStatus; notes?: string }) {
    const before = edits[id];
    setEdits((prev) => ({ ...prev, [id]: { ...prev[id], ...change } }));
    try {
      const stamp = await updateLeadOutreach(id, change);
      setEdits((prev) => ({ ...prev, [id]: { ...prev[id], ...stamp } }));
      return true;
    } catch {
      setEdits((prev) => ({ ...prev, [id]: before ?? {} }));
      toast.error("That change didn't save. Check your connection and try again.");
      return false;
    }
  }

  async function sortByDistance() {
    if (!near.trim()) return;
    setNearError("");
    try {
      const places = (await import("@/data/northeast-places.json")).default as unknown as Places;
      const place = findPlace(places, near);
      if (!place) {
        setNearError("No match. Try a 5-digit ZIP, or a town with its state, in New England, NY, NJ or PA.");
        return;
      }
      setOrigin(place);
      setShown(PAGE);
    } catch {
      setNearError("The town list didn't load. Try again.");
    }
  }

  const tabs = [
    { key: "", label: "All", count: leads.length },
    ...LEAD_KINDS.map((k) => ({ key: k.key as string, label: k.label as string, count: leads.filter((l) => l.kind === k.key).length })),
  ];

  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" aria-label="Kind of shop" className="flex gap-6 overflow-x-auto border-b border-border [scrollbar-width:none]">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={kind === t.key}
            onClick={() => {
              setKind(t.key);
              setF((prev) => ({ ...prev, type: "", industry: "", cert: "" }));
              setShown(PAGE);
            }}
            className={cn(
              "flex shrink-0 items-center gap-2 border-b-2 px-1 py-3 text-[14.5px] transition-colors",
              kind === t.key
                ? "border-foreground font-semibold text-foreground"
                : "border-transparent font-medium text-muted-foreground hover:text-foreground"
            )}
          >
            {t.key && <Dot kind={t.key} />}
            {t.label}
            <span className="text-xs font-semibold tabular-nums text-muted-foreground">{t.count}</span>
          </button>
        ))}
      </div>
      {kind && <p className="max-w-3xl text-sm text-muted-foreground">{LEAD_KINDS.find((k) => k.key === kind)?.about}</p>}

      <div className="flex flex-wrap items-center gap-2.5">
        <label className="flex h-10 max-w-sm min-w-52 flex-1 items-center gap-2.5 rounded-control border border-input bg-card px-3.5 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30">
          <SearchIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="sr-only">Search leads</span>
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setShown(PAGE);
            }}
            placeholder="Name, town, product or notes"
            className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </label>
        <Pick label="State" value={f.state} onChange={set("state")} options={options.states} />
        {kind && options.types.length > 1 && <Pick label="Type" value={f.type} onChange={set("type")} options={options.types} />}
        <Pick label="Outreach" value={f.status} onChange={set("status")} options={LEAD_STATUSES} />
        <Pick label="Employees" value={f.employees} onChange={set("employees")} options={EMPLOYEE_BANDS} />
        <Pick label="Industry" value={f.industry} onChange={set("industry")} options={options.industries} />
        <Pick label="Certification" value={f.cert} onChange={set("cert")} options={options.certs} />
        <Pick label="Verified" value={f.check} onChange={set("check")} options={CHECK_STATUSES} />
        {filtersOn && (
          <button
            type="button"
            onClick={() => {
              setQ("");
              setF(NO_FILTERS);
              setShown(PAGE);
            }}
            className="px-1 text-sm font-semibold text-primary hover:text-foreground"
          >
            Clear filters
          </button>
        )}
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="flex flex-col gap-3 xl:sticky xl:top-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sortByDistance();
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <input
              value={near}
              onChange={(e) => setNear(e.target.value)}
              aria-label="Sort by distance from a ZIP or town"
              placeholder="Near a ZIP or town, like Worcester MA"
              className="h-9 min-w-52 flex-1 rounded-control border border-input bg-card px-3.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
            />
            <button type="submit" className="h-9 rounded-control border border-border bg-card px-3.5 text-sm font-semibold hover:bg-muted">
              Sort by distance
            </button>
            {origin && (
              <button
                type="button"
                onClick={() => {
                  setOrigin(null);
                  setNear("");
                }}
                className="flex h-9 items-center gap-1 px-1 text-sm font-semibold text-primary hover:text-foreground"
              >
                <XIcon className="size-4" aria-hidden />
                {origin.label}
                <span className="sr-only">: stop sorting by distance</span>
              </button>
            )}
          </form>
          {nearError && <p role="alert" className="text-sm text-destructive">{nearError}</p>}
          <div className="overflow-hidden rounded-xl border border-border">
            <LeadsMap
              all={saved}
              shown={rows}
              state={f.state}
              selectedId={selectedId}
              origin={origin?.at ?? null}
              onSelect={setSelectedId}
              onState={set("state")}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Pins sit at the town center, not the street address. Select a state to zoom in, and again to zoom out.
          </p>
        </div>

        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full min-w-[600px] border-collapse text-sm">
            <thead>
              <tr className="bg-muted/40 text-left text-xs font-semibold whitespace-nowrap text-muted-foreground">
                <th scope="col" className="py-2.5 pr-2.5 pl-4">Shop</th>
                <th scope="col" className="px-2.5 py-2.5">Town</th>
                {origin && <th scope="col" className="px-2.5 py-2.5 text-right">Miles</th>}
                <th scope="col" className="px-2.5 py-2.5">Employees</th>
                <th scope="col" className="py-2.5 pr-4 pl-2.5">Outreach</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((l) => {
                const mi = miles.get(l.id);
                return (
                  <tr key={l.id} className={cn("border-t border-border align-top", l.id === selectedId ? "bg-primary/5" : "hover:bg-muted/30")}>
                    <td className="py-3 pr-2.5 pl-4">
                      <button type="button" onClick={() => setSelectedId(l.id)} className="text-left leading-snug font-semibold text-foreground hover:text-primary">
                        {l.name}
                      </button>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        <Dot kind={l.kind} className="mr-1.5 inline-block" />
                        {[l.type, l.makes].filter(Boolean).join(" · ")}
                      </p>
                      {l.checkStatus === "closed" && (
                        <span className="mt-1 inline-block rounded-full bg-highlight-soft px-2 py-0.5 text-xs font-semibold text-highlight">Closed or moved</span>
                      )}
                    </td>
                    <td className="px-2.5 py-3 text-foreground">{l.city}, {l.state}</td>
                    {origin && (
                      <td className="px-2.5 py-3 text-right tabular-nums text-muted-foreground">
                        {mi === undefined ? "—" : mi < 1 ? "<1" : Math.round(mi)}
                      </td>
                    )}
                    <td className="px-2.5 py-3 whitespace-nowrap text-muted-foreground">{l.employees === "Unknown" ? "—" : l.employees}</td>
                    <td className="py-2.5 pr-4 pl-2.5">
                      <LeadStatusSelect name={l.name} value={l.status} onChange={(status) => save(l.id, { status })} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length === 0 ? (
            <p className="px-4 py-12 text-center text-sm text-muted-foreground">No leads match these filters.</p>
          ) : (
            <div className="flex items-center justify-between border-t border-border px-4 py-3 text-sm text-muted-foreground">
              <span aria-live="polite">Showing {visible.length} of {rows.length}</span>
              {visible.length < rows.length && (
                <button type="button" onClick={() => setShown((n) => n + PAGE * 2)} className="font-semibold text-primary hover:text-foreground">
                  Show more
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <LeadSheet key={selectedId} lead={selected} miles={selectedId === null ? undefined : miles.get(selectedId)} onClose={() => setSelectedId(null)} onSave={save} />
    </div>
  );
}

function Dot({ kind, className }: { kind: string; className?: string }) {
  return <span className={cn("size-2 shrink-0 rounded-full", className)} style={{ background: COLOR[kind] }} aria-hidden />;
}

function Pick({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: readonly (string | { key: string; label: string })[];
}) {
  return (
    <label className="relative inline-flex items-center">
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "h-9 max-w-52 cursor-pointer appearance-none truncate rounded-control border bg-card pr-8 pl-3.5 text-sm font-medium text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30",
          value ? "border-foreground" : "border-border"
        )}
      >
        <option value="">{label}</option>
        {options.map((o) => {
          const opt = typeof o === "string" ? { key: o, label: o } : o;
          return <option key={opt.key} value={opt.key}>{opt.label}</option>;
        })}
      </select>
      <ChevronDownIcon className="pointer-events-none absolute right-3 size-4 text-muted-foreground" aria-hidden />
    </label>
  );
}
