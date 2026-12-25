import type { MachineImage } from "@/types";

/** Ids the phone makes with crypto.randomUUID(). */
export const CAPTURE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Placeholder title for a machine shot on the phone, e.g. "Phone capture Dec 24, 2:14 PM". */
export function captureTitle(when: Date, timeZone = "America/New_York"): string {
  const s = when.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  });
  return `Phone capture ${s}`;
}

/** The photo picked as primary leads, whatever order the rest are in. */
function primaryFirst<T extends MachineImage>(images: T[]): T[] {
  const i = images.findIndex((img) => img.primary);
  return i > 0 ? [images[i], ...images.slice(0, i), ...images.slice(i + 1)] : images;
}

/**
 * Put a capture's photos in shot order, but never lead with the nameplate:
 * the first photo is the cover on the site, and a data plate makes a poor one.
 * A photo picked as primary in the editor leads instead, nameplate or not.
 * Photos without a capture index keep their place after the captured ones.
 */
export function orderCaptureImages<T extends MachineImage & { shot?: number }>(images: T[]): T[] {
  const sorted = primaryFirst(
    [...images].sort((a, b) => (a.shot ?? a.sortOrder ?? 0) - (b.shot ?? b.sortOrder ?? 0))
  );
  if (sorted.length > 1 && !sorted[0].primary && sorted[0].role === "nameplate") {
    const firstOther = sorted.findIndex((i) => i.role !== "nameplate");
    if (firstOther > 0) {
      const [cover] = sorted.splice(firstOther, 1);
      sorted.unshift(cover);
    }
  }
  return sorted.map((img, i) => ({ ...img, sortOrder: i }));
}

/**
 * Photos added from the phone to a draft that already existed: the draft's
 * own photos keep their order and cover, and this capture's follow in shot
 * order. A draft with no photos of its own is ordered like a new capture.
 */
export function orderAddedImages<T extends MachineImage & { shot?: number }>(images: T[], captureId: string): T[] {
  const others = images
    .filter((i) => i.capture !== captureId)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  if (!others.length) return orderCaptureImages(images);
  const mine = images.filter((i) => i.capture === captureId).sort((a, b) => (a.shot ?? 0) - (b.shot ?? 0));
  return primaryFirst([...others, ...mine]).map((img, i) => ({ ...img, sortOrder: i }));
}
