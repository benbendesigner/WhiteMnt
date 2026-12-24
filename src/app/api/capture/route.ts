import { NextResponse } from "next/server";
import { v2 as cloudinary } from "cloudinary";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@/generated/prisma/client";
import { uniqueSlug } from "@/lib/slugify";
import { CAPTURE_ID, captureTitle, orderCaptureImages } from "@/lib/capture";
import type { MachineImage } from "@/types";
import { PHONE_NOTE_PREFIX } from "@/lib/listing-publish";

cloudinary.config({
  cloud_name: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

/** Local testing only: skip Cloudinary so test photos never reach the real account. */
const STUB_UPLOADS = process.env.CAPTURE_STUB_UPLOADS === "1" && process.env.VERCEL_ENV !== "production";

type StoredImage = MachineImage & { shot?: number };

// Public sample images on Cloudinary's "demo" cloud, used as stand-ins locally.
const STUB_IDS = ["sample", "cld-sample", "cld-sample-2", "cld-sample-3", "cld-sample-4", "cld-sample-5"];

/**
 * One photo from the phone capture app. Saves it on its machine's draft and
 * replies "saved" only once it's on the listing, so the phone knows it can
 * delete its copy. Safe to repeat: the draft is found by the machine's
 * capture id and a photo id already on it is skipped.
 */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Signed out" }, { status: 401 });

  const form = await req.formData();
  const captureId = String(form.get("captureId") ?? "");
  const photoId = String(form.get("photoId") ?? "");
  const shot = Number(form.get("index"));
  const role = form.get("role") === "nameplate" ? "nameplate" : null;
  const note = String(form.get("note") ?? "").trim().slice(0, 500);
  const takenAt = new Date(Number(form.get("takenAt")) || Date.now());
  const file = form.get("file");

  // A note typed after the photos went: no photo, just the note.
  if (CAPTURE_ID.test(captureId) && !photoId && note && !file) {
    const machine = await findOrCreateDraft(captureId, takenAt, note);
    if (!machine.description) {
      await prisma.machine.update({ where: { id: machine.id }, data: { description: `${PHONE_NOTE_PREFIX} ${note}` } });
    }
    return NextResponse.json({ saved: true, machineId: machine.id });
  }

  if (!CAPTURE_ID.test(captureId) || !CAPTURE_ID.test(photoId) || !Number.isInteger(shot) || shot < 0) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  if (!file || typeof file === "string") {
    return NextResponse.json({ error: "No photo in the request" }, { status: 400 });
  }

  const machine = await findOrCreateDraft(captureId, takenAt, note);
  const images = (machine.images as StoredImage[] | null) ?? [];
  if (images.some((i) => i.photoId === photoId)) {
    return NextResponse.json({ saved: true, machineId: machine.id, repeat: true });
  }

  let cloudinaryId: string;
  try {
    cloudinaryId = await upload(file as Blob, photoId);
  } catch (err) {
    console.error("[capture] upload failed:", err);
    return NextResponse.json({ error: "Upload failed" }, { status: 502 });
  }

  // Lock the row and re-read it, so two photos of one machine arriving at
  // once can't overwrite each other's entries.
  const saved = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Machine" WHERE id = ${machine.id} FOR UPDATE`;
    const fresh = await tx.machine.findUniqueOrThrow({ where: { id: machine.id } });
    const current = (fresh.images as StoredImage[] | null) ?? [];
    if (current.some((i) => i.photoId === photoId)) return fresh;
    const next = orderCaptureImages([...current, { cloudinaryId, altText: "", role, photoId, shot }]);
    return tx.machine.update({
      where: { id: machine.id },
      data: {
        images: next as unknown as Prisma.InputJsonValue,
        ...(note && !fresh.description ? { description: `${PHONE_NOTE_PREFIX} ${note}` } : {}),
      },
    });
  });

  revalidatePath("/admin", "layout");
  return NextResponse.json({ saved: true, machineId: saved.id });
}

async function findOrCreateDraft(captureId: string, takenAt: Date, note: string) {
  // One machine at a time per capture id: a retry that arrives while the
  // first request is still running waits here, then finds the same draft.
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${captureId}))`;
    const existing = await tx.machine.findFirst({ where: { captureId } });
    if (existing) return existing;
    const title = captureTitle(takenAt);
    const slug = await uniqueSlug(title, async (s) => !!(await tx.machine.findUnique({ where: { slug: s } })));
    return tx.machine.create({
      data: {
        captureId,
        title,
        slug,
        manufacturer: "",
        category: "",
        description: note ? `${PHONE_NOTE_PREFIX} ${note}` : "",
        status: "DRAFT",
        images: [],
      },
    });
  });
}

async function upload(file: Blob, photoId: string): Promise<string> {
  if (STUB_UPLOADS) return STUB_IDS[parseInt(photoId.slice(0, 2), 16) % STUB_IDS.length];
  if (!process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
    throw new Error("Missing Cloudinary credentials");
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  // public_id = photo id, and no overwrite: a repeat upload returns the same image.
  const res = await new Promise<{ public_id: string }>((resolve, reject) => {
    cloudinary.uploader
      .upload_stream({ folder: "equipment", public_id: `capture-${photoId}`, overwrite: false }, (err, r) => {
        if (err || !r) reject(err ?? new Error("Upload failed"));
        else resolve(r);
      })
      .end(buffer);
  });
  return res.public_id;
}
