"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcwIcon, Trash2Icon, XIcon } from "lucide-react";
import { PHOTO_ASPECT } from "@/lib/cloudinary";

interface Props {
  /** A full, uncropped photo; the site crops its centre to PHOTO_ASPECT. */
  onShot: (photo: Blob) => Promise<void> | void;
  /** Close the camera and go back to the machine screen. */
  onClose: () => void;
  /** The camera couldn't open (refused, or not supported): use the iPhone camera instead. */
  onUnavailable: () => void;
  /** The newest photo of this machine, if it can still be taken back. */
  last?: { url: string; canDelete: boolean } | null;
  onDeleteLast: () => Promise<void> | void;
  count: number;
}

type Rect = { left: number; top: number; width: number; height: number };

/**
 * Camera inside the app, so the frame the site shows (the centre of the
 * photo, in PHOTO_ASPECT) can be drawn over it. The whole picture is kept;
 * the frame marks what the cards and gallery will show.
 */
export default function InAppCamera({ onShot, onClose, onUnavailable, last, onDeleteLast, count }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState<Rect | null>(null);
  const [video, setVideo] = useState<Rect | null>(null);
  const [upright, setUpright] = useState(false);
  const [flash, setFlash] = useState(false);
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState(false);
  // Keep the camera running across re-renders: read the latest callback from a ref.
  const unavailable = useRef(onUnavailable);
  useEffect(() => {
    unavailable.current = onUnavailable;
  }, [onUnavailable]);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          // Ask for the biggest picture the phone gives; it picks the nearest.
          video: { facingMode: { ideal: "environment" }, width: { ideal: 4032 }, height: { ideal: 3024 } },
        });
        if (cancelled) return stream.getTracks().forEach((t) => t.stop());
        const v = videoRef.current!;
        v.srcObject = stream;
        await v.play();
      } catch {
        if (!cancelled) unavailable.current();
      }
    })();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // Where the picture sits on screen, and the largest centred frame of the
  // site's shape inside it: the same area Cloudinary's centre crop keeps.
  useEffect(() => {
    const v = videoRef.current, box = boxRef.current;
    if (!v || !box) return;
    const layout = () => {
      if (!v.videoWidth) return;
      const bw = box.clientWidth, bh = box.clientHeight;
      const scale = Math.min(bw / v.videoWidth, bh / v.videoHeight);
      const vw = v.videoWidth * scale, vh = v.videoHeight * scale;
      const vr = { left: (bw - vw) / 2, top: (bh - vh) / 2, width: vw, height: vh };
      const ratio = PHOTO_ASPECT.w / PHOTO_ASPECT.h;
      const fw = Math.min(vw, vh * ratio), fh = fw / ratio;
      setVideo(vr);
      setFrame({ left: vr.left + (vw - fw) / 2, top: vr.top + (vh - fh) / 2, width: fw, height: fh });
      setUpright(v.videoHeight > v.videoWidth);
    };
    const ro = new ResizeObserver(layout);
    ro.observe(box);
    v.addEventListener("loadedmetadata", layout);
    v.addEventListener("resize", layout);
    return () => {
      ro.disconnect();
      v.removeEventListener("loadedmetadata", layout);
      v.removeEventListener("resize", layout);
    };
  }, []);

  async function shoot() {
    const v = videoRef.current;
    if (!v?.videoWidth || busy) return;
    setBusy(true);
    setFlash(true);
    setTimeout(() => setFlash(false), 120);
    try {
      const c = document.createElement("canvas");
      c.width = v.videoWidth;
      c.height = v.videoHeight;
      c.getContext("2d")!.drawImage(v, 0, 0);
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.92));
      if (blob) await onShot(blob);
    } finally {
      setBusy(false);
    }
  }

  return (
    // Upright: bars above and below the picture. Sideways: the picture takes the
    // full height and both bars share one column on the right, by the thumb.
    <div className="fixed inset-0 z-[60] flex flex-col bg-black text-white landscape:grid landscape:grid-cols-[minmax(0,1fr)_auto] landscape:grid-rows-1">
      <div className="flex items-center justify-between px-4 pt-[max(env(safe-area-inset-top),12px)] pb-2 landscape:z-10 landscape:col-start-2 landscape:row-start-1 landscape:mr-[max(env(safe-area-inset-right),12px)] landscape:flex-col landscape:self-start landscape:px-0">
        <button onClick={onClose} className="flex h-10 items-center gap-1 text-[15px] font-semibold" aria-label="Done with the camera">
          <XIcon className="size-5" /> Done
        </button>
        <span className="text-sm opacity-80">{`${count} ${count === 1 ? "photo" : "photos"}`}</span>
      </div>

      <div ref={boxRef} className="relative min-h-0 flex-1 overflow-hidden landscape:col-start-1 landscape:row-start-1">
        <video ref={videoRef} playsInline muted className="absolute inset-0 size-full object-contain" />
        {frame && video && (
          <>
            {/* Dim everything outside the frame the site will show. */}
            <div className="absolute bg-black/55" style={{ left: video.left, top: video.top, width: video.width, height: frame.top - video.top }} />
            <div className="absolute bg-black/55" style={{ left: video.left, top: frame.top + frame.height, width: video.width, height: video.top + video.height - frame.top - frame.height }} />
            <div className="absolute bg-black/55" style={{ left: video.left, top: frame.top, width: frame.left - video.left, height: frame.height }} />
            <div className="absolute bg-black/55" style={{ left: frame.left + frame.width, top: frame.top, width: video.left + video.width - frame.left - frame.width, height: frame.height }} />
            <div className="pointer-events-none absolute rounded-sm border-2 border-white" style={frame} />
            <span className="absolute rounded bg-black/60 px-2 py-0.5 text-xs" style={{ left: frame.left + 8, top: frame.top + 8 }}>
              Shown on the site
            </span>
          </>
        )}
        {upright && (
          <p className="absolute inset-x-4 bottom-4 flex items-center justify-center gap-2 rounded-xl bg-black/70 px-3 py-2 text-sm">
            <RotateCcwIcon className="size-4" /> Turn the phone sideways to fill the frame
          </p>
        )}
        {flash && <div className="absolute inset-0 bg-white/70" />}
      </div>

      <div className="flex items-center justify-between px-8 pt-4 pb-[max(env(safe-area-inset-bottom),20px)] landscape:relative landscape:col-start-2 landscape:row-start-1 landscape:mr-[max(env(safe-area-inset-right),12px)] landscape:ml-3 landscape:justify-center landscape:p-0">
        <button
          onClick={() => last && setReview(true)}
          disabled={!last}
          className="size-14 overflow-hidden rounded-lg border border-white/40 bg-white/10 landscape:absolute landscape:bottom-[max(env(safe-area-inset-bottom),12px)] landscape:left-1/2 landscape:-translate-x-1/2"
          aria-label="See the last photo"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {last && <img src={last.url} alt="" className="size-full object-cover" />}
        </button>
        <button
          onClick={shoot}
          disabled={busy || !frame}
          aria-label="Take photo"
          className="size-[74px] rounded-full border-4 border-white bg-white shadow-[inset_0_0_0_3px_black] active:scale-95 disabled:opacity-50"
        />
        <span className="size-14 landscape:hidden" />
      </div>

      {review && last && (
        <div className="absolute inset-0 z-10 flex flex-col bg-black/95 p-4 pt-[max(env(safe-area-inset-top),16px)] landscape:flex-row landscape:p-0 landscape:pr-[max(env(safe-area-inset-right),12px)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={last.url} alt="Last photo" className="min-h-0 flex-1 object-contain landscape:h-full landscape:min-w-0" />
          <div className="mt-4 grid grid-cols-2 gap-3 pb-[env(safe-area-inset-bottom)] landscape:mt-0 landscape:ml-3 landscape:w-32 landscape:grid-cols-1 landscape:content-center landscape:pb-0">
            <button onClick={() => setReview(false)} className="h-12 rounded-xl bg-white font-semibold text-black">
              Keep
            </button>
            {last.canDelete ? (
              <button
                onClick={async () => { await onDeleteLast(); setReview(false); }}
                className="flex h-12 items-center justify-center gap-2 rounded-xl bg-red-600 font-semibold"
              >
                <Trash2Icon className="size-4" /> Delete
              </button>
            ) : (
              <p className="flex items-center text-sm opacity-80">Already sent. Remove it at the computer.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
