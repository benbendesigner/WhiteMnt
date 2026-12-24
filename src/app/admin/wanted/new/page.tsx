import WantedForm from "@/components/admin/WantedForm";
import { prisma } from "@/lib/prisma";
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

export default async function NewWantedPage() {
  const names = await wantedSuggestions();
  return (
    <div className="max-w-xl">
      <h1 className="mb-6 text-xl font-bold tracking-tight text-foreground">Add wanted item</h1>
      <WantedForm {...names} />
    </div>
  );
}
