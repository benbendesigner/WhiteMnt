import Link from "next/link";
import { cn } from "@/lib/utils";

interface SectionHeaderProps {
  eyebrow?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: { href: string; label: string };
  as?: "h1" | "h2";
  className?: string;
}

/** Eyebrow + title (+ optional "See all →" link) used to open every section. */
export default function SectionHeader({
  eyebrow,
  title,
  description,
  action,
  as: Heading = "h2",
  className,
}: SectionHeaderProps) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-x-4 gap-y-3", className)}>
      <div className="flex max-w-2xl flex-col gap-1.5 sm:gap-2.5">
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <Heading className="text-[30px] leading-[1.08] sm:text-[44px] sm:leading-[1.05]">{title}</Heading>
        {description && (
          <p className="text-base leading-relaxed text-foreground/80">{description}</p>
        )}
      </div>
      {action && (
        <Link
          href={action.href}
          className="shrink-0 text-sm font-semibold whitespace-nowrap sm:text-[15px] text-primary transition-colors hover:text-foreground"
        >
          {action.label} →
        </Link>
      )}
    </div>
  );
}
