"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ExternalLinkIcon,
  InboxIcon,
  LayoutListIcon,
  MailIcon,
  MapPinIcon,
  PlusIcon,
  ReceiptIcon,
  SearchIcon,
  SmartphoneIcon,
  SunIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const links = [
  { href: "/admin", label: "Today", icon: SunIcon, active: (p: string) => p === "/admin" },
  {
    href: "/admin/listings",
    label: "Listings",
    icon: LayoutListIcon,
    active: (p: string) => p.startsWith("/admin/listings") || (p.startsWith("/admin/machines") && p !== "/admin/machines/new"),
  },
  { href: "/admin/inquiries", label: "Inquiries", icon: InboxIcon, active: (p: string) => p.startsWith("/admin/inquiries") },
  { href: "/admin/leads", label: "Leads", icon: MapPinIcon, active: (p: string) => p.startsWith("/admin/leads") },
  { href: "/admin/wanted", label: "Wanted", icon: SearchIcon, active: (p: string) => p.startsWith("/admin/wanted") },
  { href: "/admin/sold", label: "Sales", icon: ReceiptIcon, active: (p: string) => p.startsWith("/admin/sold") },
  { href: "/admin/newsletter", label: "Newsletter", icon: MailIcon, active: (p: string) => p.startsWith("/admin/newsletter") },
  { href: "/admin/capture", label: "Phone capture", icon: SmartphoneIcon, active: (p: string) => p.startsWith("/admin/capture") },
];

/**
 * Admin navigation. A sidebar on large screens; on smaller ones the same
 * links sit in a scrolling row under a compact header.
 */
export default function AdminNav({
  unreadInquiries = 0,
  userName,
}: {
  unreadInquiries?: number;
  userName?: string | null;
}) {
  const pathname = usePathname();

  const items = links.map(({ href, label, icon: Icon, active }) => {
    const on = active(pathname);
    return (
      <Link
        key={href}
        href={href}
        aria-current={on ? "page" : undefined}
        className={cn(
          "flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-[14.5px] transition-colors",
          on ? "bg-foreground font-semibold text-background" : "font-medium text-foreground hover:bg-muted"
        )}
      >
        <Icon className="size-[18px] shrink-0" strokeWidth={2} aria-hidden />
        <span>{label}</span>
        {href === "/admin/inquiries" && unreadInquiries > 0 && (
          <span
            className={cn(
              "ml-auto min-w-5 rounded-full px-1.5 text-center text-xs leading-5 font-bold",
              on ? "bg-background text-foreground" : "bg-primary text-primary-foreground"
            )}
            aria-label={`${unreadInquiries} unread`}
          >
            {unreadInquiries}
          </span>
        )}
      </Link>
    );
  });

  const newListing = (
    <Link
      href="/admin/machines/new"
      className="flex h-11 shrink-0 items-center justify-center gap-2 rounded-control bg-primary px-4 text-[14.5px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
    >
      <PlusIcon className="size-[18px]" strokeWidth={2} aria-hidden />
      New listing
    </Link>
  );

  return (
    <>
      {/* Large screens: sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-62 shrink-0 flex-col gap-6 overflow-y-auto border-r border-border bg-card px-4 py-6 lg:flex">
        <Link href="/admin" className="flex flex-col gap-0.5 px-3 leading-tight">
          <span className="text-[19px] font-bold tracking-[-0.03em] text-foreground">Commission Partners</span>
          <span className="text-xs font-semibold text-muted-foreground">Admin</span>
        </Link>
        {newListing}
        <nav aria-label="Admin" className="flex flex-col gap-0.5">
          {items}
        </nav>
        <div className="mt-auto flex flex-col gap-1 border-t border-border pt-4 text-sm text-muted-foreground">
          <Link href="/" className="flex items-center gap-3 rounded-lg px-3 py-2 font-medium hover:bg-muted hover:text-foreground">
            <ExternalLinkIcon className="size-4" aria-hidden />
            View site
          </Link>
          <form action="/api/auth/signout" method="POST" className="flex items-center gap-1 px-3 py-1">
            {userName && <span className="truncate">{userName} ·</span>}
            <button type="submit" className="underline-offset-2 hover:text-destructive hover:underline">
              Sign out
            </button>
          </form>
        </div>
      </aside>

      {/* Smaller screens: compact header + scrolling nav */}
      <header className="sticky top-0 z-30 border-b border-border bg-card lg:hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <Link href="/admin" className="text-base font-bold tracking-[-0.03em] text-foreground">
            Commission Partners
          </Link>
          {newListing}
        </div>
        <nav aria-label="Admin" className="flex gap-1 overflow-x-auto px-3 pb-2 [scrollbar-width:none]">
          {items}
        </nav>
      </header>
    </>
  );
}
