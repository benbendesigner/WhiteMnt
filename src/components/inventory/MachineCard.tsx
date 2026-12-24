import Link from "next/link";
import Image from "next/image";
import { ArrowRightIcon } from "lucide-react";
import { aspectHeight, cloudinaryUrl, PHOTO_ASPECT_CSS } from "@/lib/cloudinary";
import { Badge } from "@/components/ui/Badge";
import StatusBadge from "./StatusBadge";
import type { MachineCardData } from "@/types";

const NEW_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/** Listed within the last week. Kept out of render so the card stays pure for lint. */
function isRecentlyListed(d: Date | string) {
  return Date.now() - new Date(d).getTime() < NEW_WINDOW_MS;
}

function formatDate(d: Date | string) {
  return new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function PriceLine({ price, callForPrice }: { price: MachineCardData["price"]; callForPrice: boolean }) {
  if (callForPrice || price === null) {
    return <span className="text-[15px] font-medium">Contact for price</span>;
  }
  return (
    <span className="text-[15px] font-semibold tabular-nums">
      ${Number(price).toLocaleString("en-US")}
    </span>
  );
}

export default function MachineCard({ machine }: { machine: MachineCardData }) {
  const thumb = machine.images[0];
  const imgUrl = thumb
    ? cloudinaryUrl(thumb.cloudinaryId, { width: 640, height: aspectHeight(640), crop: "fill" })
    : null;

  const meta = [machine.manufacturer, machine.category].filter(Boolean).join(" — ");
  const spec = [
    machine.serialNumber && `S/N ${machine.serialNumber}`,
    `Listed ${formatDate(machine.dateListed)}`,
  ]
    .filter(Boolean)
    .join(" · ");

  const isNew =
machine.status === "ACTIVE" && isRecentlyListed(machine.dateListed);

  return (
    <Link
      href={`/inventory/${machine.slug}`}
      data-track="card_click"
      data-machine-id={machine.id}
      className="group block h-full rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <article className="flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card transition-shadow group-hover:shadow-[0_8px_24px_rgba(14,17,22,0.08)]">
        <div className="relative bg-muted" style={{ aspectRatio: PHOTO_ASPECT_CSS }}>
          {imgUrl ? (
            <Image
              src={imgUrl}
              alt={thumb?.altText || machine.title}
              fill
              className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
              No photo
            </div>
          )}
          {(machine.status !== "ACTIVE" || isNew) && (
            <div className="absolute top-3 left-3">
              {machine.status !== "ACTIVE" ? (
                <StatusBadge status={machine.status} />
              ) : (
                <Badge variant="highlight">New this week</Badge>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-1 flex-col gap-2 px-5 pt-4 pb-5">
          {meta && <span className="eyebrow">{meta}</span>}
          <h3 className="line-clamp-2 text-[19px] leading-tight">{machine.title}</h3>
          <span className="text-xs font-semibold text-foreground/70">{spec}</span>
        </div>

        <div className="flex items-center justify-between border-t border-border px-5 py-3">
          <PriceLine price={machine.price} callForPrice={machine.callForPrice} />
          <span
            aria-hidden="true"
            className="flex size-11 items-center justify-center rounded-full bg-primary text-primary-foreground transition-colors group-hover:bg-forest-800"
          >
            <ArrowRightIcon className="size-5" strokeWidth={2} />
          </span>
        </div>
      </article>
    </Link>
  );
}
