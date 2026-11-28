/** Browser side of listing tracking. Fire-and-forget; never throws. */
export type TrackType =
  | "view"
  | "card_click"
  | "quote_open"
  | "call_click"
  | "share"
  | "copy_link"
  | "copy_text"
  | "search_zero";

function sourceFor(pathname: string) {
  if (pathname === "/") return "home";
  if (pathname === "/inventory") return "inventory";
  if (pathname.startsWith("/inventory/")) return "listing";
  return "other";
}

export function track(type: TrackType, data: { machineId?: number; query?: string } = {}) {
  try {
    const body = JSON.stringify({ type, source: sourceFor(window.location.pathname), ...data });
    const blob = new Blob([body], { type: "application/json" });
    // sendBeacon survives the page unloading, which matters for card clicks.
    if (!navigator.sendBeacon?.("/api/track", blob)) {
      fetch("/api/track", { method: "POST", body, keepalive: true, headers: { "Content-Type": "application/json" } }).catch(() => {});
    }
  } catch {
    /* tracking must never break the page */
  }
}
