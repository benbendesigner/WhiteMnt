import Link from "next/link";
import Image from "next/image";
import { SearchIcon } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cloudinaryUrl } from "@/lib/cloudinary";
import type { MachineCardData } from "@/types";

type HeroPhoto = { src: string; alt: string };

/** First photo of up to three listings, for the hero collage. */
function pickPhotos(machines: MachineCardData[]): HeroPhoto[] {
  return machines
    .filter((m) => m.images.length > 0)
    .slice(0, 3)
    .map((m, i) => ({
      src: cloudinaryUrl(m.images[0].cloudinaryId, {
        width: i === 0 ? 1200 : 600,
        height: i === 0 ? 680 : 440,
        crop: "fill",
      }),
      alt: m.images[0].altText || m.title,
    }));
}

export default function HeroSection({
  machines,
  activeCount,
}: {
  machines: MachineCardData[];
  activeCount: number;
}) {
  const [main, ...rest] = pickPhotos(machines);

  return (
    <section className="mx-auto flex max-w-7xl flex-col gap-10 px-5 pt-8 pb-10 sm:px-8 lg:flex-row lg:items-center lg:gap-16 lg:pt-18 lg:pb-20">
      <div className="flex min-w-0 flex-1 flex-col gap-5 lg:gap-6">
        <span className="eyebrow text-[13px] sm:text-xs">
          New England · Buying, selling &amp; shipping worldwide
        </span>
        <h1 className="text-[42px] leading-none tracking-[-0.04em] sm:text-6xl lg:text-[88px] lg:leading-[0.94]">
          Used wire processing equipment.
        </h1>
        <p className="max-w-[600px] text-base leading-normal text-muted-foreground sm:text-lg sm:text-foreground/80">
          We buy and resell strippers, crimpers, applicators and cutters from Komax, Schleuniger,
          Metzner, Carpenter and more — ready to ship to shops anywhere in the world.
        </p>

        <form action="/inventory" method="get" role="search" className="flex flex-col gap-2.5 sm:flex-row">
          <label className="flex h-13 min-w-0 flex-1 items-center gap-3 rounded-control border-[1.5px] border-input bg-card px-4 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30 sm:h-14 sm:px-5">
            <SearchIcon className="size-5 shrink-0" strokeWidth={2} aria-hidden />
            <span className="sr-only">Search inventory</span>
            <input
              type="search"
              name="q"
              placeholder="Search model, part number or manufacturer"
              className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
            />
          </label>
          <Button type="submit" className="h-13 px-7 text-base sm:h-14">
            Search
          </Button>
        </form>

        <Link
          href="/inventory"
          className="self-center text-[15px] font-semibold text-primary transition-colors hover:text-foreground sm:self-start"
        >
          {activeCount > 0 ? `Or browse all ${activeCount} machines →` : "Or browse all inventory →"}
        </Link>
      </div>

      {main && (
        <div className="flex min-w-0 flex-col gap-3 lg:w-[min(600px,45%)] lg:shrink-0">
          <div className="relative h-[230px] overflow-hidden rounded-xl bg-muted sm:h-[340px]">
            <Image
              src={main.src}
              alt={main.alt}
              fill
              priority
              sizes="(min-width: 1024px) 600px, 100vw"
              className="object-cover"
            />
          </div>
          {/* Supporting photos: hidden on phones to keep the hero short */}
          {rest.length === 2 && (
            <div className="hidden grid-cols-2 gap-3 sm:grid">
              {rest.map((p) => (
                <div key={p.src} className="relative h-[220px] overflow-hidden rounded-xl bg-muted">
                  <Image src={p.src} alt={p.alt} fill sizes="(min-width: 1024px) 300px, 50vw" className="object-cover" />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
