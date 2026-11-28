"use client";

import { useState, useTransition } from "react";
import { MailIcon } from "lucide-react";
import { sendSummaryNow } from "@/actions/contact";

/** Sends the daily summary email right away, so it can be checked without waiting for the morning run. */
export default function SendSummaryButton() {
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => startTransition(async () => setStatus(await sendSummaryNow()))}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:text-foreground disabled:opacity-50"
      >
        <MailIcon className="size-3.5" aria-hidden />
        {pending ? "Sending…" : "Email summary now"}
      </button>
      {status && (
        <span role="status" className={status.ok ? "text-xs text-primary" : "text-xs text-destructive"}>
          {status.message}
        </span>
      )}
    </span>
  );
}
