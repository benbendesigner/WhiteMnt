import Link from "next/link";
import Image from "next/image";
import {
  ArrowRightIcon,
  FileTextIcon,
  ImageIcon,
  InboxIcon,
  SearchXIcon,
  TagIcon,
} from "lucide-react";
import { cloudinaryUrl } from "@/lib/cloudinary";
import { cn } from "@/lib/utils";
import { ReadToggle, ReplyButton } from "@/components/admin/InquiryControls";
import SiteStats, { type Totals, type Region } from "@/components/admin/SiteStats";

type Row = {
  id: number;
  title: string;
  category: string;
  thumb: string | null;
  views: number;
  clicks: number;
  inquiries: number;
  missing: string[];
};

export type TodayData = {
  totals: { week: Totals; month: Totals };
  regions: { week: Region[]; month: Region[] };
  unread: number;
  latest: {
    id: number;
    name: string;
    email: string;
    machineId: number | null;
    machineName: string | null;
    message: string;
    read: boolean;
    createdAt: string;
  }[];
  draftCount: number;
  noPhotoCount: number;
  unknownMakerCount: number;
  trackingStarted: boolean;
  viewsNoInquiries: Row[];
  topPerformers: Row[];
  closestDrafts: Row[];
  zeroSearches: { query: string; n: number }[];
};

const card = "rounded-2xl border border-border bg-card";

/** The admin home: what needs doing, and how listings are performing. */
export default function TodayView({ data }: { data: TodayData }) {
  const today = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

  const attention = [
    {
      icon: InboxIcon,
      n: data.unread,
      label: data.unread === 1 ? "Unread inquiry" : "Unread inquiries",
      sub: data.latest[0]?.machineName ? `Latest: ${data.latest[0].machineName}` : "Replies from buyers",
      cta: "Open inbox",
      href: "/admin/inquiries?view=unread",
      tone: "primary" as const,
    },
    {
      icon: FileTextIcon,
      n: data.draftCount,
      label: data.draftCount === 1 ? "Draft to finish" : "Drafts to finish",
      sub: "Not on the site until published",
      cta: "Review drafts",
      href: "/admin/listings?tab=draft",
      tone: "ink" as const,
    },
    {
      icon: ImageIcon,
      n: data.noPhotoCount,
      label: "Active without photos",
      sub: "Listings with no photo get fewer clicks",
      cta: "Add photos",
      href: "/admin/listings?missing=photo",
      tone: "warn" as const,
    },
    {
      icon: TagIcon,
      n: data.unknownMakerCount,
      label: "Manufacturer “Unknown”",
      sub: "Hurts search and filters on the site",
      cta: "Fix names",
      href: "/admin/listings?missing=maker",
      tone: "warn" as const,
    },
  ];

  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-7">
      <header className="flex flex-col gap-1">
        <span className="text-xs font-semibold text-muted-foreground">{today}</span>
        <h1 className="text-[32px] font-bold tracking-[-0.035em] text-foreground">Today</h1>
      </header>

      <SiteStats week={data.totals.week} month={data.totals.month} regions={data.regions} />

      <section aria-labelledby="attention" className="flex flex-col gap-3">
        <h2 id="attention" className="text-base font-semibold">Needs attention</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {attention.map((a) => (
            <Link
              key={a.label}
              href={a.href}
              className={cn(card, "group flex flex-col gap-2.5 p-5 transition-shadow hover:shadow-[0_8px_24px_rgba(14,17,22,0.08)]")}
            >
              <span className="flex items-center justify-between">
                <span
                  className={cn(
                    "flex size-9 items-center justify-center rounded-lg bg-background",
                    a.tone === "primary" && "text-primary",
                    a.tone === "warn" && "text-highlight"
                  )}
                >
                  <a.icon className="size-[18px]" aria-hidden />
                </span>
                <ArrowRightIcon className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
              </span>
              <span className="text-[34px] leading-none font-bold tracking-[-0.03em] tabular-nums">{a.n}</span>
              <span className="flex flex-col gap-0.5">
                <span className="text-[15px] font-semibold">{a.label}</span>
                <span className="line-clamp-1 text-[13px] text-muted-foreground">{a.sub}</span>
              </span>
              <span className="mt-1 text-[13.5px] font-semibold text-primary">{a.cta}</span>
            </Link>
          ))}
        </div>
      </section>

      <div className="grid items-start gap-4 lg:grid-cols-3">
        <section aria-labelledby="no-inq" className={cn(card, "overflow-hidden lg:col-span-2")}>
          <div className="flex flex-col gap-0.5 px-4 pt-4 pb-3">
            <h2 id="no-inq" className="text-base font-semibold">Getting views, no inquiries</h2>
            <p className="text-[13px] text-muted-foreground">
              Often a sign the price, photos or description need work.
            </p>
          </div>
          {data.viewsNoInquiries.length ? (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="text-xs font-semibold text-muted-foreground">
                    <th scope="col" className="px-4 py-2 text-left">Listing</th>
                    <th scope="col" className="px-4 py-2 text-right">Views</th>
                    <th scope="col" className="px-4 py-2 text-right">Clicks</th>
                    <th scope="col" className="px-4 py-2"><span className="sr-only">Action</span></th>
                  </tr>
                </thead>
                <tbody>
                  {data.viewsNoInquiries.map((r) => (
                    <tr key={r.id} className="border-t border-border">
                      <td className="px-4 py-3"><ListingCell row={r} /></td>
                      <td className="px-4 py-3 text-right tabular-nums">{r.views}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{r.clicks}</td>
                      <td className="px-4 py-3 text-right">
                        <Link href={`/admin/machines/${r.id}`} className="text-[13.5px] font-semibold whitespace-nowrap text-primary hover:text-foreground">
                          Review listing
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>
              {data.trackingStarted
                ? "Nothing here yet. Listings show up once they have 10+ views and no inquiries."
                : "Tracking started recently. This fills in as visitors browse listings."}
            </Empty>
          )}
        </section>

        <section aria-labelledby="latest" className={cn(card, "flex flex-col gap-3 p-5")}>
          <div className="flex items-baseline justify-between">
            <h2 id="latest" className="text-base font-semibold">Latest inquiries</h2>
            <Link href="/admin/inquiries" className="text-[13.5px] font-semibold text-primary hover:text-foreground">
              Inbox
            </Link>
          </div>
          {data.latest.length ? (
            data.latest.map((i) => (
              <article
                key={i.id}
                className={cn(
                  "flex flex-col gap-1.5 rounded-xl border p-3.5",
                  i.read ? "border-border bg-background" : "border-primary/25 bg-primary/5"
                )}
              >
                <p className="flex items-center gap-2 text-[14.5px] font-semibold">
                  {!i.read && <span className="size-2 rounded-full bg-primary" aria-label="Unread" />}
                  {i.name}
                </p>
                <p className="text-xs text-muted-foreground">
                  {i.machineName ? `Re: ${i.machineName} · ` : ""}
                  {new Date(i.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                </p>
                <p className="line-clamp-3 text-sm leading-snug">{i.message}</p>
                <div className="mt-1 flex gap-1">
                  <ReplyButton
                    id={i.id}
                    read={i.read}
                    email={i.email}
                    subject={i.machineName ? `Re: ${i.machineName}` : "Your inquiry to Commission Partners"}
                  />
                  <ReadToggle id={i.id} read={i.read} />
                </div>
              </article>
            ))
          ) : (
            <p className="text-sm text-muted-foreground">No inquiries yet.</p>
          )}
        </section>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-3">
        <section aria-labelledby="zero" className={cn(card, "flex flex-col gap-3 p-5")}>
          <div className="flex flex-col gap-0.5">
            <h2 id="zero" className="flex items-center gap-2 text-base font-semibold">
              <SearchXIcon className="size-[18px] text-muted-foreground" aria-hidden />
              Searched, not found
            </h2>
            <p className="text-[13px] text-muted-foreground">People who searched, last 30 days. Sourcing ideas.</p>
          </div>
          {data.zeroSearches.length ? (
            <ul className="flex flex-wrap gap-2">
              {data.zeroSearches.map((s) => (
                <li key={s.query} className="flex items-center gap-2 rounded-full border border-border bg-background py-1.5 pr-2 pl-3.5 text-sm">
                  {s.query}
                  <span className="rounded-full bg-card px-2 text-xs font-bold tabular-nums text-muted-foreground">{s.n}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No empty searches yet.</p>
          )}
        </section>

        <section aria-labelledby="top" className={cn(card, "p-5 pb-2")}>
          <h2 id="top" className="mb-2 text-base font-semibold">Top performers</h2>
          {data.topPerformers.length ? (
            <ul>
              {data.topPerformers.map((r) => (
                <li key={r.id} className="flex items-center gap-3 border-t border-border py-3">
                  <ListingCell row={r} sub={`${r.views} views · ${r.inquiries} inquir${r.inquiries === 1 ? "y" : "ies"}`} />
                  <span className="ml-auto rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary tabular-nums">
                    {((r.inquiries / r.views) * 100).toFixed(1)}%
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="pb-3 text-sm text-muted-foreground">Shows listings with 10+ views that brought inquiries.</p>
          )}
        </section>

        <section aria-labelledby="drafts" className={cn(card, "p-5 pb-2")}>
          <div className="mb-2 flex items-baseline justify-between">
            <h2 id="drafts" className="text-base font-semibold">Drafts closest to ready</h2>
            <Link href="/admin/listings?tab=draft" className="text-[13.5px] font-semibold text-primary hover:text-foreground">
              All drafts
            </Link>
          </div>
          {data.closestDrafts.length ? (
            <ul>
              {data.closestDrafts.map((r) => (
                <li key={r.id} className="flex items-center gap-3 border-t border-border py-3">
                  <ListingCell
                    row={r}
                    sub={r.missing.length ? `Missing: ${r.missing.join(", ").toLowerCase()}` : "Ready to publish"}
                    subClass={r.missing.length ? "text-highlight" : "text-primary"}
                  />
                  <Link href={`/admin/machines/${r.id}`} className="ml-auto text-[13.5px] font-semibold text-primary hover:text-foreground">
                    Finish
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="pb-3 text-sm text-muted-foreground">No drafts.</p>
          )}
        </section>
      </div>
    </div>
  );
}

function ListingCell({ row, sub, subClass }: { row: Row; sub?: string; subClass?: string }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <span className="relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground">
        {row.thumb ? (
          <Image
            src={cloudinaryUrl(row.thumb, { width: 80, height: 80, crop: "fill" })}
            alt=""
            fill
            sizes="40px"
            className="object-cover"
          />
        ) : (
          <ImageIcon className="size-4" aria-hidden />
        )}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <Link href={`/admin/machines/${row.id}`} className="line-clamp-1 text-sm font-semibold text-foreground hover:text-primary">
          {row.title}
        </Link>
        <span className={cn("line-clamp-1 text-[12.5px] text-muted-foreground", subClass)}>{sub ?? row.category}</span>
      </span>
    </span>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="border-t border-border px-4 py-8 text-center text-sm text-muted-foreground">{children}</p>;
}
