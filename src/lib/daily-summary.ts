import { prisma } from "@/lib/prisma";
import { getResend, CONTACT_EMAIL, CONTACT_FROM } from "@/lib/resend";
import { getSiteTotals, getTopRegions, getZeroResultSearches } from "@/lib/tracking";
import { regionLabel } from "@/lib/regions";
import { SITE_NAME } from "@/lib/constants";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.cpwireequipment.com").replace(/\/$/, "");

/** Who gets the daily summary. DAILY_SUMMARY_TO can hold several addresses, comma-separated. */
function recipients() {
  const raw = process.env.DAILY_SUMMARY_TO ?? CONTACT_EMAIL;
  return raw.split(",").map((s) => s.trim()).filter(Boolean);
}

type Viewed = { id: number; title: string; slug: string; views: number; inquiries: number };

/** Everything in the email, for the 24 hours before `now`. */
export async function buildDailySummary(now = new Date()) {
  const since = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const [totals, inquiries, zeroSearches, regionRows] = await Promise.all([
    getSiteTotals(1),
    prisma.contactInquiry.findMany({
      where: { createdAt: { gt: since } },
      orderBy: { createdAt: "desc" },
      select: { name: true, machineName: true, createdAt: true },
    }),
    getZeroResultSearches(1, 8),
    getTopRegions(1, 5),
  ]);
  const regions = regionRows.map((r) => ({ label: regionLabel(r.country, r.region), visitors: r.visitors }));

  let topViewed: Viewed[] = [];
  try {
    const rows = await prisma.$queryRaw<{ machineId: number; n: number }[]>`
      SELECT "machineId", COUNT(*)::int AS n FROM "ListingEvent"
      WHERE "type" = 'view' AND "machineId" IS NOT NULL AND "createdAt" > ${since}
      GROUP BY "machineId" ORDER BY n DESC LIMIT 10`;
    if (rows.length) {
      const ids = rows.map((r) => r.machineId);
      const [machines, inq] = await Promise.all([
        prisma.machine.findMany({ where: { id: { in: ids } }, select: { id: true, title: true, slug: true } }),
        prisma.contactInquiry.groupBy({
          by: ["machineId"],
          where: { machineId: { in: ids }, createdAt: { gt: since } },
          _count: { _all: true },
        }),
      ]);
      const byId = new Map(machines.map((m) => [m.id, m]));
      const inqBy = new Map(inq.map((g) => [g.machineId, g._count._all]));
      topViewed = rows
        .filter((r) => byId.has(r.machineId))
        .map((r) => ({ ...byId.get(r.machineId)!, views: r.n, inquiries: inqBy.get(r.machineId) ?? 0 }));
    }
  } catch {
    // Tracking table missing: no list.
  }

  return { since, now, totals: { ...totals, inquiries: inquiries.length }, inquiries, topViewed, zeroSearches, regions };
}

type Summary = Awaited<ReturnType<typeof buildDailySummary>>;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function renderDailySummary(s: Summary) {
  const day = s.now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "America/New_York" });
  const t = s.totals;
  const stats: [string, number][] = [
    ["Visitors", t.visitors],
    ["Listing views", t.views],
    ["Listing clicks", t.clicks],
    ["Quote forms opened", t.quotes],
    ["Call taps", t.calls],
    ["Inquiries", t.inquiries],
  ];

  const text = [
    `${SITE_NAME} — daily summary, ${day} (last 24 hours)`,
    "",
    ...stats.map(([k, v]) => `${k}: ${v}`),
    "",
    "Most viewed listings:",
    ...(s.topViewed.length
      ? s.topViewed.map((m) => `- ${m.title}: ${m.views} views${m.inquiries ? `, ${m.inquiries} inquiries` : ""} — ${SITE_URL}/inventory/${m.slug}`)
      : ["- No listing views yet."]),
    ...(s.regions.length ? ["", "Where visitors were:", ...s.regions.map((r) => `- ${r.label}: ${r.visitors}`)] : []),
    ...(s.inquiries.length
      ? ["", "New inquiries:", ...s.inquiries.map((i) => `- ${i.name}${i.machineName ? ` re: ${i.machineName}` : ""}`)]
      : []),
    ...(s.zeroSearches.length ? ["", "Searched but not found:", ...s.zeroSearches.map((z) => `- ${z.query}`)] : []),
    "",
    `Open admin: ${SITE_URL}/admin`,
  ].join("\n");

  const cell = "padding:10px 12px;border-bottom:1px solid #E3E5E8;font-size:14px;";
  const html = `<!doctype html><html><body style="margin:0;background:#F4F5F7;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#0E1116">
<div style="max-width:600px;margin:0 auto;padding:24px 16px">
  <p style="margin:0 0 4px;font-size:12px;font-weight:600;color:#5C6470">${esc(day)} · last 24 hours</p>
  <h1 style="margin:0 0 20px;font-size:24px;letter-spacing:-0.02em">${esc(SITE_NAME)} daily summary</h1>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#fff;border:1px solid #E3E5E8;border-radius:12px;border-collapse:separate;margin-bottom:20px">
    <tr>${stats
      .slice(0, 3)
      .map(([k, v]) => `<td style="padding:14px 16px;width:33%"><div style="font-size:12px;color:#5C6470;font-weight:600">${k}</div><div style="font-size:24px;font-weight:700">${v}</div></td>`)
      .join("")}</tr>
    <tr>${stats
      .slice(3)
      .map(([k, v]) => `<td style="padding:14px 16px;border-top:1px solid #E3E5E8"><div style="font-size:12px;color:#5C6470;font-weight:600">${k}</div><div style="font-size:24px;font-weight:700">${v}</div></td>`)
      .join("")}</tr>
  </table>
  <h2 style="margin:0 0 8px;font-size:16px">Most viewed listings</h2>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#fff;border:1px solid #E3E5E8;border-radius:12px;border-collapse:separate;margin-bottom:20px">
    ${
      s.topViewed.length
        ? s.topViewed
            .map(
              (m) => `<tr><td style="${cell}"><a href="${SITE_URL}/inventory/${esc(m.slug)}" style="color:#0E1116;font-weight:600;text-decoration:none">${esc(m.title)}</a></td><td style="${cell}text-align:right;white-space:nowrap;color:#5C6470">${m.views} views${m.inquiries ? ` · <b style="color:#1D6B48">${m.inquiries} inquir${m.inquiries === 1 ? "y" : "ies"}</b>` : ""}</td></tr>`
            )
            .join("")
        : `<tr><td style="${cell}color:#5C6470">No listing views in the last 24 hours.</td></tr>`
    }
  </table>
  ${
    s.regions.length
      ? `<h2 style="margin:0 0 8px;font-size:16px">Where visitors were</h2><p style="margin:0 0 20px;font-size:14px;line-height:1.6">${s.regions
          .map((r) => `${esc(r.label)} <span style="color:#5C6470">(${r.visitors})</span>`)
          .join(" · ")}</p>`
      : ""
  }
  ${
    s.inquiries.length
      ? `<h2 style="margin:0 0 8px;font-size:16px">New inquiries</h2><ul style="margin:0 0 20px;padding-left:20px;font-size:14px;line-height:1.6">${s.inquiries
          .map((i) => `<li>${esc(i.name)}${i.machineName ? ` <span style="color:#5C6470">re: ${esc(i.machineName)}</span>` : ""}</li>`)
          .join("")}</ul>`
      : ""
  }
  ${
    s.zeroSearches.length
      ? `<h2 style="margin:0 0 8px;font-size:16px">Searched but not found</h2><p style="margin:0 0 20px;font-size:14px;color:#5C6470">${s.zeroSearches.map((z) => esc(z.query)).join(" · ")}</p>`
      : ""
  }
  <a href="${SITE_URL}/admin" style="display:inline-block;background:#1D6B48;color:#fff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 20px;border-radius:999px">Open admin</a>
  <p style="margin:20px 0 0;font-size:12px;color:#5C6470">Bots and signed-in admins aren't counted. Views count each visitor once per listing per day.</p>
</div></body></html>`;

  return { subject: `${SITE_NAME}: ${t.views} views, ${t.inquiries} inquir${t.inquiries === 1 ? "y" : "ies"} in the last day`, text, html };
}

/** Build and send the summary. Returns what happened, for logs. */
export async function sendDailySummary() {
  const resend = getResend();
  if (!resend) return { sent: false, reason: "RESEND_API_KEY is not set" };
  const summary = await buildDailySummary();
  const { subject, text, html } = renderDailySummary(summary);
  const to = recipients();
  const result = await resend.emails.send({ from: CONTACT_FROM, to, subject, text, html });
  if (result.error) {
    console.error("daily summary email error:", result.error);
    return { sent: false, reason: result.error.message };
  }
  return { sent: true, to, views: summary.totals.views, inquiries: summary.totals.inquiries };
}
