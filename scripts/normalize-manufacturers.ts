/**
 * Merge the TE Connectivity / AMP / Tyco spellings on existing listings and
 * wanted items into one name, "TE Connectivity (AMP)".
 *
 *   npx tsx scripts/normalize-manufacturers.ts                  # dry run: prints the plan, changes nothing
 *   npx tsx scripts/normalize-manufacturers.ts --apply          # saves a backup file, then writes the changes
 *   npx tsx scripts/normalize-manufacturers.ts --revert <file>  # puts the original names back from a backup file
 *
 * Uses DATABASE_URL from .env.local / .env.
 *
 * Only the spellings in APPROVED_SPELLINGS are changed (case and spacing
 * don't matter). Every other manufacturer, "Unknown" included, is left alone.
 * Before writing, --apply saves each affected row's id and original
 * manufacturer to backups/manufacturer-cleanup-<time>.json.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { config as loadEnv } from "dotenv";
import pg from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { TE_CONNECTIVITY } from "../src/lib/manufacturers";

loadEnv({ path: ".env.local" });
loadEnv();

/** The spellings approved for this cleanup. Nothing else is touched. */
const APPROVED_SPELLINGS = [
  "AMP",
  "TE",
  "TE Connectivity",
  "TE Connectivity/AMP",
  "AMP/Tyco",
  "Tyco/TE",
  "AMP/Tyco/TE",
];

function key(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").replace(/\s*\/\s*/g, "/").toLowerCase();
}
const APPROVED = new Set(APPROVED_SPELLINGS.map(key));

type BackupRow = { table: "machine" | "wantedItem"; id: number; manufacturer: string };
type Backup = { createdAt: string; to: string; rows: BackupRow[] };

const args = process.argv.slice(2);
const APPLY = args.includes("--apply");
const revertIndex = args.indexOf("--revert");
const REVERT_FILE = revertIndex >= 0 ? args[revertIndex + 1] : undefined;

async function main() {
  if (revertIndex >= 0 && !REVERT_FILE) throw new Error("Give the backup file: --revert backups/<file>.json");
  if (APPLY && REVERT_FILE) throw new Error("Use --apply or --revert, not both.");

  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL! });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
  try {
    if (REVERT_FILE) await revert(prisma, REVERT_FILE);
    else await cleanup(prisma);
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

async function cleanup(prisma: PrismaClient) {
  const [machines, wanted] = await Promise.all([
    prisma.machine.findMany({ select: { id: true, manufacturer: true } }),
    prisma.wantedItem.findMany({ select: { id: true, manufacturer: true } }),
  ]);

  const rows: BackupRow[] = [
    ...machines.map((m) => ({ table: "machine" as const, ...m })),
    ...wanted.map((w) => ({ table: "wantedItem" as const, ...w })),
  ].filter((r) => APPROVED.has(key(r.manufacturer)) && r.manufacturer !== TE_CONNECTIVITY);

  const bySpelling = new Map<string, { machines: number; wanted: number }>();
  for (const r of rows) {
    const c = bySpelling.get(r.manufacturer) ?? { machines: 0, wanted: 0 };
    if (r.table === "machine") c.machines++;
    else c.wanted++;
    bySpelling.set(r.manufacturer, c);
  }

  console.log(`\nManufacturer cleanup ${APPLY ? "(APPLYING)" : "(dry run, nothing will change)"}\n`);
  if (rows.length === 0) {
    console.log("Nothing to change.");
    return;
  }
  const lines = [...bySpelling].sort((a, b) => b[1].machines - a[1].machines);
  for (const [from, c] of lines) {
    console.log(`  "${from}" -> "${TE_CONNECTIVITY}"   ${c.machines} listings, ${c.wanted} wanted`);
  }
  const listings = rows.filter((r) => r.table === "machine").length;
  console.log(`\n  Total: ${listings} listings, ${rows.length - listings} wanted items. All other manufacturers are left alone.`);

  if (!APPLY) {
    console.log("\nRun again with --apply to save a backup and make these changes.");
    return;
  }

  const backup: Backup = { createdAt: new Date().toISOString(), to: TE_CONNECTIVITY, rows };
  mkdirSync("backups", { recursive: true });
  const file = path.join("backups", `manufacturer-cleanup-${backup.createdAt.replace(/[:.]/g, "-")}.json`);
  writeFileSync(file, JSON.stringify(backup, null, 2));
  console.log(`\nBackup saved: ${file}`);

  const machineIds = rows.filter((r) => r.table === "machine").map((r) => r.id);
  const wantedIds = rows.filter((r) => r.table === "wantedItem").map((r) => r.id);
  await prisma.$transaction(async (tx) => {
    await tx.machine.updateMany({ where: { id: { in: machineIds } }, data: { manufacturer: TE_CONNECTIVITY } });
    await tx.wantedItem.updateMany({ where: { id: { in: wantedIds } }, data: { manufacturer: TE_CONNECTIVITY } });
    await tx.auditLog.create({
      data: {
        userEmail: "script",
        userName: "normalize-manufacturers",
        action: "manufacturers.normalize",
        entityType: "Machine",
        details: { backup: file, changed: Object.fromEntries(bySpelling) },
      },
    });
  });
  console.log(`Done. ${rows.length} rows changed. Undo with: npx tsx scripts/normalize-manufacturers.ts --revert ${file}`);
}

async function revert(prisma: PrismaClient, file: string) {
  const backup = JSON.parse(readFileSync(file, "utf8")) as Backup;
  console.log(`\nReverting ${backup.rows.length} rows from ${file}\n`);

  // Only rows still showing the merged name go back, so later edits in the admin are kept.
  let restored = 0;
  let skipped = 0;
  await prisma.$transaction(async (tx) => {
    for (const r of backup.rows) {
      const where = { id: r.id, manufacturer: backup.to };
      const data = { manufacturer: r.manufacturer };
      const res =
        r.table === "machine"
          ? await tx.machine.updateMany({ where, data })
          : await tx.wantedItem.updateMany({ where, data });
      if (res.count) restored++;
      else skipped++;
    }
    await tx.auditLog.create({
      data: {
        userEmail: "script",
        userName: "normalize-manufacturers",
        action: "manufacturers.revert",
        entityType: "Machine",
        details: { backup: file, restored, skipped },
      },
    });
  });
  console.log(`Done. ${restored} restored, ${skipped} skipped (deleted or edited since the cleanup).`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
