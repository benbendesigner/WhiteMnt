"use client";

import { useEffect } from "react";
import { track } from "@/lib/track-client";

/** Counts a view of this listing once it's open in a real browser, and marks the page for copy tracking. */
export default function TrackListingView({ machineId }: { machineId: number }) {
  useEffect(() => {
    track("view", { machineId });
  }, [machineId]);
  return <span hidden data-listing-id={machineId} />;
}
