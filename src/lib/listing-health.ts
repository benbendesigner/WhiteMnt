/**
 * What a listing is missing before it can do its job on the site. Shared by
 * the admin Today page and the Listings table.
 */
export type MissingKey = "photo" | "maker" | "price" | "description";

export const MISSING_LABEL: Record<MissingKey, string> = {
  photo: "No photo",
  maker: "Unknown maker",
  price: "No price",
  description: "Short description",
};

type ListingLike = {
  images: unknown;
  manufacturer: string;
  price: number | null | unknown;
  callForPrice: boolean;
  description: string;
};

export function missingInfo(m: ListingLike): MissingKey[] {
  const out: MissingKey[] = [];
  if (!Array.isArray(m.images) || m.images.length === 0) out.push("photo");
  const maker = m.manufacturer.trim().toLowerCase();
  if (!maker || maker === "unknown" || maker === "n/a") out.push("maker");
  if ((m.price === null || m.price === undefined) && !m.callForPrice) out.push("price");
  if (m.description.trim().length < 40) out.push("description");
  return out;
}
