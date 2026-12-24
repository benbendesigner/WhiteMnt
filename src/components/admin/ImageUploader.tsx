"use client";

import { useState, useRef } from "react";
import { UploadCloudIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { movePhoto } from "@/actions/machines";

export interface UploadedImage {
  cloudinaryId: string;
  altText: string;
  sortOrder: number;
  role?: "nameplate" | null;
  photoId?: string | null;
  shot?: number;
}

export interface MoveTarget {
  id: number;
  title: string;
}

interface Props {
  value: UploadedImage[];
  onChange: (images: UploadedImage[]) => void;
  /** The listing being edited; moving photos needs it. */
  machineId?: number;
  /** Other listings a photo can be moved to, nearest drafts first. */
  moveTargets?: MoveTarget[];
}

export default function ImageUploader({ value, onChange, machineId, moveTargets = [] }: Props) {
  const [moving, setMoving] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;

  async function uploadFile(file: File, currentCount: number): Promise<UploadedImage> {
    const fd = new FormData();
    fd.append("file", file);

    const res = await fetch("/api/upload", { method: "POST", body: fd });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body?.error ?? `Upload failed (${res.status})`);
    }
    const data = await res.json();
    return { cloudinaryId: data.public_id, altText: "", sortOrder: currentCount };
  }

  async function handleFiles(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    const fileArray = Array.from(files);
    const uploaded: UploadedImage[] = [];

    for (let i = 0; i < fileArray.length; i++) {
      setProgress(`Uploading ${i + 1} of ${fileArray.length}…`);
      try {
        const img = await uploadFile(fileArray[i], value.length + uploaded.length);
        uploaded.push(img);
      } catch (err) {
        setError(`"${fileArray[i].name}": ${err instanceof Error ? err.message : "Upload failed"}`);
        break;
      }
    }

    setProgress(null);
    if (uploaded.length) {
      onChange([...value, ...uploaded].map((img, i) => ({ ...img, sortOrder: i })));
    }
  }

  function remove(idx: number) {
    const next = value.filter((_, i) => i !== idx).map((img, i) => ({ ...img, sortOrder: i }));
    onChange(next);
  }

  function toggleNameplate(idx: number) {
    const on = value[idx].role !== "nameplate";
    onChange(value.map((img, i) => ({ ...img, role: i === idx ? (on ? "nameplate" : null) : on ? null : img.role })));
  }

  async function moveTo(idx: number, targetId: number) {
    if (!machineId) return;
    const img = value[idx];
    setMoving(img.photoId ?? img.cloudinaryId);
    setError(null);
    const res = await movePhoto(machineId, targetId, img.photoId ?? null, img.cloudinaryId);
    setMoving(null);
    if (!res.ok) {
      setError(res.message ?? "Couldn't move that photo.");
      return;
    }
    // Already saved on both listings; drop it here too.
    onChange(value.filter((_, i) => i !== idx).map((im, i) => ({ ...im, sortOrder: i })));
    const target = moveTargets.find((t) => t.id === targetId);
    toast.success(`Photo moved to "${target?.title ?? "the other listing"}".`);
  }

  function updateAlt(idx: number, altText: string) {
    const next = [...value];
    next[idx] = { ...next[idx], altText };
    onChange(next);
  }

  return (
    <div className="space-y-3">
      {error && (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
      )}
      <div
        className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border bg-muted/20 p-8 transition-colors hover:border-primary/50 hover:bg-primary/5"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); handleFiles(e.dataTransfer.files); }}
      >
        <UploadCloudIcon className="size-8 text-muted-foreground" />
        <div className="text-center">
          <p className="text-sm font-medium text-foreground">
            {progress ?? "Drag photos here or click to select"}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">JPG, PNG, or WebP · Max 10 MB each</p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
          disabled={!!progress}
        />
      </div>

      {value.length > 0 && (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
          {value.map((img, i) => (
            <div key={img.photoId ?? `${img.cloudinaryId}-${i}`} className="group relative space-y-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`https://res.cloudinary.com/${cloudName}/image/upload/w_200,h_150,c_fill,f_auto/${img.cloudinaryId}`}
                alt={img.altText}
                className="h-24 w-full rounded-md object-cover"
              />
              <button
                type="button"
                onClick={() => remove(i)}
                className="absolute top-1 right-1 hidden rounded-full bg-destructive p-0.5 text-destructive-foreground group-hover:flex"
              >
                <XIcon className="size-3" />
              </button>
              <input
                type="text"
                placeholder="Alt text"
                value={img.altText}
                onChange={(e) => updateAlt(i, e.target.value)}
                className="w-full rounded border border-input bg-transparent px-1.5 py-1 text-xs outline-none focus:ring-1 focus:ring-ring"
              />
              {i === 0 && img.role !== "nameplate" && (
                <Badge className="absolute top-1 left-1" variant="default">
                  Primary
                </Badge>
              )}
              {img.role === "nameplate" && (
                <Badge className="absolute top-1 left-1" variant="secondary">
                  Nameplate
                </Badge>
              )}
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => toggleNameplate(i)}
                  className="text-left text-[11px] font-semibold text-primary hover:text-foreground"
                >
                  {img.role === "nameplate" ? "Not the nameplate" : "Make this the nameplate"}
                </button>
                {machineId && moveTargets.length > 0 && (
                  <select
                    aria-label="Move to another listing"
                    value=""
                    disabled={moving === (img.photoId ?? img.cloudinaryId)}
                    onChange={(e) => e.target.value && moveTo(i, Number(e.target.value))}
                    className="w-full rounded border border-input bg-transparent px-1 py-1 text-[11px]"
                  >
                    <option value="">
                      {moving === (img.photoId ?? img.cloudinaryId) ? "Moving…" : "Move to another listing…"}
                    </option>
                    {moveTargets.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
