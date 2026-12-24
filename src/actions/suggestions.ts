"use server";

import { prisma } from "@/lib/prisma";
import { Prisma } from "@/generated/prisma/client";
import { dedupeManufacturers, normalizeManufacturer } from "@/lib/manufacturers";

export interface FormSuggestions {
  manufacturers: string[];
  categories: string[];
  models: string[];
  categoriesByManufacturer: Record<string, string[]>;
  modelsByManufacturer: Record<string, string[]>;
}

export async function getFormSuggestions(): Promise<FormSuggestions> {
  const [mfgs, all] = await Promise.all([
    prisma.machine.findMany({
      select: { manufacturer: true },
      distinct: [Prisma.MachineScalarFieldEnum.manufacturer],
      orderBy: { manufacturer: "asc" },
    }),
    prisma.machine.findMany({
      select: { manufacturer: true, category: true, model: true },
    }),
  ]);

  const catSet = new Set<string>();
  const modelSet = new Set<string>();
  const catsByMfg: Record<string, Set<string>> = {};
  const modelsByMfg: Record<string, Set<string>> = {};

  // Group by the cleaned-up manufacturer name so aliases (AMP, TE...) share lists.
  for (const m of all) {
    const mfg = normalizeManufacturer(m.manufacturer);
    if (m.category) {
      catSet.add(m.category);
      if (!catsByMfg[mfg]) catsByMfg[mfg] = new Set();
      catsByMfg[mfg].add(m.category);
    }

    if (m.model) {
      modelSet.add(m.model);
      if (!modelsByMfg[mfg]) modelsByMfg[mfg] = new Set();
      modelsByMfg[mfg].add(m.model);
    }
  }

  const sort = (s: Set<string>) => [...s].sort((a, b) => a.localeCompare(b));

  return {
    manufacturers: dedupeManufacturers(mfgs.map((m) => m.manufacturer).filter(Boolean)),
    categories: sort(catSet),
    models: sort(modelSet),
    categoriesByManufacturer: Object.fromEntries(
      Object.entries(catsByMfg).map(([k, v]) => [k, sort(v)])
    ),
    modelsByManufacturer: Object.fromEntries(
      Object.entries(modelsByMfg).map(([k, v]) => [k, sort(v)])
    ),
  };
}
