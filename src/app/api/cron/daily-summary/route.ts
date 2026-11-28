import type { NextRequest } from "next/server";
import { sendDailySummary } from "@/lib/daily-summary";

export const dynamic = "force-dynamic";

/** Called once a day by Vercel Cron (see vercel.json). Vercel sends CRON_SECRET as a Bearer token. */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const result = await sendDailySummary();
  return Response.json(result, { status: result.sent ? 200 : 500 });
}
