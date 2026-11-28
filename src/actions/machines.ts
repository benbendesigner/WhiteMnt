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
  title: z.string().min(1, "Title is required"),
  manufacturer: z.string().min(1, "Manufacturer is required"),
  category: z.string().min(1, "Category is required"),
  model: z.string().optional(),
  serialNumber: z.string().optional(),
  condition: z.enum(["NEW", "USED", "REFURBISHED", "PARTS_ONLY"]),
  quantity: z.coerce.number().int().min(1).default(1),
  description: z.string().min(1, "Description is required"),
  price: z.preprocess(
    (v) => (v === "" || v === null ? null : Number(v)),
    z.number().positive().nullable()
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
    data.manufacturer = await canonicalManufacturer(data.manufacturer);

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
    data.manufacturer = await canonicalManufacturer(data.manufacturer);

    const existing = await prisma.machine.findUnique({ where: { id } });
    if (!existing) return { success: false, message: "Machine not found" };

    await prisma.machine.update({
      where: { id },
      data: { ...data, specs: specs ?? undefined, images: images ?? [] },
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

export async function updateMachineStatus(id: number, status: ListingStatus) {
  await requireAdmin();

  const machine = await prisma.machine.update({
    where: { id },
    data: { status },
  });

  revalidatePath("/inventory");
  revalidatePath(`/inventory/${machine.slug}`);
  revalidatePath("/");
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
  if (!ids.length) return;

  const data: { status?: ListingStatus; featured?: boolean; category?: string } = {};
  if (change.status) data.status = change.status;
  if (typeof change.featured === "boolean") data.featured = change.featured;
  if (change.category?.trim()) data.category = change.category.trim();
  if (!Object.keys(data).length) return;

  await prisma.machine.updateMany({ where: { id: { in: ids } }, data });

  revalidatePath("/inventory", "layout");
  revalidatePath("/");
  revalidatePath("/admin", "layout");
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

/** Delete several listings at once from the admin Listings table. Can't be undone. */
export async function bulkDeleteMachines(ids: number[]) {
  await requireAdmin();
  if (!ids.length) return;
  await prisma.machine.deleteMany({ where: { id: { in: ids } } });
  revalidatePath("/inventory", "layout");
  revalidatePath("/");
  revalidatePath("/admin", "layout");
}

export async function deleteMachine(id: number) {
  await requireAdmin();

  const machine = await prisma.machine.findUnique({ where: { id } });
  if (!machine) return;

  await prisma.machine.delete({ where: { id } });

  revalidatePath("/inventory");
  revalidatePath(`/inventory/${machine.slug}`);
  revalidatePath("/");
  revalidatePath("/admin", "layout");
}
