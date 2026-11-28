"use client";

import { useEffect } from "react";
import { track, type TrackType } from "@/lib/track-client";

/**
 * One listener for the whole public site. Elements opt in with data
 * attributes, so server components (like MachineCard) can be tracked
 * without becoming client components:
 *
 *   data-track="card_click" data-machine-id="12"
 *
 * On a listing page, an element with data-listing-id marks which listing
 * is open, so copying text from the page is counted against it.
 */
export default function Tracker() {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest<HTMLElement>("[data-track]");
      if (!el) return;
      const machineId = Number(el.dataset.machineId) || undefined;
      track(el.dataset.track as TrackType, { machineId });
    };

    const onCopy = () => {
      const listing = document.querySelector<HTMLElement>("[data-listing-id]");
      const machineId = Number(listing?.dataset.listingId);
      if (!machineId) return;
      if (!window.getSelection()?.toString().trim()) return;
      track("copy_text", { machineId });
    };

    document.addEventListener("click", onClick, { capture: true });
    document.addEventListener("copy", onCopy);
    return () => {
      document.removeEventListener("click", onClick, { capture: true });
      document.removeEventListener("copy", onCopy);
    };
  }, []);

  return null;
}
