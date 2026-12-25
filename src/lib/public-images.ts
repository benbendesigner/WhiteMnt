import type { MachineImage } from "@/types";

/** What a public page may know about a listing photo. */
export type PublicImage = Pick<MachineImage, "cloudinaryId" | "altText" | "sortOrder" | "role">;

/**
 * A listing's photos as the public site gets them. The stored entries also
 * carry admin-only fields (Dad's phone note, capture and photo ids), and
 * anything passed to a client component ends up in the page's source, so
 * every public page goes through here and gets only these four fields.
 */
export function publicImages(raw: unknown): PublicImage[] {
  if (!Array.isArray(raw)) return [];
  return (raw as MachineImage[])
    .filter((i) => i && typeof i.cloudinaryId === "string")
    .map((i) => ({
      cloudinaryId: i.cloudinaryId,
      altText: i.altText ?? "",
      sortOrder: i.sortOrder ?? 0,
      role: i.role ?? null,
    }));
}
