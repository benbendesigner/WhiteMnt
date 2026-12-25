import Link from "next/link";
import { DownloadIcon } from "lucide-react";
import { importClosing, importLeads } from "@/actions/leads";
import ClosingList from "@/components/admin/ClosingList";
import ImportCsvButton from "@/components/admin/ImportCsvButton";
import LeadsBrowser from "@/components/admin/LeadsBrowser";
import { Button } from "@/components/ui/Button";
import { saleIsOver, type ClosingMachine, type ClosingRow } from "@/lib/closing";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";

export const metadata = { title: "Leads" };

export default async function AdminLeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const closing = (await searchParams).view === "closing";
  const [shopCount, closingCount] = await Promise.all([prisma.lead.count(), prisma.closingBusiness.count()]);

  const views = [
    { href: "/admin/leads", label: "Shops", count: shopCount, on: !closing },
    { href: "/admin/leads?view=closing", label: "Closing or sold", count: closingCount, on: closing },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <h1 className="text-[32px] font-bold tracking-[-0.035em] text-foreground">Leads</h1>
          <nav aria-label="Lead lists" className="flex rounded-control border border-border bg-card p-0.5 text-sm">
            {views.map((v) => (
              <Link
                key={v.href}
                href={v.href}
                aria-current={v.on ? "page" : undefined}
                className={cn(
                  "rounded-control px-3.5 py-1.5 font-semibold transition-colors",
                  v.on ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {v.label} <span className="ml-0.5 text-xs tabular-nums opacity-70">{v.count}</span>
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex gap-2">
          <ImportCsvButton key={closing ? "closing" : "shops"} action={closing ? importClosing : importLeads} label={closing ? "Import auction sheet" : "Import CSV"} />
          {!closing && shopCount > 0 && (
            <Button size="sm" variant="outline" render={<a href="/api/admin/export/leads" />}>
              <DownloadIcon className="mr-1 size-4" />
              Export CSV
            </Button>
          )}
        </div>
      </div>
      {closing ? <Closing /> : <Shops />}
    </div>
  );
}

const emptyClass =
  "rounded-xl border border-dashed border-border bg-card px-4 py-12 text-center text-sm text-muted-foreground";

async function Shops() {
  const leads = await prisma.lead.findMany({ omit: { key: true, createdAt: true }, orderBy: { name: "asc" } });
  if (!leads.length) return <p className={emptyClass}>No leads yet. Use Import CSV to load your shop list.</p>;
  return (
    <LeadsBrowser
      leads={leads.map((l) => ({
        ...l,
        checkedOn: l.checkedOn?.toISOString().slice(0, 10) ?? null,
        outreachAt: l.outreachAt?.toISOString() ?? null,
      }))}
    />
  );
}

async function Closing() {
  const [found, shops] = await Promise.all([
    prisma.closingBusiness.findMany({ omit: { key: true }, orderBy: [{ closesOn: "asc" }, { name: "asc" }] }),
    prisma.lead.findMany({
      where: { checkStatus: "closed" },
      select: { id: true, name: true, city: true, state: true, checkNote: true },
      orderBy: { name: "asc" },
    }),
  ]);
  const businesses: ClosingRow[] = found.map((b) => ({
    ...b,
    machines: b.machines as ClosingMachine[],
    closesOn: b.closesOn?.toISOString().slice(0, 10) ?? null,
    importedAt: b.importedAt.toISOString(),
    outreachAt: b.outreachAt?.toISOString() ?? null,
  }));

  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const over = businesses.filter((b) => saleIsOver(b, today));
  const upcoming = businesses.filter((b) => !over.includes(b));
  const imported = found.reduce<Date | null>((d, b) => (!d || b.importedAt > d ? b.importedAt : d), null);

  return (
    <div className="flex flex-col gap-8">
      {businesses.length === 0 ? (
        <p className={emptyClass}>
          No closing businesses yet. In the auction sheet, open the Machines tab and choose File, Download, CSV. Then use Import auction sheet.
        </p>
      ) : (
        <>
          <Section
            title="Selling now"
            about={`Businesses closing or selling off machinery, soonest first. Bids are from the auction sheet as of ${imported!.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" })}; import it again to refresh them.`}
          >
            {upcoming.length ? <ClosingList businesses={upcoming} over={false} /> : <p className={emptyClass}>No open sales right now.</p>}
          </Section>
          {over.length > 0 && (
            <Section title="Sale over" about="Unsold machines may still be available from the seller.">
              <ClosingList businesses={over} over />
            </Section>
          )}
        </>
      )}
      {shops.length > 0 && (
        <Section title="Closed, moved or acquired" about="From your shop list. Some of these happened years ago, so check before calling.">
          <ul className="rounded-xl border border-border bg-card text-sm">
            {shops.map((s) => (
              <li key={s.id} className="grid gap-x-5 gap-y-0.5 border-b border-border px-4 py-3 last:border-b-0 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                <span>
                  <span className="font-semibold text-foreground">{s.name}</span>{" "}
                  <span className="text-muted-foreground">{s.city}, {s.state}</span>
                </span>
                <span className="text-foreground/80">{s.checkNote}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

function Section({ title, about, children }: { title: string; about: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="text-lg font-bold text-foreground">{title}</h2>
        <p className="text-sm text-muted-foreground">{about}</p>
      </div>
      {children}
    </section>
  );
}
