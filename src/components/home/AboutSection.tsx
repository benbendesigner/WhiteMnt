import Image from "next/image";
import ContactLinks from "@/components/ContactLinks";
import { team } from "@/lib/team";

export default function AboutSection() {
  return (
    <section id="about" className="bg-background px-4 py-20 sm:px-6">
      <div className="mx-auto max-w-7xl">
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">
          Who we are
        </p>
        <h2 className="mt-2 text-3xl font-black tracking-tight text-foreground sm:text-4xl">
          About Us
        </h2>

        <div className="mt-12 divide-y divide-border">
          {team.map((person) => (
            <article
              key={person.name}
              className="grid items-start gap-8 py-12 first:pt-0 last:pb-0 md:grid-cols-[16rem_minmax(0,1fr)] md:gap-10 lg:grid-cols-[22rem_minmax(0,1fr)] lg:gap-14"
            >
              <div className="relative mx-auto aspect-[4/5] w-full max-w-sm overflow-hidden rounded-2xl ring-1 ring-border md:mx-0 md:max-w-none">
                <Image
                  src={person.photo}
                  alt={person.photoAlt}
                  fill
                  sizes="(min-width: 1024px) 352px, (min-width: 768px) 256px, 384px"
                  className={`object-cover ${person.photoPosition}`}
                />
              </div>

              <div>
                <h3 className="text-2xl font-black tracking-tight text-foreground sm:text-3xl">
                  {person.name}
                </h3>
                <p className="mt-1 text-sm font-medium text-primary">{person.title}</p>
                {person.bio.map((para, i) => (
                  <p key={i} className="mt-4 text-base leading-relaxed text-muted-foreground">
                    {para}
                  </p>
                ))}

                <ContactLinks
                  contacts={person.contacts}
                  className="mt-6 border-t border-border pt-6 sm:grid-cols-2"
                />
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
