"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { uniqueSlug } from "@/lib/slugify";
import { auth } from "@/lib/auth";
import { normalizeManufacturer } from "@/lib/manufacturers";
import { Prisma } from "@/generated/prisma/client";
import type { ListingStatus } from "@/generated/prisma/client";
import { isPhoneNote, listFields, missingForPublish } from "@/lib/listing-publish";
import { orderCaptureImages } from "@/lib/capture";
import type { MachineImage } from "@/types";

/** Maps aliases (AMP, TE, Tyco/TE...) to one name and reuses an existing spelling. */
async function canonicalManufacturer(raw: string): Promise<string> {
  const rows = await prisma.machine.findMany({
    select: { manufacturer: true },
    distinct: [Prisma.MachineScalarFieldEnum.manufacturer],
  });
  return normalizeManufacturer(raw, rows.map((r) => r.manufacturer));
}

function requireAdmin() {
  return auth().then((session) => {
    if (!session?.user) throw new Error("Unauthorized");
  });
}

const machineSchema = z.object({
  title: z.string().trim().min(1, "Title is required"),
  // Manufacturer, category and description may be blank on a draft; the
  // refine below requires them for anything shown on the public site.
  manufacturer: z.string().trim().optional().default(""),
  category: z.string().trim().optional().default(""),
  model: z.string().optional(),
  serialNumber: z.string().optional(),
  condition: z.enum(["NEW", "USED", "REFURBISHED", "PARTS_ONLY"]),
  quantity: z.coerce.number().int().min(1).default(1),
  description: z.string().optional().default(""),
  price: z.preprocess(
    (v) => (v === "" || v === null ? null : Number(v)),
    z.number().positive("Price must be more than $0. Leave it blank if there's no price yet.").nullable()
  ),
  comparablePrice: z.preprocess(
    (v) => (v === "" || v === null ? null : Number(v)),
    z.number().positive().nullable()
  ),
  callForPrice: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
  featured: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
  status: z.enum(["DRAFT", "ACTIVE", "PENDING", "SOLD"]),
  specs: z
    .string()
    .optional()
    .transform((v) => {
      try { return v ? JSON.parse(v) : null; } catch { return null; }
    }),
  images: z
    .string()
    .optional()
    .transform((v) => {
      try { return v ? JSON.parse(v) : []; } catch { return []; }
    }),
  metaDescription: z.string().optional(),
  contactEmail: z.string().email().optional().or(z.literal("")),
  contactPhone: z.string().optional(),
  contactNote: z.string().optional(),
}).superRefine((d, ctx) => {
  if (d.status === "DRAFT") return;
  const label = { manufacturer: "Manufacturer", category: "Category", description: "Description" } as const;
  for (const field of missingForPublish(d)) {
    ctx.addIssue({
      code: "custom",
      path: [field],
      message:
        field === "description" && isPhoneNote(d.description)
          ? "This is still your note from the phone. Write the description buyers will see, then make it Active."
          : `${label[field]} is required unless the listing is saved as a Draft`,
    });
  }
});

export type MachineFormState = {
  success: boolean;
  errors?: Record<string, string[]>;
  message?: string;
};

export async function createMachine(
  _prev: MachineFormState,
  formData: FormData
): Promise<MachineFormState> {
  try {
    await requireAdmin();

    const raw = Object.fromEntries(formData.entries());
    const parsed = machineSchema.safeParse({ callForPrice: "off", featured: "off", ...raw });
    if (!parsed.success) {
      return { success: false, errors: parsed.error.flatten().fieldErrors };
    }

    const { images, specs, ...data } = parsed.data;
    if (data.manufacturer) data.manufacturer = await canonicalManufacturer(data.manufacturer);

    const slug = await uniqueSlug(data.title, async (s) => {
      const exists = await prisma.machine.findUnique({ where: { slug: s } });
      return !!exists;
    });

    const machine = await prisma.machine.create({
      data: { ...data, slug, specs: specs ?? undefined, images: images ?? [] },
    });

    if (data.status === "ACTIVE") {
      revalidatePath("/inventory");
      revalidatePath("/");
    }
    redirect(`/admin/machines/${machine.id}`);
  } catch (err) {
    if ((err as { digest?: string }).digest?.startsWith("NEXT_REDIRECT")) throw err;
    console.error("createMachine error:", err);
    return { success: false, message: "Failed to create listing. Please try again." };
  }
}

export async function updateMachine(
  id: number,
  _prev: MachineFormState,
  formData: FormData
): Promise<MachineFormState> {
  try {
    await requireAdmin();

    const raw = Object.fromEntries(formData.entries());
    const parsed = machineSchema.safeParse({ callForPrice: "off", featured: "off", ...raw });
    if (!parsed.success) {
      return { success: false, errors: parsed.error.flatten().fieldErrors };
    }

    const { images, specs, ...data } = parsed.data;
    if (data.manufacturer) data.manufacturer = await canonicalManufacturer(data.manufacturer);

    const existing = await prisma.machine.findUnique({ where: { id } });
    if (!existing) return { success: false, message: "Machine not found" };

    await prisma.machine.update({
      where: { id },
      data: { ...data, specs: specs ?? undefined, images: keepLatePhonePhotos(images ?? [], existing.images, formData.get("seenPhotos")) },
    });

    revalidatePath("/inventory");
    revalidatePath(`/inventory/${existing.slug}`);
    revalidatePath("/");

    return { success: true, message: "Listing updated." };
  } catch (err) {
    if ((err as { digest?: string }).digest?.startsWith("NEXT_REDIRECT")) throw err;
    console.error("updateMachine error:", err);
    return { success: false, message: "Failed to save listing. Please try again." };
  }
}

export async function updateMachineStatus(
  id: number,
  status: ListingStatus
): Promise<{ ok: boolean; message?: string }> {
  await requireAdmin();

  if (status === "ACTIVE" || status === "PENDING") {
    const current = await prisma.machine.findUnique({
      where: { id },
      select: { manufacturer: true, category: true, description: true },
    });
    const missing = current ? missingForPublish(current) : [];
    if (missing.length) {
      return { ok: false, message: `Add the ${listFields(missing)} before making this listing public.` };
    }
  }

  const machine = await prisma.machine.update({
    where: { id },
    data: { status },
  });

  revalidatePath("/inventory");
  revalidatePath(`/inventory/${machine.slug}`);
  revalidatePath("/");
  return { ok: true };
}

/**
 * Change several listings at once from the admin Listings table. Marking as
 * sold isn't offered here because each sale needs its own buyer details.
 */
export async function bulkUpdateMachines(
  ids: number[],
  change: { status?: "ACTIVE" | "DRAFT" | "PENDING"; featured?: boolean; category?: string }
) {
  await requireAdmin();
  if (!ids.length) return { skipped: 0 };

  const data: { status?: ListingStatus; featured?: boolean; category?: string } = {};
  if (change.status) data.status = change.status;
  if (typeof change.featured === "boolean") data.featured = change.featured;
  if (change.category?.trim()) data.category = change.category.trim();
  if (!Object.keys(data).length) return { skipped: 0 };

  // Listings missing what the public site needs stay as they are when
  // asked to go Active or Pending.
  let targets = ids;
  if (data.status === "ACTIVE" || data.status === "PENDING") {
    const rows = await prisma.machine.findMany({
      where: { id: { in: ids } },
      select: { id: true, manufacturer: true, category: true, description: true },
    });
    targets = rows.filter((r) => missingForPublish(r).length === 0).map((r) => r.id);
  }

  if (targets.length) await prisma.machine.updateMany({ where: { id: { in: targets } }, data });

  revalidatePath("/inventory", "layout");
  revalidatePath("/");
  revalidatePath("/admin", "layout");
  return { skipped: ids.length - targets.length };
}

/**
 * Move one photo from a listing to another, for a photo the phone grouped
 * with the wrong machine. Saved at once on both listings. A nameplate stays
 * the nameplate only if the other listing doesn't already have one.
 */
export async function movePhoto(
  fromId: number,
  toId: number,
  photoId: string | null,
  cloudinaryId: string
): Promise<{ ok: boolean; message?: string }> {
  await requireAdmin();
  if (fromId === toId) return { ok: false, message: "That's the same listing." };
  type Img = MachineImage & { shot?: number };

  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Machine" WHERE id IN (${fromId}, ${toId}) ORDER BY id FOR UPDATE`;
    const [from, to] = await Promise.all([
      tx.machine.findUnique({ where: { id: fromId } }),
      tx.machine.findUnique({ where: { id: toId } }),
    ]);
    if (!from || !to) return { ok: false, message: "That listing no longer exists." };
    const fromImgs = (from.images as Img[] | null) ?? [];
    const idx = fromImgs.findIndex((i) => (photoId ? i.photoId === photoId : i.cloudinaryId === cloudinaryId));
    if (idx < 0) return { ok: false, message: "That photo isn't on this listing any more. Reload the page." };
    const [img] = fromImgs.splice(idx, 1);
    const toImgs = (to.images as Img[] | null) ?? [];
    const lastShot = Math.max(-1, ...toImgs.map((i) => i.shot ?? i.sortOrder ?? 0));
    const moved: Img = {
      ...img,
      primary: false,
      shot: lastShot + 1,
      role: img.role === "nameplate" && !toImgs.some((i) => i.role === "nameplate") ? "nameplate" : null,
    };
    await tx.machine.update({
      where: { id: fromId },
      data: { images: orderCaptureImages(fromImgs) as unknown as Prisma.InputJsonValue },
    });
    await tx.machine.update({
      where: { id: toId },
      data: { images: orderCaptureImages([...toImgs, moved]) as unknown as Prisma.InputJsonValue },
    });
    return { ok: true, slugs: [from.slug, to.slug] };
  });

  if (result.ok && "slugs" in result && result.slugs) {
    for (const slug of result.slugs) revalidatePath(`/inventory/${slug}`);
    revalidatePath("/inventory");
    revalidatePath("/admin", "layout");
  }
  return { ok: result.ok, message: result.message };
}

/** Toggle whether a listing is pinned to the homepage. */
export async function updateMachineFeatured(id: number, featured: boolean) {
  await requireAdmin();

  await prisma.machine.update({
    where: { id },
    data: { featured },
  });

  revalidatePath("/");
}

const saleSchema = z.object({
  soldTo: z.string().min(1, "Buyer name is required"),
  soldEmail: z.string().email("Valid email required").optional().or(z.literal("")),
  salePrice: z.preprocess(
    (v) => (v === "" || v === null ? null : Number(v)),
    z.number().positive().nullable()
  ),
  soldNotes: z.string().optional(),
});

export type SaleFormState = {
  success: boolean;
  errors?: Record<string, string[]>;
  message?: string;
};

export async function recordSale(
  id: number,
  _prev: SaleFormState,
  formData: FormData
): Promise<SaleFormState> {
  await requireAdmin();

  const parsed = saleSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    return { success: false, errors: parsed.error.flatten().fieldErrors };
  }

  const { soldTo, salePrice, soldNotes } = parsed.data;

  const machine = await prisma.machine.update({
    where: { id },
    data: {
      status: "SOLD",
      soldAt: new Date(),
      soldTo,
      salePrice,
      soldNotes: soldNotes || null,
    },
  });

  revalidatePath("/inventory");
  revalidatePath(`/inventory/${machine.slug}`);
  revalidatePath("/admin", "layout");
  revalidatePath("/");

  return { success: true };
}

const updateSaleSchema = z.object({
  soldTo: z.string().min(1, "Buyer name is required"),
  soldAt: z.string().min(1, "Sold date is required"),
  salePrice: z.preprocess(
    (v) => (v === "" || v === null ? null : Number(v)),
    z.number().positive().nullable()
  ),
  soldNotes: z.string().optional(),
});

export async function updateSaleDetails(
  id: number,
  _prev: SaleFormState,
  formData: FormData
): Promise<SaleFormState> {
  await requireAdmin();

  const parsed = updateSaleSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    return { success: false, errors: parsed.error.flatten().fieldErrors };
  }

  const { soldTo, soldAt, salePrice, soldNotes } = parsed.data;

  const machine = await prisma.machine.update({
    where: { id },
    data: {
      soldTo,
      soldAt: new Date(soldAt),
      salePrice,
      soldNotes: soldNotes || null,
    },
  });

  revalidatePath("/admin/sold");
  revalidatePath(`/inventory/${machine.slug}`);

  return { success: true };
}

export async function deleteMachine(id: number) {
  await requireAdmin();

  const machine = await prisma.machine.findUnique({ where: { id } });
  if (!machine) return;

  await prisma.machine.delete({ where: { id } });

  revalidatePath("/inventory");
  revalidatePath(`/inventory/${machine.slug}`);
  revalidatePath("/");
}

/**
 * Photos sent from the phone while the edit page was open aren't in the form,
 * and saving would drop them. Keep any phone photo the page never loaded,
 * after the form's own. A photo the page loaded and Dad removed stays removed.
 */
function keepLatePhonePhotos(submitted: MachineImage[], stored: unknown, seenField: FormDataEntryValue | null): MachineImage[] {
  if (typeof seenField !== "string") return submitted;
  let seen: string[];
  try {
    seen = JSON.parse(seenField);
  } catch {
    return submitted;
  }
  if (!Array.isArray(seen)) return submitted;
  const inForm = new Set(submitted.map((i) => i.photoId).filter(Boolean));
  const late = ((stored as MachineImage[] | null) ?? []).filter(
    (i) => i.photoId && !seen.includes(i.photoId) && !inForm.has(i.photoId)
  );
  if (!late.length) return submitted;
  return [...submitted, ...late].map((img, i) => ({ ...img, sortOrder: i }));
}
