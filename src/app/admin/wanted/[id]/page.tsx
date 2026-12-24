import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import WantedForm from "@/components/admin/WantedForm";
import { getFormSuggestions } from "@/actions/suggestions";
import { dedupeManufacturers } from "@/lib/manufacturers";

async function wantedSuggestions() {
  const [form, wanted] = await Promise.all([
    getFormSuggestions(),
    prisma.wantedItem.findMany({ select: { manufacturer: true, category: true } }),
  ]);
  return {
    manufacturers: dedupeManufacturers([...form.manufacturers, ...wanted.map((w) => w.manufacturer)]),
    categories: [...new Set([...form.categories, ...wanted.map((w) => w.category)].filter(Boolean))].sort(),
  };
}

export default async function EditWantedPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [item, names] = await Promise.all([
    prisma.wantedItem.findUnique({ where: { id: parseInt(id) } }),
    wantedSuggestions(),
  ]);
  if (!item) notFound();

  return (
    <div className="max-w-xl">
      <h1 className="mb-6 text-xl font-bold tracking-tight text-foreground">Edit: {item.title}</h1>
      <WantedForm item={item} {...names} />
    </div>
  );
}
