import type { Machine } from "@/generated/prisma/client";

export type SerializedMachine = Omit<Machine, "price" | "comparablePrice" | "salePrice"> & {
  price: number | null;
  comparablePrice: number | null;
  salePrice: number | null;
};

export function serializeMachine(m: Machine): SerializedMachine {
  return {
    id: m.id,
    title: m.title,
    slug: m.slug,
    manufacturer: m.manufacturer,
    category: m.category,
    model: m.model,
    serialNumber: m.serialNumber,
    condition: m.condition,
    quantity: m.quantity,
    description: m.description,
    price: m.price !== null ? Number(m.price) : null,
    comparablePrice: m.comparablePrice !== null ? Number(m.comparablePrice) : null,
    callForPrice: m.callForPrice,
    status: m.status,
    featured: m.featured,
    specs: m.specs,
    images: m.images,
    dateListed: m.dateListed,
    updatedAt: m.updatedAt,
    soldAt: m.soldAt,
    soldTo: m.soldTo,
    salePrice: m.salePrice !== null ? Number(m.salePrice) : null,
    soldNotes: m.soldNotes,
    contactEmail: m.contactEmail,
    contactPhone: m.contactPhone,
    contactNote: m.contactNote,
    metaDescription: m.metaDescription,
    views: m.views,
    captureId: m.captureId,
  };
}

export type MachineImage = {
  cloudinaryId: string;
  altText?: string | null;
  sortOrder?: number;
  /** Picked in the listing editor to lead the listing. Without one, the first photo leads. */
  primary?: boolean;
  /** "nameplate" marks the data-plate photo; it isn't the cover unless picked as primary. */
  role?: "nameplate" | null;
  /** Id the phone capture app gave the photo, so a repeat send is skipped. */
  photoId?: string | null;
  /** Capture id of the phone session that sent it, when it was added to an existing draft. */
  capture?: string | null;
  /** Dad's note typed on the phone with these photos, when the draft already had a description. */
  note?: string | null;
};

export type MachineCardData = Omit<
  Pick<
    Machine,
    "id" | "slug" | "title" | "price" | "callForPrice" | "status" | "condition" | "dateListed" | "manufacturer" | "category" | "serialNumber"
  >,
  "price"
> & {
  price: number | null;
  images: MachineImage[];
};

export type FilterParams = {
  q?: string;
  category?: string;
  manufacturer?: string;
  sort?: "newest" | "oldest" | "price_asc" | "price_desc";
  page?: string;
};
