import type { Contact } from "@/lib/team";

export default function ContactLinks({ contacts, className = "" }: { contacts: Contact[]; className?: string }) {
  return (
    <ul className={`grid gap-x-6 gap-y-3 text-sm ${className}`}>
      {contacts.map((c) => (
        <li key={c.href}>
          <a
            href={c.href}
            {...(c.external && { target: "_blank", rel: "noopener noreferrer" })}
            className="group flex items-center gap-3"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
              <c.icon className="size-4" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block text-xs text-muted-foreground">{c.label}</span>
              <span className="block truncate font-medium text-foreground underline-offset-4 group-hover:text-primary group-hover:underline">
                {c.value}
              </span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
