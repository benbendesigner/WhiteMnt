"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const links = [
  {
    href: "/admin",
    label: "Listings",
    active: (p: string) => p === "/admin" || p.startsWith("/admin/machines"),
  },
  {
    href: "/admin/inquiries",
    label: "Inquiries",
    active: (p: string) => p.startsWith("/admin/inquiries"),
  },
  {
    href: "/admin/wanted",
    label: "Wanted",
    active: (p: string) => p.startsWith("/admin/wanted"),
  },
  {
    href: "/admin/sold",
    label: "Sold",
    active: (p: string) => p.startsWith("/admin/sold"),
  },
  {
    href: "/admin/newsletter",
    label: "Newsletter",
    active: (p: string) => p.startsWith("/admin/newsletter"),
  },
];

export default function AdminNav({ unreadInquiries = 0 }: { unreadInquiries?: number }) {
  const pathname = usePathname();

  return (
    <nav className="flex gap-1 text-sm">
      {links.map(({ href, label, active }) => (
        <Link
          key={href}
          href={href}
          className={cn(
            "flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors",
            active(pathname)
              ? "bg-foreground text-background"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          )}
        >
          {label}
          {href === "/admin/inquiries" && unreadInquiries > 0 && (
            <span
              className="min-w-5 rounded-full bg-destructive px-1.5 text-center text-[11px] leading-5 font-semibold text-white"
              aria-label={`${unreadInquiries} unread`}
            >
              {unreadInquiries}
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}
