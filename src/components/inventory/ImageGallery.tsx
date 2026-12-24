"use client";

import { useState, useRef, useEffect } from "react";
import Image from "next/image";
import { XIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { aspectHeight, cloudinaryUrl, PHOTO_ASPECT_CSS } from "@/lib/cloudinary";
import type { MachineImage } from "@/types";
import { cn } from "@/lib/utils";

export default function ImageGallery({ images }: { images: MachineImage[] }) {
  const [shown, setShown] = useState(0);
  const [lightbox, setLightbox] = useState(false);
  const stripRef = useRef<HTMLDivElement>(null);
  // Only show the strip's scroll buttons when the thumbnails don't all fit.
  const [stripOverflows, setStripOverflows] = useState(false);

  useEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const check = () => setStripOverflows(strip.scrollWidth > strip.clientWidth + 1);
    const observer = new ResizeObserver(check);
    observer.observe(strip);
    return () => observer.disconnect();
  }, [images.length]);

  if (images.length === 0) {
    return (
      <div className="flex items-center justify-center rounded-xl bg-muted text-sm text-muted-foreground" style={{ aspectRatio: PHOTO_ASPECT_CSS }}>
        No photos available
      </div>
    );
  }

  const current = images[shown];

  function prev() {
    setShown((i) => (i === 0 ? images.length - 1 : i - 1));
  }

  function next() {
    setShown((i) => (i === images.length - 1 ? 0 : i + 1));
  }

  function scrollStrip(dir: "left" | "right") {
    stripRef.current?.scrollBy({ left: dir === "left" ? -200 : 200, behavior: "smooth" });
  }

  return (
    <>
      <div className="flex flex-col gap-3">
        {/* Main image */}
        <div
          className="group relative cursor-zoom-in overflow-hidden rounded-xl bg-muted"
          onClick={() => setLightbox(true)}
        >
          <Image
            src={cloudinaryUrl(current.cloudinaryId, { width: 900, height: aspectHeight(900), crop: "fill" })}
            alt={current.altText || "Machine photo"}
            width={900}
            height={aspectHeight(900)}
            className="block w-full object-cover"
            style={{ aspectRatio: PHOTO_ASPECT_CSS }}
            sizes="(max-width: 768px) 100vw, 700px"
            priority
          />

          {/* Photo count pill */}
          <span className="absolute right-3 bottom-3 rounded-full border border-black/10 bg-white px-2.5 py-1 text-[12px] font-semibold text-foreground shadow-sm">
            {shown + 1} / {images.length} {images.length === 1 ? "photo" : "photos"}
          </span>

          {/* Prev / next arrows (hover) */}
          {images.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); prev(); }}
                aria-label="Previous photo"
                className="absolute left-3 top-1/2 -translate-y-1/2 flex size-9 items-center justify-center rounded-full bg-white/90 text-foreground shadow-sm opacity-0 transition-opacity group-hover:opacity-100 hover:bg-white"
              >
                <ChevronLeftIcon className="size-5" strokeWidth={2} />
              </button>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); next(); }}
                aria-label="Next photo"
                className="absolute right-3 top-1/2 -translate-y-1/2 flex size-9 items-center justify-center rounded-full bg-white/90 text-foreground shadow-sm opacity-0 transition-opacity group-hover:opacity-100 hover:bg-white"
              >
                <ChevronRightIcon className="size-5" strokeWidth={2} />
              </button>
            </>
          )}
        </div>

        {/* Thumbnail strip with scroll chevrons */}
        {images.length > 1 && (
          <div className="flex items-center gap-1.5">
            {stripOverflows && (
              <button
                type="button"
                onClick={() => scrollStrip("left")}
                aria-label="Scroll thumbnails left"
                className="flex size-7 shrink-0 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:text-foreground"
              >
                <ChevronLeftIcon className="size-4" strokeWidth={2} />
              </button>
            )}

            <div
              ref={stripRef}
              className="flex min-w-0 flex-1 gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {images.map((img, i) => (
                <button
                  key={img.cloudinaryId}
                  type="button"
                  onClick={() => setShown(i)}
                  aria-label={`Show photo ${i + 1}`}
                  className={cn(
                    "shrink-0 overflow-hidden rounded-lg border-2 bg-muted transition-colors",
                    i === shown
                      ? "border-foreground"
                      : "border-transparent hover:border-border"
                  )}
                  style={{ width: 80 }}
                >
                  <Image
                    src={cloudinaryUrl(img.cloudinaryId, { width: 160, height: aspectHeight(160), crop: "fill" })}
                    alt=""
                    width={160}
                    height={aspectHeight(160)}
                    className="block w-full object-cover"
                    style={{ aspectRatio: PHOTO_ASPECT_CSS }}
                    sizes="80px"
                  />
                </button>
              ))}
            </div>

            {stripOverflows && (
              <button
                type="button"
                onClick={() => scrollStrip("right")}
                aria-label="Scroll thumbnails right"
                className="flex size-7 shrink-0 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:text-foreground"
              >
                <ChevronRightIcon className="size-4" strokeWidth={2} />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Lightbox */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onClick={() => setLightbox(false)}
        >
          <div
            className="relative w-full max-w-5xl"
            onClick={(e) => e.stopPropagation()}
          >
            <Image
              src={cloudinaryUrl(current.cloudinaryId, { width: 1600, crop: "scale" })}
              alt={current.altText || "Machine photo"}
              width={1600}
              height={aspectHeight(1600)}
              style={{ height: "auto", width: "100%" }}
              sizes="100vw"
            />
          </div>
          <button
            className="absolute top-4 right-4 rounded-full bg-white/10 p-1.5 text-white transition-colors hover:bg-white/20"
            onClick={() => setLightbox(false)}
          >
            <XIcon className="size-5" />
          </button>
        </div>
      )}
    </>
  );
}
