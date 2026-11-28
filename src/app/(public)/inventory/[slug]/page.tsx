import { notFound } from "next/navigation";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";
import { prisma } from "@/lib/prisma";
import { cloudinaryUrl } from "@/lib/cloudinary";
import ImageGallery from "@/components/inventory/ImageGallery";
import SpecsTable from "@/components/inventory/SpecsTable";
import PriceDisplay from "@/components/inventory/PriceDisplay";
import StatusBadge from "@/components/inventory/StatusBadge";
import ContactCTA from "@/components/inventory/ContactCTA";
import CopyLinkButton from "@/components/inventory/CopyLinkButton";
import { SITE_NAME } from "@/lib/constants";
import { formatCondition } from "@/lib/format";
import type { MachineImage } from "@/types";
import Link from "next/link";

export async function generateStaticParams() {
  try {
    const machines = await prisma.machine.findMany({
      where: { status: { in: ["ACTIVE", "PENDING"] } },
      select: { slug: true },
    });
    return machines.map((m) => ({ slug: m.slug }));
  } catch {
    return [];
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const machine = await prisma.machine.findUnique({ where: { slug } });
  if (!machine) return { title: "Machine Not Found" };

  const images = Array.isArray(machine.images) ? (machine.images as MachineImage[]) : [];
  const ogImage = images[0]
    ? cloudinaryUrl(images[0].cloudinaryId, { width: 1200, height: 630, crop: "fill" })
    : undefined;

  return {
    title: machine.title,
    description: machine.metaDescription || machine.description.slice(0, 160),
    openGraph: {
      title: `${machine.title} | ${SITE_NAME}`,
      description: machine.metaDescription || machine.description.slice(0, 160),
      images: ogImage ? [{ url: ogImage, width: 1200, height: 630 }] : [],
    },
  };
}

function hasSpecs(specs: unknown): boolean {
  if (!specs || typeof specs !== "object") return false;
  return Object.values(specs as Record<string, unknown>).some(
    (v) => v !== null && v !== undefined && v !== ""
  );
}

export default async function MachinePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const machine = await prisma.machine.findUnique({ where: { slug } });

  if (!machine || machine.status === "DRAFT") notFound();

  prisma.machine.update({ where: { slug }, data: { views: { increment: 1 } } }).catch(() => {});

  const images = Array.isArray(machine.images) ? (machine.images as MachineImage[]) : [];

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: machine.title,
    description: machine.description,
    brand: { "@type": "Brand", name: machine.manufacturer },
    offers: machine.callForPrice
      ? undefined
      : {
          "@type": "Offer",
          priceCurrency: "USD",
          price: machine.price?.toString(),
          availability:
            machine.status === "ACTIVE"
              ? "https://schema.org/InStock"
              : "https://schema.org/LimitedAvailability",
        },
    image: images.map((img) => cloudinaryUrl(img.cloudinaryId, { width: 800, height: 600 })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8">
        <div className="mb-6 flex items-center justify-between gap-4">
          <nav className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
            <Link
              href="/inventory"
              className="shrink-0 underline-offset-2 transition-colors hover:text-foreground hover:underline"
            >
              Inventory
            </Link>
            <span className="opacity-40">/</span>
            <span className="truncate text-foreground">{machine.title}</span>
          </nav>
          <CopyLinkButton />
        </div>

        <div className="grid gap-10 lg:grid-cols-[1fr_1fr] xl:grid-cols-[55%_1fr]">
          {/* ── Left: images, scrolls with page ── */}
          <div className="min-w-0">
            <ImageGallery images={images} />
          </div>

          {/* ── Right: sticky panel ── */}
          <div className="flex flex-col gap-8">

            {/* Title + status */}
            <div>
              <p className="eyebrow mb-2">
                {machine.manufacturer} · {machine.category}
              </p>
              <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
                <h1 className="flex-1 text-[28px] font-bold leading-tight tracking-[-0.03em] text-foreground sm:text-[36px]">
                  {machine.title}
                </h1>
                <StatusBadge status={machine.status} />
              </div>
            </div>

            {/* Price / contact box */}
            <div className="rounded-xl border border-border bg-card p-5">
              {machine.callForPrice || !machine.price ? (
                <>
                  <p className="text-[20px] font-bold text-foreground">Contact for price</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    We&apos;ll quote it with shipping to your shop.
                  </p>
                </>
              ) : (
                <>
                  <PriceDisplay
                    price={machine.price}
                    callForPrice={false}
                    className="text-[26px] font-black"
                  />
                  <p className="mt-1 text-sm text-muted-foreground">
                    Contact us to arrange shipping to your shop.
                  </p>
                </>
              )}
              <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
                <a
                  href="#contact"
                  className="flex h-11 flex-1 items-center justify-center rounded-control bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary/90"
                >
                  Request A Quote →
                </a>
                <a
                  href="tel:3153912534"
                  className="flex h-11 items-center justify-center rounded-control border border-border bg-transparent px-5 text-sm font-semibold text-foreground transition-colors hover:bg-accent"
                >
                  Call 315-391-2534
                </a>
              </div>
            </div>

            {/* Listing details */}
            <div>
              <span className="eyebrow mb-3 block">Details</span>
              <dl className="divide-y divide-border">
                {[
                  { label: "Manufacturer", value: machine.manufacturer },
                  { label: "Category", value: machine.category },
                  machine.model ? { label: "Model", value: machine.model } : null,
                  machine.serialNumber ? { label: "Serial number", value: machine.serialNumber } : null,
                  { label: "Condition", value: formatCondition(machine.condition) },
                  machine.quantity > 1 ? { label: "Quantity", value: `${machine.quantity} available` } : null,
                  {
                    label: "Listed",
                    value: new Date(machine.dateListed).toLocaleDateString("en-US", {
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    }),
                  },
                ]
                  .filter(Boolean)
                  .map((row) => (
                    <div key={row!.label} className="flex items-baseline justify-between gap-4 py-2.5">
                      <dt className="shrink-0 text-xs font-semibold text-muted-foreground">{row!.label}</dt>
                      <dd className="text-right text-[15px] font-medium text-foreground">{row!.value}</dd>
                    </div>
                  ))}
              </dl>
              {machine.contactNote && (
                <p className="mt-2 border-t border-border pt-2 text-xs italic text-muted-foreground">
                  {machine.contactNote}
                </p>
              )}
            </div>

            {/* Specs */}
            {hasSpecs(machine.specs) && (
              <div>
                <span className="eyebrow mb-3 block">Specifications</span>
                <SpecsTable specs={machine.specs} />
              </div>
            )}

            {/* Description */}
            {machine.description && (
              <div>
                <span className="eyebrow mb-3 block">About this machine</span>
                <p className="text-[15px] leading-relaxed text-foreground/80 whitespace-pre-line">
                  {machine.description}
                </p>
              </div>
            )}

            {/* Contact form */}
            <section id="contact">
              <ContactCTA machineId={machine.id} machineName={machine.title} />
            </section>
          </div>
        </div>
      </div>
    </>
  );
}
