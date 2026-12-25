"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { NOTES_MAX, type OutreachChange, type OutreachStamp, type Places } from "@/lib/leads";
import { csvToLeads } from "@/lib/leads-csv";
import { csvToClosing } from "@/lib/closing";
import placesJson from "@/data/northeast-places.json";

async function requireAdmin() {
  const session = await auth();
  if (!session?.user) throw new Error("Unauthorized");
  return session.user;
}

const outreachSchema = z.object({
  status: z.enum(["NOT_CONTACTED", "CONTACTED", "REPLIED", "NOT_A_FIT"]).optional(),
  notes: z.string().max(NOTES_MAX).optional(),
});

async function outreachData(change: OutreachChange) {
  const user = await requireAdmin();
  return { ...outreachSchema.parse(change), outreachAt: new Date(), outreachBy: user.name ?? user.email ?? null };
}

export async function updateLeadOutreach(id: number, change: OutreachChange): Promise<OutreachStamp> {
  const data = await outreachData(change);
  await prisma.lead.update({ where: { id: z.number().int().parse(id) }, data });
  revalidatePath("/admin/leads");
  return { outreachAt: data.outreachAt.toISOString(), outreachBy: data.outreachBy };
}

export async function updateClosingOutreach(id: number, change: OutreachChange): Promise<OutreachStamp> {
  const data = await outreachData(change);
  await prisma.closingBusiness.update({ where: { id: z.number().int().parse(id) }, data });
  revalidatePath("/admin/leads");
  return { outreachAt: data.outreachAt.toISOString(), outreachBy: data.outreachBy };
}

export type ImportResult = { ok: boolean; message: string };

/**
 * Loads a leads CSV. New ids are added. Leads already here get the file's shop
 * details, but keep the outreach status and notes saved on the site.
 */
export async function importLeads(formData: FormData): Promise<ImportResult> {
  await requireAdmin();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose a CSV file first." };

  const { leads, skipped, error } = csvToLeads(await file.text(), placesJson as unknown as Places);
  if (error) return { ok: false, message: error };

  const existing = new Set((await prisma.lead.findMany({ select: { key: true } })).map((l) => l.key));
  const fresh = leads.filter((l) => !existing.has(l.key));
  const known = leads.filter((l) => existing.has(l.key));

  if (fresh.length) await prisma.lead.createMany({ data: fresh, skipDuplicates: true });
  for (let i = 0; i < known.length; i += 20) {
    await Promise.all(
      known.slice(i, i + 20).map((l) => {
        const { key, ...rest } = l;
        const details: Partial<typeof rest> = { ...rest };
        delete details.status;
        delete details.notes;
        return prisma.lead.update({ where: { key }, data: details });
      })
    );
  }

  revalidatePath("/admin/leads");
  const parts = [`${fresh.length} added`, `${known.length} updated`];
  if (skipped.length) {
    parts.push(`${skipped.length} skipped: ${skipped.slice(0, 5).join(", ")}${skipped.length > 5 ? "…" : ""}`);
  }
  return { ok: leads.length > 0, message: `${parts.join(", ")}.` };
}

/**
 * Loads a CSV download of the auction sheet. Each seller's sale details and
 * machines are replaced by the file's; outreach status and notes are kept.
 */
export async function importClosing(formData: FormData): Promise<ImportResult> {
  await requireAdmin();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose a CSV file first." };

  const { businesses, error } = csvToClosing(await file.text());
  if (error) return { ok: false, message: error };

  const importedAt = new Date();
  await prisma.$transaction(
    businesses.map(({ key, ...details }) =>
      prisma.closingBusiness.upsert({
        where: { key },
        create: { key, ...details, importedAt },
        update: { ...details, importedAt },
      })
    )
  );
  revalidatePath("/admin/leads");
  const machines = businesses.reduce((n, b) => n + b.machines.length, 0);
  return { ok: true, message: `${businesses.length} businesses and ${machines} machine rows loaded.` };
}
