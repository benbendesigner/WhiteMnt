"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import SendSummaryButton from "@/components/admin/SendSummaryButton";

export type Totals = {
  visitors: number;
  views: number;
  clicks: number;
  quotes: number;
  calls: number;
  copies: number;
  inquiries: number;
};

export type Region = { label: string; visitors: number };

const TILES: { key: keyof Totals; label: string; hint: string }[] = [
  { key: "visitors", label: "Visitors", hint: "Different people a day who used the site" },
  { key: "views", label: "Listing views", hint: "Each visitor counted once per listing per day" },
  { key: "clicks", label: "Listing clicks", hint: "Cards clicked on the homepage and inventory" },
  { key: "quotes", label: "Quote forms opened", hint: "Request-quote form opened on a listing" },
  { key: "calls", label: "Call taps", hint: "Phone number tapped on a listing" },
  { key: "copies", label: "Copies & shares", hint: "Link copied, shared, or text copied from a listing" },
  { key: "inquiries", label: "Inquiries", hint: "Messages sent from the site" },
];

/** Site-wide activity totals with a 7 / 30 day switch. */
export default function SiteStats({
  week,
  month,
  regions,
}: {
  week: Totals;
  month: Totals;
  regions: { week: Region[]; month: Region[] };
}) {
  const [range, setRange] = useState<"week" | "month">("week");
  const t = range === "week" ? week : month;
  const places = regions[range];
  const top = places[0]?.visitors ?? 0;

  return (
    <section aria-labelledby="activity" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="activity" className="text-base font-semibold">Site activity</h2>
        <div role="radiogroup" aria-label="Time range" className="flex rounded-control border border-border bg-card p-0.5 text-sm">
          {(["week", "month"] as const).map((r) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={range === r}
              onClick={() => setRange(r)}
              className={cn(
                "rounded-control px-3 py-1 font-semibold transition-colors",
                range === r ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {r === "week" ? "Last 7 days" : "Last 30 days"}
            </button>
          ))}
        </div>
      </div>
      <dl className="flex flex-wrap gap-px overflow-hidden rounded-2xl border border-border bg-border">
        {TILES.map((tile) => (
          <div key={tile.key} title={tile.hint} className="flex min-w-36 flex-1 basis-36 flex-col gap-1 bg-card px-4 py-3.5">
            <dt className="text-xs font-semibold text-muted-foreground">{tile.label}</dt>
            <dd className="text-2xl font-bold tracking-[-0.03em] tabular-nums">{t[tile.key].toLocaleString()}</dd>
          </div>
        ))}
      </dl>
      <div className="rounded-2xl border border-border bg-card px-4 py-3.5">
        <h3 className="mb-2.5 text-xs font-semibold text-muted-foreground">Where visitors are</h3>
        {places.length ? (
          <ol className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
            {places.map((p) => (
              <li key={p.label} className="flex items-center gap-3 text-sm">
                <span className="w-40 shrink-0 truncate font-medium sm:w-48">{p.label}</span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden>
                  <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(6, (p.visitors / top) * 100)}%` }} />
                </span>
                <span className="w-16 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                  {p.visitors} {p.visitors === 1 ? "visitor" : "visitors"}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-muted-foreground">No location data yet. It fills in as visitors browse.</p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Tracking started Nov 28, 2026. Bots and signed-in admins aren&rsquo;t counted. Locations are approximate (no IPs stored). A summary email goes out each morning.
        </p>
        <SendSummaryButton />
      </div>
    </section>
  );
}
