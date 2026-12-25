"use client";

import { useState } from "react";
import { ExternalLinkIcon } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { LeadStatus } from "@/generated/prisma/client";
import { CHECK_STATUSES, LEAD_KINDS, LEAD_STATUSES, NOTES_MAX, type LeadRow } from "@/lib/leads";
import { cn } from "@/lib/utils";

/** One lead's details, with its outreach status and notes. */
export default function LeadSheet({
  lead,
  miles,
  onClose,
  onSave,
}: {
  lead: LeadRow | null;
  miles?: number;
  onClose: () => void;
  onSave: (id: number, change: { status?: LeadStatus; notes?: string }) => Promise<boolean>;
}) {
  const [notes, setNotes] = useState(lead?.notes ?? "");
  const [saving, setSaving] = useState(false);
  if (!lead) return null;

  const dirty = notes !== lead.notes;
  const saveNotes = async () => {
    setSaving(true);
    const ok = await onSave(lead.id, { notes });
    setSaving(false);
    return ok;
  };
  // Closing keeps unsaved notes: save first, and stay open if that fails.
  const close = async () => {
    if (saving || (dirty && !(await saveNotes()))) return;
    onClose();
  };

  const unknown = lead.siteRead === 1 ? "None listed on its site" : "Unknown";
  const day = (d: string) =>
    new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: d.length === 10 ? "UTC" : undefined });
  const search = `https://www.google.com/search?q=${encodeURIComponent(`${lead.name} ${lead.city} ${lead.state}`)}`;

  const facts: [string, string][] = [
    ["Kind", [LEAD_KINDS.find((k) => k.key === lead.kind)?.label, lead.type].filter(Boolean).join(" · ")],
    ["Employees", lead.employees === "Unknown" ? "Unknown" : `${lead.employees} (estimate)`],
    ["Industries", lead.industries.join(", ") || "Unknown"],
    ["Certifications", lead.certifications.join(", ") || unknown],
    ["Equipment", lead.equipment || unknown],
    ["Growth signs", lead.growthSigns || unknown],
    [
      "Verified",
      [
        CHECK_STATUSES.find((c) => c.key === lead.checkStatus)?.label,
        lead.checkNote,
        lead.checkedOn && `Checked ${day(lead.checkedOn)}`,
      ].filter(Boolean).join(". "),
    ],
    ["Source", lead.source || "Unknown"],
  ];

  return (
    <Sheet open onOpenChange={(open) => !open && close()}>
      <SheetContent className="overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-md">
        <SheetHeader className="gap-1 p-5 pr-14 pb-0">
          <SheetTitle className="text-xl leading-tight font-bold">{lead.name}</SheetTitle>
          <SheetDescription>
            {lead.city}, {lead.state}
            {miles !== undefined && ` · ${miles < 1 ? "under 1 mile" : `${Math.round(miles)} miles`} away`}
          </SheetDescription>
          {lead.makes && <p className="mt-1 text-foreground">{lead.makes}</p>}
        </SheetHeader>

        <div className="flex flex-col gap-4 px-5">
          <div role="group" aria-label="Outreach status" className="flex flex-wrap gap-1.5">
            {LEAD_STATUSES.map((s) => (
              <button
                key={s.key}
                type="button"
                aria-pressed={lead.status === s.key}
                onClick={() => lead.status !== s.key && onSave(lead.id, { status: s.key })}
                className={cn(
                  "h-9 rounded-control border px-3.5 text-sm font-semibold transition-colors",
                  lead.status === s.key ? "border-foreground bg-foreground text-background" : "border-border bg-card hover:bg-muted"
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
          <label className="flex flex-col gap-1.5 font-semibold">
            Notes
            <textarea
              value={notes}
              maxLength={NOTES_MAX}
              onChange={(e) => setNotes(e.target.value)}
              rows={5}
              placeholder="Who you spoke to, phone or email, what they need"
              className="rounded-lg border border-input bg-card p-3 text-sm font-normal outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
            />
          </label>
          <div className="flex items-center gap-3">
            <Button size="sm" disabled={!dirty || saving} onClick={saveNotes}>
              {saving ? "Saving…" : "Save notes"}
            </Button>
            {lead.outreachAt && (
              <span className="text-xs text-muted-foreground">
                Updated {day(lead.outreachAt)}
                {lead.outreachBy && ` by ${lead.outreachBy}`}
              </span>
            )}
          </div>
        </div>

        <dl className="mx-5 border-t border-border">
          {facts.map(([label, value]) => (
            <div key={label} className="grid grid-cols-[7rem_1fr] gap-3 border-b border-border py-2.5">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className={cn("break-words", value === "Unknown" && "text-muted-foreground")}>{value}</dd>
            </div>
          ))}
        </dl>
        <a href={search} target="_blank" rel="noreferrer" className="mx-5 mb-6 flex items-center gap-1.5 font-semibold text-primary hover:text-foreground">
          <ExternalLinkIcon className="size-4" aria-hidden />
          Search the web for this shop
        </a>
      </SheetContent>
    </Sheet>
  );
}
