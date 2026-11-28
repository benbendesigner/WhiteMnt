import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";

/**
 * Listing performance tracking. Events live in the ListingEvent table and are
 * written with plain SQL so this file doesn't depend on a regenerated Prisma
 * client.
 *
 * Privacy: nothing personal is stored. A visitor is a hash of their IP address
 * and browser plus today's date and a server secret, so the same person gets a
 * different id each day and the id can't be turned back into an IP.
 */

export const EVENT_TYPES = [
  "view",
  "card_click",
  "quote_open",
  "call_click",
  "share",
  "copy_link",
  "copy_text",
  "search_zero",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const SOURCES = ["home", "inventory", "listing", "other"] as const;
export type Source = (typeof SOURCES)[number];

const BOT_UA = /bot|crawl|spider|slurp|facebookexternalhit|preview|headless|lighthouse|pingdom|monitor|curl|wget|python|axios|node-fetch/i;

export function isBot(userAgent: string | null) {
  return !userAgent || BOT_UA.test(userAgent);
}

export function visitorIdFor(ip: string, userAgent: string) {
  const day = new Date().toISOString().slice(0, 10);
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET ?? "cp";
  return createHash("sha256").update(`${secret}|${day}|${ip}|${userAgent}`).digest("hex").slice(0, 32);
}

/** Most events a single visitor can record in a day; anything past this is noise. */
const DAILY_CAP = 300;

/**
 * Store one event. Views count once per visitor per listing per day, and a
 * new unique view also bumps Machine.views so the existing column stays useful.
 */
export async function recordEvent(e: {
  type: EventType;
  visitorId: string;
  machineId?: number | null;
  source?: Source | null;
  query?: string | null;
  country?: string | null;
  region?: string | null;
}) {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const [{ n }] = await prisma.$queryRaw<{ n: number }[]>`
    SELECT COUNT(*)::int AS n FROM "ListingEvent"
    WHERE "visitorId" = ${e.visitorId} AND "createdAt" > ${since}`;
  if (n >= DAILY_CAP) return;

  if (e.type === "view" || e.type === "search_zero") {
    const [{ dup }] = await prisma.$queryRaw<{ dup: number }[]>`
      SELECT COUNT(*)::int AS dup FROM "ListingEvent"
      WHERE "visitorId" = ${e.visitorId} AND "type" = ${e.type} AND "createdAt" > ${since}
        AND "machineId" IS NOT DISTINCT FROM ${e.machineId ?? null}
        AND "query" IS NOT DISTINCT FROM ${e.query ?? null}`;
    if (dup > 0) return;
  }

  await prisma.$executeRaw`
    INSERT INTO "ListingEvent" ("machineId", "type", "source", "query", "visitorId", "country", "region")
    VALUES (${e.machineId ?? null}, ${e.type}, ${e.source ?? null}, ${e.query ?? null}, ${e.visitorId},
            ${e.country ?? null}, ${e.region ?? null})`;

  if (e.type === "view" && e.machineId) {
    await prisma.machine.update({ where: { id: e.machineId }, data: { views: { increment: 1 } } }).catch(() => {});
  }
}

export type ListingStats = {
  views: number;
  clicks: number;
  quotes: number;
  calls: number;
  copies: number;
};

/** Per-listing totals for the admin table. Unique visitors for views, raw counts otherwise. */
export async function getListingStats(): Promise<Record<number, ListingStats>> {
  let rows: { machineId: number; type: string; n: number }[] = [];
  try {
    rows = await prisma.$queryRaw`
      SELECT "machineId", "type", COUNT(*)::int AS n FROM "ListingEvent"
      WHERE "machineId" IS NOT NULL AND "type" <> 'search_zero'
      GROUP BY "machineId", "type"`;
  } catch {
    // Table not created yet (first deploy): show no stats rather than failing the page.
    return {};
  }

  const out: Record<number, ListingStats> = {};
  for (const r of rows) {
    const s = (out[r.machineId] ??= { views: 0, clicks: 0, quotes: 0, calls: 0, copies: 0 });
    if (r.type === "view") s.views += r.n;
    else if (r.type === "card_click") s.clicks += r.n;
    else if (r.type === "quote_open") s.quotes += r.n;
    else if (r.type === "call_click") s.calls += r.n;
    else if (r.type === "share" || r.type === "copy_link" || r.type === "copy_text") s.copies += r.n;
  }
  return out;
}

/** Searches on the inventory page that found nothing, most frequent first. */
export async function getZeroResultSearches(days = 30, limit = 12) {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  try {
    return await prisma.$queryRaw<{ query: string; n: number; last: Date }[]>`
      SELECT LOWER("query") AS query, COUNT(DISTINCT "visitorId")::int AS n, MAX("createdAt") AS last
      FROM "ListingEvent"
      WHERE "type" = 'search_zero' AND "query" IS NOT NULL AND "createdAt" > ${since}
      GROUP BY LOWER("query")
      ORDER BY n DESC, last DESC
      LIMIT ${limit}`;
  } catch {
    return [];
  }
}

export type SiteTotals = { views: number; visitors: number; clicks: number; quotes: number; calls: number; copies: number };

/**
 * Site-wide totals for the admin Today page, for the last `days` days.
 * Views are unique visitor-listing-days; visitors are distinct daily visitors.
 */
export async function getSiteTotals(days: number): Promise<SiteTotals> {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const out: SiteTotals = { views: 0, visitors: 0, clicks: 0, quotes: 0, calls: 0, copies: 0 };
  try {
    const rows = await prisma.$queryRaw<{ type: string; n: number }[]>`
      SELECT "type", COUNT(*)::int AS n FROM "ListingEvent"
      WHERE "createdAt" > ${since} AND "type" <> 'search_zero'
      GROUP BY "type"`;
    const [{ v }] = await prisma.$queryRaw<{ v: number }[]>`
      SELECT COUNT(DISTINCT "visitorId")::int AS v FROM "ListingEvent" WHERE "createdAt" > ${since}`;
    out.visitors = v;
    for (const r of rows) {
      if (r.type === "view") out.views += r.n;
      else if (r.type === "card_click") out.clicks += r.n;
      else if (r.type === "quote_open") out.quotes += r.n;
      else if (r.type === "call_click") out.calls += r.n;
      else out.copies += r.n;
    }
  } catch {
    // Table not there yet: zeros.
  }
  return out;
}

export type RegionCount = { country: string | null; region: string | null; visitors: number };

/** Where visitors were in the last `days` days: distinct daily visitors per country and region. */
export async function getTopRegions(days: number, limit = 8): Promise<RegionCount[]> {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  try {
    return await prisma.$queryRaw<RegionCount[]>`
      SELECT "country", "region", COUNT(DISTINCT "visitorId")::int AS visitors
      FROM "ListingEvent"
      WHERE "createdAt" > ${since} AND "country" IS NOT NULL
      GROUP BY "country", "region"
      ORDER BY visitors DESC
      LIMIT ${limit}`;
  } catch {
    return [];
  }
}
