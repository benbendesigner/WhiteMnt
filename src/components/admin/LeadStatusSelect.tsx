"use client";

import { ChevronDownIcon } from "lucide-react";
import type { LeadStatus } from "@/generated/prisma/client";
import { LEAD_STATUSES } from "@/lib/leads";
import { cn } from "@/lib/utils";

export default function LeadStatusSelect({ name, value, onChange }: { name: string; value: LeadStatus; onChange: (s: LeadStatus) => void }) {
  return (
    <label className="relative inline-flex items-center">
      <span className="sr-only">Outreach status for {name}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as LeadStatus)}
        className={cn(
          "h-8 cursor-pointer appearance-none rounded-full border border-border pr-7 pl-3 text-xs font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/30",
          value === "REPLIED" || value === "CONTACTED" ? "bg-primary-soft text-primary" : "bg-background text-muted-foreground"
        )}
      >
        {LEAD_STATUSES.map((s) => (
          <option key={s.key} value={s.key}>{s.label}</option>
        ))}
      </select>
      <ChevronDownIcon className="pointer-events-none absolute right-2 size-3.5 text-muted-foreground" aria-hidden />
    </label>
  );
}
