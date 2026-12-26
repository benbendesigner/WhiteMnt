"use client";

import { useRef, useState } from "react";
import { CheckIcon, ExternalLinkIcon, LinkIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ListingStatus } from "@/generated/prisma/client";

interface Props {
  /** The live public page, built on the server from the saved slug. */
  url: string;
  status: ListingStatus;
}

/**
 * The top of a listing's edit page: copy the live page's link to send to a
 * buyer, or open it. A draft has no public page yet, so it says so instead.
 */
export default function ListingLink({ url, status }: Props) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const field = useRef<HTMLInputElement>(null);

  if (status === "DRAFT") {
    return (
      <p className="mb-5 rounded-xl border border-border bg-muted/40 px-3.5 py-2.5 text-sm text-muted-foreground">
        Draft: no live page yet, so there&apos;s no link to send. Set it to Active to get one.
      </p>
    );
  }

  async function copy() {
    let ok = false;
    try {
      await navigator.clipboard.writeText(url);
      ok = true;
    } catch {
      // Older Safari, or the clipboard is blocked: try the old way.
      ok = copyTheOldWay(url);
    }
    setState(ok ? "copied" : "failed");
    if (ok) setTimeout(() => setState("idle"), 2500);
    else setTimeout(() => field.current?.select(), 0);
  }

  const button =
    "inline-flex h-10 items-center justify-center gap-2 rounded-control border border-border bg-background px-3.5 text-sm font-semibold text-foreground transition-colors hover:bg-accent";

  return (
    <div className="mb-5">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={copy}
          className={cn(button, "flex-1 sm:flex-none", state === "copied" && "border-primary text-primary")}
          aria-live="polite"
        >
          {state === "copied" ? <CheckIcon className="size-4" /> : <LinkIcon className="size-4" />}
          {state === "copied" ? "Link copied" : "Copy link to live page"}
        </button>
        <a href={url} target="_blank" rel="noopener" className={button}>
          <ExternalLinkIcon className="size-4" />
          Open
        </a>
      </div>
      {status === "SOLD" && (
        <p className="mt-1.5 text-xs text-muted-foreground">Marked sold: the page shows it as sold.</p>
      )}
      {state === "failed" && (
        <div className="mt-2">
          <p className="mb-1 text-xs text-muted-foreground">
            Couldn&apos;t copy automatically. Press and hold the link below, then tap Copy.
          </p>
          <input
            ref={field}
            readOnly
            value={url}
            onFocus={(e) => e.currentTarget.select()}
            aria-label="Link to the live page"
            className="h-10 w-full rounded-control border border-border bg-background px-3 text-base text-foreground"
          />
        </div>
      )}
    </div>
  );
}

/** document.execCommand("copy") still works where the Clipboard API doesn't. */
function copyTheOldWay(text: string): boolean {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  ta.style.fontSize = "16px"; // stops iPhone zooming in
  document.body.appendChild(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}
