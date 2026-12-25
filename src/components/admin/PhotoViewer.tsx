"use client";

import { useEffect, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon, StarIcon, XIcon, ZoomInIcon, ZoomOutIcon } from "lucide-react";
import type { UploadedImage } from "./ImageUploader";

interface Props {
  images: UploadedImage[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
  onMakePrimary: (i: number) => void;
}

/**
 * A listing's photo at full size in the admin, so a nameplate can be read at
 * the computer. Click the photo (or Zoom) to see it at its real size and
 * scroll around it; arrow keys move between photos, Escape closes.
 */
export default function PhotoViewer({ images, index, onIndex, onClose, onMakePrimary }: Props) {
  // Zoom belongs to one photo: moving to another goes back to fit-to-screen.
  const [zoomed, setZoomed] = useState<number | null>(null);
  const zoom = zoomed === index;
  const setZoom = (f: (z: boolean) => boolean) => setZoomed(f(zoom) ? index : null);
  const img = images[index];
  const cloud = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  const many = images.length > 1;

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight" && many) onIndex((index + 1) % images.length);
      else if (e.key === "ArrowLeft" && many) onIndex((index - 1 + images.length) % images.length);
    };
    window.addEventListener("keydown", key);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", key);
      document.body.style.overflow = overflow;
    };
  }, [index, images.length, many, onClose, onIndex]);

  if (!img) return null;
  // Uncropped, up to 2400 px: the size the phone sends.
  const src = `https://res.cloudinary.com/${cloud}/image/upload/w_2400,h_2400,c_limit,f_auto,q_auto:best/${img.cloudinaryId}`;
  const original = `https://res.cloudinary.com/${cloud}/image/upload/${img.cloudinaryId}`;

  return (
    <div role="dialog" aria-modal="true" aria-label="Photo" className="fixed inset-0 z-50 flex flex-col bg-black text-white">
      <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
        <span className="font-semibold">
          {`Photo ${index + 1} of ${images.length}`}
          {index === 0 ? " · Primary" : ""}
          {img.role === "nameplate" ? " · Nameplate" : ""}
        </span>
        <div className="flex items-center gap-2">
          {index > 0 && (
            <button
              type="button"
              onClick={() => onMakePrimary(index)}
              className="flex items-center gap-1.5 rounded-md bg-white/10 px-3 py-1.5 font-semibold hover:bg-white/20"
            >
              <StarIcon className="size-4" aria-hidden />
              Make primary
            </button>
          )}
          <button
            type="button"
            onClick={() => setZoom((z) => !z)}
            className="flex items-center gap-1.5 rounded-md bg-white/10 px-3 py-1.5 font-semibold hover:bg-white/20"
          >
            {zoom ? <ZoomOutIcon className="size-4" /> : <ZoomInIcon className="size-4" />}
            {zoom ? "Fit to screen" : "Actual size"}
          </button>
          <a href={original} target="_blank" rel="noreferrer" className="rounded-md bg-white/10 px-3 py-1.5 font-semibold hover:bg-white/20">
            Open original
          </a>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md bg-white/10 p-1.5 hover:bg-white/20">
            <XIcon className="size-5" />
          </button>
        </div>
      </div>

      <div className={zoom ? "relative flex-1 overflow-auto" : "relative flex flex-1 items-center justify-center overflow-hidden px-14 pb-4"}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={img.altText || `Photo ${index + 1}`}
          onClick={() => setZoom((z) => !z)}
          className={zoom ? "max-w-none cursor-zoom-out" : "max-h-full max-w-full cursor-zoom-in object-contain"}
        />
        {many && !zoom && (
          <>
            <button
              type="button"
              aria-label="Previous photo"
              onClick={() => onIndex((index - 1 + images.length) % images.length)}
              className="absolute top-1/2 left-2 -translate-y-1/2 rounded-full bg-white/10 p-2 hover:bg-white/25"
            >
              <ChevronLeftIcon className="size-6" />
            </button>
            <button
              type="button"
              aria-label="Next photo"
              onClick={() => onIndex((index + 1) % images.length)}
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full bg-white/10 p-2 hover:bg-white/25"
            >
              <ChevronRightIcon className="size-6" />
            </button>
          </>
        )}
      </div>
      {img.note && <p className="px-4 pb-4 text-sm text-white/80">{`Note from the phone: ${img.note}`}</p>}
    </div>
  );
}
