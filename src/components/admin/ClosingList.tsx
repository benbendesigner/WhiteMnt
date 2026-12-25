"use client";

import { useState } from "react";
import { ChevronDownIcon, ExternalLinkIcon } from "lucide-react";
import { toast } from "sonner";
import { updateClosingOutreach } from "@/actions/leads";
import LeadStatusSelect from "@/components/admin/LeadStatusSelect";
import { Button } from "@/components/ui/Button";
import type { ClosingRow } from "@/lib/closing";
import { NOTES_MAX, type OutreachChange } from "@/lib/leads";
import { cn } from "@/lib/utils";

const day = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** Businesses closing or selling off machinery. Each opens to its machines and notes. */
export default function ClosingList({ businesses, over }: { businesses: ClosingRow[]; over: boolean }) {
  return (
    <div className="flex flex-col gap-3">
      {businesses.map((b) => (
        <Business key={b.id} business={b} over={over} />
      ))}
    </div>
  );
}

function Business({ business: b, over }: { business: ClosingRow; over: boolean }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState(b.status);
  const [notes, setNotes] = useState(b.notes);
  const [savedNotes, setSavedNotes] = useState(b.notes);
  const [saving, setSaving] = useState(false);
  const [stamp, setStamp] = useState({ outreachAt: b.outreachAt, outreachBy: b.outreachBy });

  async function save(change: OutreachChange) {
    setSaving(true);
    try {
      setStamp(await updateClosingOutreach(b.id, change));
      return true;
    } catch {
      toast.error("That change didn't save. Check your connection and try again.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  const links = [...new Set(b.machines.map((m) => m.link).filter(Boolean))];

  return (
    <section className={cn("rounded-xl border border-border bg-card", over && "bg-card/60")}>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 px-4 py-3.5">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-w-60 flex-1 items-center gap-3 text-left">
          <ChevronDownIcon className={cn("size-4 shrink-0 text-muted-foreground transition-transform", !open && "-rotate-90")} aria-hidden />
          <span className="min-w-0">
            <span className="block leading-snug font-semibold text-foreground">{b.name}</span>
            <span className="block text-sm text-muted-foreground">
              {[b.location, b.auctioneer && `Sold by ${b.auctioneer}`, `${b.machines.length} ${b.machines.length === 1 ? "row" : "rows"} in the sheet`]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </span>
        </button>
        <span className={cn("text-sm", over ? "text-muted-foreground" : "font-semibold text-highlight")}>
          {over ? b.closes : `Closes ${b.closes}`}
        </span>
        <LeadStatusSelect
          name={b.name}
          value={status}
          onChange={async (next) => {
            const before = status;
            setStatus(next);
            if (!(await save({ status: next }))) setStatus(before);
          }}
        />
      </div>

      {open && (
        <div className="flex flex-col gap-4 border-t border-border px-4 py-4">
          <div className="flex flex-col gap-2">
            <label className="flex max-w-2xl flex-col gap-1.5 text-sm font-semibold">
              Notes
              <textarea
                value={notes}
                maxLength={NOTES_MAX}
                rows={2}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Who you spoke to, what's worth buying"
                className="rounded-lg border border-input bg-background p-3 font-normal outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
              />
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                size="sm"
                disabled={saving || notes === savedNotes}
                onClick={async () => {
                  if (await save({ notes })) setSavedNotes(notes);
                }}
              >
                {saving ? "Saving…" : "Save notes"}
              </Button>
              {stamp.outreachAt && (
                <span className="text-xs text-muted-foreground">
                  Updated {day(stamp.outreachAt)}
                  {stamp.outreachBy && ` by ${stamp.outreachBy}`}
                </span>
              )}
              {links.length === 1 && (
                <a href={links[0]} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-sm font-semibold text-primary hover:text-foreground">
                  <ExternalLinkIcon className="size-4" aria-hidden />
                  Auction page
                </a>
              )}
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[760px] border-collapse text-sm">
              <thead>
                <tr className="bg-muted/40 text-left text-xs font-semibold whitespace-nowrap text-muted-foreground">
                  <th scope="col" className="px-3 py-2">Machine</th>
                  <th scope="col" className="px-3 py-2">Lot</th>
                  <th scope="col" className="px-3 py-2">Current bid</th>
                  <th scope="col" className="px-3 py-2">Max bid</th>
                  <th scope="col" className="px-3 py-2">Est. resale</th>
                  <th scope="col" className="px-3 py-2">Rating</th>
                </tr>
              </thead>
              <tbody>
                {b.machines.map((m, i) => (
                  <tr key={i} className="border-t border-border align-top">
                    <td className="px-3 py-2.5">
                      {links.length > 1 && m.link ? (
                        <a href={m.link} target="_blank" rel="noreferrer" className="font-semibold text-foreground underline-offset-2 hover:text-primary hover:underline">
                          {m.machine}
                        </a>
                      ) : (
                        <span className="font-semibold text-foreground">{m.machine}</span>
                      )}
                      <span className="block text-xs text-muted-foreground">{[m.model, m.year].filter(Boolean).join(" · ")}</span>
                    </td>
                    <td className="max-w-32 px-3 py-2.5 text-muted-foreground">{m.lot || "—"}</td>
                    <td className="max-w-40 px-3 py-2.5 tabular-nums">{m.bid || "—"}</td>
                    <td className="px-3 py-2.5 tabular-nums">{m.maxBid || "—"}</td>
                    <td className="px-3 py-2.5 tabular-nums">{m.resale || "—"}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {m.label || "—"}
                      {m.score && <span className="text-muted-foreground"> · {m.score}/100</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
