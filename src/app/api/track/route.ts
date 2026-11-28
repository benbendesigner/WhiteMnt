import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { EVENT_TYPES, SOURCES, isBot, recordEvent, visitorIdFor } from "@/lib/tracking";

const schema = z.object({
  type: z.enum(EVENT_TYPES),
  machineId: z.number().int().positive().optional(),
  source: z.enum(SOURCES).optional(),
  query: z.string().trim().min(1).max(120).optional(),
});

/**
 * Receives tracking beacons from the public site. Always answers 204 so a
 * tracking problem never shows up for a visitor.
 */
export async function POST(req: NextRequest) {
  const done = new NextResponse(null, { status: 204 });
  try {
    const ua = req.headers.get("user-agent");
    if (isBot(ua)) return done;

    // Don't count the team's own visits.
    const session = await auth();
    if (session?.user) return done;

    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return done;
    const e = parsed.data;
    if (e.type === "search_zero" ? !e.query : !e.machineId) return done;

    const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
    // Approximate location from Vercel's edge network. Only the country and
    // region codes are kept; the IP address is never stored.
    const code = (h: string, max: number) => {
      const v = req.headers.get(h)?.trim().toUpperCase() ?? "";
      return /^[A-Z0-9]{1,3}$/.test(v) && v.length <= max ? v : null;
    };
    await recordEvent({
      ...e,
      visitorId: visitorIdFor(ip, ua ?? ""),
      country: code("x-vercel-ip-country", 2),
      region: code("x-vercel-ip-country-region", 3),
    });
  } catch (err) {
    console.error("track:", err);
  }
  return done;
}
