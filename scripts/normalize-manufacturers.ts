/**
 * Merge duplicate manufacturer spellings on existing listings and wanted items.
 *
 *   npx tsx scripts/normalize-manufacturers.ts           # dry run: prints the plan, changes nothing
 *   npx tsx scripts/normalize-manufacturers.ts --apply   # writes the changes
 *
 * Uses DATABASE_URL from .env.local / .env. The merge rules live in
 * src/lib/manufacturers.ts (MANUFACTURER_ALIASES). Names that only differ
 * by case, spacing or punctuation are merged into their most-used spelling.
 * Names like "Unknown" are listed for hand review and never changed.
 */
import { config as loadEnv } from "dotenv";
import pg from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import {
  MANUFACTURER_ALIASES,
  NEEDS_REVIEW,
  manufacturerKey,
} from "../src/lib/manufacturers";

loadEnv({ path: ".env.local" });
loadEnv();

const APPLY = process.argv.includes("--apply");

function aliasFor(name: string): string | undefined {
  const k = name.trim().replace(/\s+/g, " ").replace(/\s*\/\s*/g, "/").toLowerCase();
  return MANUFACTURER_ALIASES[k];
}

async function main() {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL! });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

  const [machineGroups, wantedGroups] = await Promise.all([
    prisma.machine.groupBy({ by: ["manufacturer"], _count: { _all: true } }),
    prisma.wantedItem.groupBy({ by: ["manufacturer"], _count: { _all: true } }),
  ]);

  const counts = new Map<string, { machines: number; wanted: number }>();
  for (const g of machineGroups) {
    counts.set(g.manufacturer, { machines: g._count._all, wanted: 0 });
  }
  for (const g of wantedGroups) {
    const c = counts.get(g.manufacturer) ?? { machines: 0, wanted: 0 };
    c.wanted = g._count._all;
    counts.set(g.manufacturer, c);
  }

  // Most-used spelling for each loose key (for case/punctuation-only dupes).
  const bestByKey = new Map<string, string>();
  for (const [name, c] of counts) {
    const key = manufacturerKey(name);
    const best = bestByKey.get(key);
    const total = c.machines + c.wanted;
    const bestTotal = best ? counts.get(best)!.machines + counts.get(best)!.wanted : -1;
    if (total > bestTotal) bestByKey.set(key, name);
  }

  const plan: { from: string; to: string; machines: number; wanted: number }[] = [];
  const review: string[] = [];
  for (const [name, c] of counts) {
    if (NEEDS_REVIEW.has(name.trim().toLowerCase())) {
      review.push(`${name} (${c.machines} listings, ${c.wanted} wanted)`);
      continue;
    }
    const to = aliasFor(name) ?? bestByKey.get(manufacturerKey(name))!;
    if (to !== name) plan.push({ from: name, to, ...c });
  }
  plan.sort((a, b) => a.to.localeCompare(b.to) || b.machines - a.machines);

  console.log(`\nManufacturer cleanup ${APPLY ? "(APPLYING)" : "(dry run, nothing will change)"}\n`);
  if (plan.length === 0) console.log("No duplicate spellings found.");
  for (const p of plan) {
    console.log(`  "${p.from}" -> "${p.to}"   ${p.machines} listings, ${p.wanted} wanted`);
  }
  if (review.length) {
    console.log("\nLeft alone, fix by hand in the admin:");
    for (const r of review) console.log(`  ${r}`);
  }

  if (APPLY && plan.length) {
    await prisma.$transaction(async (tx) => {
      for (const p of plan) {
        await tx.machine.updateMany({ where: { manufacturer: p.from }, data: { manufacturer: p.to } });
        await tx.wantedItem.updateMany({ where: { manufacturer: p.from }, data: { manufacturer: p.to } });
      }
      await tx.auditLog.create({
        data: {
          userEmail: "script",
          userName: "normalize-manufacturers",
          action: "manufacturers.normalize",
          entityType: "Machine",
          details: plan,
        },
      });
    });
    console.log(`\nDone. ${plan.length} spellings merged.`);
    console.log("Pages refresh on the next visit (inventory is dynamic).");
  } else if (plan.length) {
    console.log("\nRun again with --apply to make these changes.");
  }

  await prisma.$disconnect();
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
