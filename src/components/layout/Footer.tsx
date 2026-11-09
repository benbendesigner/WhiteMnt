import Link from "next/link";
import { Separator } from "@/components/ui/separator";
import { MapPinIcon } from "lucide-react";
import { SITE_NAME } from "@/lib/constants";
import { team } from "@/lib/team";

export default function Footer() {
  return (
    <footer className="border-t border-foreground/10 bg-foreground text-background/70">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-[1.2fr_0.8fr_2fr]">
          <div>
            <p className="text-xs font-black tracking-wide text-primary">{SITE_NAME}</p>
            <p className="mt-2 text-sm leading-relaxed opacity-60">
              Buyers and resellers of quality used wire processing equipment.
            </p>
            <p className="mt-3 flex items-center gap-1.5 text-xs opacity-50">
              <MapPinIcon className="size-3 shrink-0" />
              New England &mdash; Shipping Worldwide
            </p>
          </div>

          <div>
            <p className="text-xs font-bold opacity-40">
              Quick Links
            </p>
            <ul className="mt-3 space-y-2 text-sm">
              {[
                { href: "/inventory", label: "Inventory" },
                { href: "/#about", label: "About Us" },
                { href: "/contact", label: "Contact" },
              ].map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="opacity-60 transition-opacity hover:opacity-100">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="sm:col-span-2 lg:col-span-1">
            <p className="text-xs font-bold opacity-40">Contact</p>
            <div className="mt-3 grid gap-6 sm:grid-cols-2">
              {team.map((person) => (
                <div key={person.name}>
                  <p className="text-sm font-semibold text-background/90">{person.name}</p>
                  <ul className="mt-2 space-y-1.5 text-sm">
                    {person.contacts.map((c) => (
                      <li key={c.href}>
                        <a
                          href={c.href}
                          {...(c.external && { target: "_blank", rel: "noopener noreferrer" })}
                          className="flex items-center gap-2 opacity-60 transition-opacity hover:opacity-100"
                        >
                          <c.icon className="size-3.5 shrink-0" aria-hidden />
                          <span className="sr-only">{c.label}: </span>
                          {c.value}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>

        <Separator className="my-8 opacity-10" />

        <p className="text-center text-xs opacity-30">
          &copy; {new Date().getFullYear()} {SITE_NAME}. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
