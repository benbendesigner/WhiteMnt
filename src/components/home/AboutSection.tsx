import Image from "next/image";
import SectionHeader from "@/components/ui/SectionHeader";
import { team } from "@/lib/team";

export default function AboutSection() {
  return (
    <section id="about" className="scroll-mt-20 border-y border-border bg-card">
      <div className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-11 sm:gap-10 sm:px-8 sm:py-24">
        <SectionHeader
          eyebrow="Who we are"
          title={
            <>
              Talk to the people <br className="hidden sm:inline" />
              who know the machines.
            </>
          }
        />

        <div className="grid gap-5 md:grid-cols-2 md:gap-6">
          {team.map((person) => (
            <article key={person.name} className="flex flex-col overflow-hidden rounded-xl bg-background">
              <div className="relative h-[220px] sm:h-[300px] lg:h-[360px]">
                <Image
                  src={person.photo}
                  alt={person.photoAlt}
                  fill
                  sizes="(min-width: 768px) 50vw, 100vw"
                  className={`object-cover ${person.photoPosition}`}
                />
              </div>

              <div className="flex flex-1 flex-col gap-3 p-5 sm:gap-5 sm:p-8">
                <div className="flex flex-col gap-1">
                  <h3 className="text-[22px] tracking-[-0.02em] sm:text-[28px]">{person.name}</h3>
                  <p className="text-[13px] font-semibold text-muted-foreground sm:text-xs sm:text-foreground/80">
                    {person.title}
                  </p>
                </div>
                {person.bio.map((para, i) => (
                  <p key={i} className="text-[15px] leading-relaxed text-foreground/85">
                    {para}
                  </p>
                ))}

                <ul className="mt-auto flex flex-col pt-1">
                  {person.contacts.map((c) => (
                    <li key={c.href} className="border-t border-border">
                      <a
                        href={c.href}
                        {...(c.external && { target: "_blank", rel: "noopener noreferrer" })}
                        className="group flex min-h-11 items-center justify-between gap-3 py-2"
                      >
                        <span className="text-[13px] font-semibold text-muted-foreground sm:text-xs">{c.label}</span>
                        <span className="min-w-0 truncate text-[15px] font-medium underline-offset-4 group-hover:text-primary group-hover:underline">
                          {c.value}
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
