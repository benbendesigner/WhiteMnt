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
import { SITE_NAME, CONTACT_PHONE, CONTACT_PHONE_TEL } from "@/lib/constants";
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

        {/*
          Mobile: one column ordered title, photos, price, details, form.
          Desktop: photos and details on the left; title, price and the quote
          form stay in view on the right. The two column wrappers use
          `contents` on mobile so their children can be reordered.
        */}
        <div className="flex flex-col gap-8 lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start lg:gap-10 xl:grid-cols-[minmax(0,1fr)_440px]">
          {/* ── Left: photos and listing info ── */}
          <div className="contents lg:block lg:min-w-0 lg:space-y-10">
            <div className="order-2 min-w-0">
              <ImageGallery images={images} />
            </div>

            <div className="order-4">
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
            </div>

            {/* Specs */}
            {hasSpecs(machine.specs) && (
              <div className="order-5">
                <span className="eyebrow mb-3 block">Specifications</span>
                <SpecsTable specs={machine.specs} />
              </div>
            )}

            {/* Description */}
            {machine.description && (
              <div className="order-6">
                <span className="eyebrow mb-3 block">About this machine</span>
                <p className="text-[15px] leading-relaxed text-foreground whitespace-pre-line">
                  {machine.description}
                </p>
              </div>
            )}
          </div>

          {/* ── Right: stays in view on desktop ── */}
          <div className="contents lg:sticky lg:top-24 lg:block lg:max-h-[calc(100vh-7rem)] lg:space-y-5 lg:overflow-y-auto lg:pb-2">
            <div className="order-1">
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
            </div>

            <div className="order-3">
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
                    className="flex h-11 flex-1 items-center lg:hidden justify-center rounded-control bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary/90"
                  >
                    Request A Quote →
                  </a>
                  <a
                    href={`tel:${CONTACT_PHONE_TEL}`}
                    className="flex h-11 flex-1 items-center justify-center rounded-control border border-border bg-transparent px-5 text-sm font-semibold text-foreground transition-colors hover:bg-accent"
                  >
                    Call {CONTACT_PHONE}
                  </a>
                </div>
              </div>
            </div>

            <section id="contact" className="order-7 scroll-mt-24">
              <ContactCTA machineId={machine.id} machineName={machine.title} />
            </section>
          </div>
        </div>
      </div>

      {/* Mobile quick actions */}
      <div className="fixed inset-x-0 bottom-0 z-40 flex gap-2.5 border-t border-border bg-background/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
        <a
          href="#contact"
          className="flex h-11 flex-1 items-center justify-center rounded-control bg-primary px-4 text-sm font-semibold text-white"
        >
          Request quote
        </a>
        <a
          href={`tel:${CONTACT_PHONE_TEL}`}
          className="flex h-11 flex-1 items-center justify-center rounded-control border border-border px-4 text-sm font-semibold text-foreground"
        >
          Call
        </a>
      </div>
      <div className="h-20 lg:hidden" aria-hidden />
    </>
  );
}
