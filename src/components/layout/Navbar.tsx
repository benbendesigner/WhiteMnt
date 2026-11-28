"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MenuIcon, SearchIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Separator } from "@/components/ui/separator";
import { SITE_NAME } from "@/lib/constants";

const navLinks = [
  { href: "/inventory", label: "Inventory" },
  { href: "/wanted", label: "Wanted" },
  { href: "/#about", label: "About" },
  { href: "/contact", label: "Contact" },
];

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);

  // Publish the bar's height as --nav-h so other sticky elements (the
  // inventory toolbar and sidebar) can sit right under it.
  useEffect(() => {
    const el = barRef.current;
    if (!el) return;
    const root = document.documentElement;
    const set = () => root.style.setProperty("--nav-h", `${el.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <header className="sticky top-0 z-50">
      {/* Opaque, un-blurred background on purpose: Safari has long-standing
          rendering bugs with backdrop-filter inside a position:sticky element
          that can blank the bar out entirely. At 98% opacity the blur was not
          buying anything visually. */}
      <div ref={barRef} className="border-b border-border bg-background">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-5 py-3 sm:px-8">
          <Link href="/" className="flex flex-col gap-0.5 leading-tight">
            <span className="text-xl font-bold whitespace-nowrap tracking-[-0.035em] text-foreground sm:text-2xl">
              {SITE_NAME}
            </span>
            <span className="text-xs font-semibold text-muted-foreground">
              Wire Processing Equipment
            </span>
          </Link>

          <nav className="hidden items-center gap-9 lg:flex">
            {navLinks.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="text-[15px] font-medium text-foreground transition-colors hover:text-primary"
              >
                {l.label}
              </Link>
            ))}
          </nav>

          <div className="hidden items-center gap-3 lg:flex">
            <a
              href="tel:3153912534"
              className="text-[15px] font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              315-391-2534
            </a>
            <Button render={<Link href="/inventory" />}>
              Browse Inventory
            </Button>
          </div>

          <div className="flex items-center gap-2 lg:hidden">
            <Link
              href="/inventory"
              aria-label="Search inventory"
              className="flex size-11 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-accent"
            >
              <SearchIcon className="size-[18px]" strokeWidth={2} />
            </Link>
            <button
              aria-expanded={open}
              className="flex size-11 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-accent"
              onClick={() => setOpen(!open)}
              aria-label="Toggle menu"
            >
              {open ? <XIcon className="size-5" /> : <MenuIcon className="size-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile menu */}
      {open && (
        <div className="border-b border-border bg-background lg:hidden">
          <nav className="flex flex-col px-5 py-3">
            {navLinks.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className="py-3 text-base font-medium text-foreground transition-colors hover:text-primary"
              >
                {l.label}
              </Link>
            ))}
            <Separator className="my-2" />
            <Button className="mt-2" render={<Link href="/inventory" onClick={() => setOpen(false)} />}>
              Browse Inventory
            </Button>
          </nav>
        </div>
      )}
    </header>
  );
}
