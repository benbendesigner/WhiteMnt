"use client";

import { useState, useSyncExternalStore } from "react";
import { CheckIcon, LinkIcon, PhoneIcon, Share2Icon } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { track } from "@/lib/track-client";
import ContactCTA from "@/components/inventory/ContactCTA";

const noopSubscribe = () => () => {};

interface Props {
  machineId: number;
  machineName: string;
  phone: string;
  phoneTel: string;
}

/**
 * The listing page's one set of actions: Request quote, Call and Share.
 * Desktop shows them in the price box; phones get the same three in a bar
 * fixed to the bottom of the screen. Request quote opens a short form.
 */
export default function ListingActions({ machineId, machineName, phone, phoneTel }: Props) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  // Phones and tablets offer the system share sheet; desktops copy the link.
  const canShare = useSyncExternalStore(
    noopSubscribe,
    () => typeof navigator.share === "function",
    () => false
  );
  // A new key each time the form opens, so a sent form starts fresh next time.
  const [formKey, setFormKey] = useState(0);

  function openQuote() {
    setFormKey((k) => k + 1);
    setOpen(true);
    track("quote_open", { machineId });
  }

  async function share() {
    const url = window.location.href;
    if (canShare) {
      try {
        await navigator.share({ title: machineName, url });
        track("share", { machineId });
        return;
      } catch {
        // Cancelled or blocked; fall back to copying.
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      track("copy_link", { machineId });
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked; nothing else to do.
    }
  }

  const shareLabel = copied ? "Link copied" : canShare ? "Share" : "Copy link";
  const ShareIcon = copied ? CheckIcon : canShare ? Share2Icon : LinkIcon;
  const secondary =
    "flex h-11 items-center justify-center gap-2 rounded-control border border-border px-4 text-sm font-semibold text-foreground transition-colors hover:bg-accent";

  return (
    <>
      {/* Desktop: inside the price box */}
      <div className="mt-4 hidden flex-col gap-2.5 lg:flex">
        <Button onClick={openQuote} className="h-11 w-full">
          Request quote
        </Button>
        <div className="grid grid-cols-2 gap-2.5">
          <a href={`tel:${phoneTel}`} data-track="call_click" data-machine-id={machineId} className={secondary}>
            <PhoneIcon className="size-4" />
            {phone}
          </a>
          <button type="button" onClick={share} className={secondary}>
            <ShareIcon className={cn("size-4", copied && "text-primary")} />
            {shareLabel}
          </button>
        </div>
      </div>

      {/* Phones: fixed to the bottom of the screen */}
      <div className="fixed inset-x-0 bottom-0 z-40 flex gap-2 border-t border-border bg-background/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
        <Button onClick={openQuote} className="h-11 flex-1">
          Request quote
        </Button>
        <a href={`tel:${phoneTel}`} data-track="call_click" data-machine-id={machineId} className={cn(secondary, "px-3.5")} aria-label={`Call ${phone}`}>
          <PhoneIcon className="size-4" />
          Call
        </a>
        <button
          type="button"
          onClick={share}
          className={cn(secondary, "w-11 px-0")}
          aria-label={shareLabel}
        >
          <ShareIcon className={cn("size-4", copied && "text-primary")} />
        </button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className={cn(
            "max-h-[90dvh] gap-0 overflow-y-auto p-5 sm:max-w-md sm:p-6",
            // Phones: a sheet that rises from the bottom of the screen
            "max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:max-w-full max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-b-none max-sm:pb-[max(1.25rem,env(safe-area-inset-bottom))]"
          )}
        >
          <DialogHeader className="pr-8">
            <DialogTitle className="text-lg font-semibold">Request a quote</DialogTitle>
            <DialogDescription className="line-clamp-2">{machineName}</DialogDescription>
          </DialogHeader>
          <ContactCTA key={formKey} machineId={machineId} machineName={machineName} />
        </DialogContent>
      </Dialog>
    </>
  );
}
