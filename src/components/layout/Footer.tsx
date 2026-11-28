import Link from "next/link";
import { SITE_NAME } from "@/lib/constants";
import NewsletterSignup from "@/components/home/NewsletterSignup";
import { team } from "@/lib/team";

const links = [
  { href: "/inventory", label: "Inventory" },
  { href: "/wanted", label: "Wanted" },
  { href: "/#about", label: "About" },
  { href: "/contact", label: "Contact" },
];

export default function Footer() {
  return (
    <footer className="bg-ink text-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-10 px-5 pt-12 pb-8 sm:gap-14 sm:px-8 sm:pt-18 sm:pb-10">
        <NewsletterSignup />

        <div className="grid gap-10 border-t border-white/18 pt-10 sm:grid-cols-2 lg:grid-cols-[1.2fr_0.8fr_2fr] lg:gap-12">
          <div className="flex flex-col gap-3">
            <span className="text-2xl font-bold tracking-[-0.035em]">{SITE_NAME}</span>
            <p className="max-w-xs text-[15px] leading-relaxed text-white/75">
              Buyers and resellers of quality used wire processing equipment.
            </p>
          </div>

          <nav aria-label="Footer" className="flex flex-col gap-3">
            <span className="text-xs font-semibold text-white/60">Quick links</span>
            <ul className="grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-1">
              {links.map((l) => (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    className="block py-1 text-[15px] font-medium text-white/80 transition-colors hover:text-white"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="flex flex-col gap-3 sm:col-span-2 lg:col-span-1">
            <span className="text-xs font-semibold text-white/60">Contact</span>
            <div className="grid gap-6 sm:grid-cols-2">
              {team.map((person) => (
                <div key={person.name} className="flex flex-col gap-1.5">
                  <span className="text-[15px] font-semibold text-white">{person.name}</span>
                  <ul className="flex flex-col">
                    {person.contacts.map((c) => (
                      <li key={c.href}>
                        <a
                          href={c.href}
                          {...(c.external && { target: "_blank", rel: "noopener noreferrer" })}
                          className="flex min-h-9 items-center gap-2 text-sm text-white/75 transition-colors hover:text-white"
                        >
                          <c.icon className="size-3.5 shrink-0" aria-hidden />
                          <span className="sr-only">{c.label}: </span>
                          <span className="truncate">{c.value}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-white/20 pt-6 text-xs font-semibold text-white/70 md:flex-row md:items-center md:justify-between">
          <span>New England — Buying, selling &amp; shipping worldwide</span>
          <span>&copy; {new Date().getFullYear()} {SITE_NAME}</span>
        </div>
      </div>
    </footer>
  );
}
