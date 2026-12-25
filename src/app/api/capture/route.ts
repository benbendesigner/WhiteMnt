import { NextResponse } from "next/server";
import { v2 as cloudinary } from "cloudinary";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Prisma, type Machine } from "@/generated/prisma/client";
import { uniqueSlug } from "@/lib/slugify";
import { CAPTURE_ID, captureTitle, orderAddedImages, orderCaptureImages } from "@/lib/capture";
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
 *
 * With targetId, the photos go onto a draft that already exists (Dad picked
 * it on the phone). Any photo that arrives after that listing stopped being a
 * draft (published, sold or deleted) goes to a new draft instead, so nothing
 * appears on the live site unreviewed and no photo is lost.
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
  const rawTarget = Number(form.get("targetId"));
  const targetId = Number.isInteger(rawTarget) && rawTarget > 0 ? rawTarget : null;
  const file = form.get("file");

  // A note typed after the photos went: no photo, just the note.
  if (CAPTURE_ID.test(captureId) && !photoId && note && !file) {
    const found = await findOrCreateDraft(captureId, takenAt, note, targetId, null);
    const { machine } = found;
    if (found.added) {
      await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Machine" WHERE id = ${machine.id} FOR UPDATE`;
        const fresh = await tx.machine.findUniqueOrThrow({ where: { id: machine.id } });
        const images = withNote((fresh.images as StoredImage[] | null) ?? [], captureId, note);
        await tx.machine.update({ where: { id: machine.id }, data: { images: images as unknown as Prisma.InputJsonValue } });
      });
    } else if (!machine.description) {
      await prisma.machine.update({ where: { id: machine.id }, data: { description: `${PHONE_NOTE_PREFIX} ${note}` } });
    }
    revalidatePath("/admin", "layout");
    return NextResponse.json(reply(found));
  }

  if (!CAPTURE_ID.test(captureId) || !CAPTURE_ID.test(photoId) || !Number.isInteger(shot) || shot < 0) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  if (!file || typeof file === "string") {
    return NextResponse.json({ error: "No photo in the request" }, { status: 400 });
  }

  const found = await findOrCreateDraft(captureId, takenAt, note, targetId, photoId);
  const { machine } = found;
  const images = (machine.images as StoredImage[] | null) ?? [];
  if (images.some((i) => i.photoId === photoId)) {
    return NextResponse.json({ ...reply(found), repeat: true });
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
  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Machine" WHERE id = ${machine.id} FOR UPDATE`;
    const fresh = await tx.machine.findUnique({ where: { id: machine.id } });
    // Published or deleted in the moment since it was looked up: the phone
    // tries again, and that try goes to a new draft.
    if (!fresh || (found.added && fresh.status !== "DRAFT")) return "changed";
    const current = (fresh.images as StoredImage[] | null) ?? [];
    if (current.some((i) => i.photoId === photoId)) return fresh;
    if (found.added) {
      // An existing draft: leave its description alone and keep the note with the photos.
      const entry: StoredImage = { cloudinaryId, altText: "", role, photoId, shot, capture: captureId };
      const next = orderAddedImages(withNote([...current, entry], captureId, note), captureId);
      return tx.machine.update({ where: { id: machine.id }, data: { images: next as unknown as Prisma.InputJsonValue } });
    }
    const next = orderCaptureImages([...current, { cloudinaryId, altText: "", role, photoId, shot }]);
    return tx.machine.update({
      where: { id: machine.id },
      data: {
        images: next as unknown as Prisma.InputJsonValue,
        ...(note && !fresh.description ? { description: `${PHONE_NOTE_PREFIX} ${note}` } : {}),
      },
    });
  });

  if (result === "changed") {
    return NextResponse.json({ error: "That draft just changed. Trying again." }, { status: 409 });
  }

  revalidatePath("/admin", "layout");
  return NextResponse.json(reply(found));
}

type Found = {
  machine: Machine;
  /** The photos go onto a draft that existed before this capture. */
  added: boolean;
  /** Why the photos went to a new draft instead of the one picked on the phone. */
  rerouted?: "published" | "sold" | "deleted";
};

const reply = (f: Found) => ({
  saved: true,
  machineId: f.machine.id,
  title: f.machine.title,
  ...(f.rerouted ? { rerouted: f.rerouted } : {}),
});

/** Keep the phone note on the first of this capture's photos, and only there. */
function withNote(images: StoredImage[], captureId: string, note: string): StoredImage[] {
  if (!note) return images;
  const mine = images.filter((i) => i.capture === captureId).sort((a, b) => (a.shot ?? 0) - (b.shot ?? 0));
  if (!mine.length) return images;
  const first = mine[0];
  return images.map((i) =>
    i === first ? { ...i, note } : i.capture === captureId && i.note ? { ...i, note: null } : i
  );
}

async function findOrCreateDraft(
  captureId: string,
  takenAt: Date,
  note: string,
  targetId: number | null,
  photoId: string | null
): Promise<Found> {
  // One machine at a time per capture id: a retry that arrives while the
  // first request is still running waits here, then finds the same draft.
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${captureId}))`;
    const existing = await tx.machine.findFirst({ where: { captureId } });

    let title = captureTitle(takenAt);
    let rerouted: Found["rerouted"];
    if (targetId) {
      const target = await tx.machine.findUnique({ where: { id: targetId } });
      const onTarget = (target?.images as StoredImage[] | null) ?? [];
      if (target && target.status === "DRAFT") return { machine: target, added: true };
      // Not a draft any more, so nothing new goes onto it. A repeat of a photo
      // that already reached it is answered from there, so a retry never
      // copies it to the new draft.
      if (target && photoId && onTarget.some((i) => i.photoId === photoId)) return { machine: target, added: true };
      // Everything else goes to the one new draft for this capture. A late
      // note follows the photos to the new draft, or stays with them on the
      // old one if none went to a new draft.
      if (existing) return { machine: existing, added: false, rerouted: rerouteReason(existing) };
      if (target && !photoId && onTarget.some((i) => i.capture === captureId)) return { machine: target, added: true };
      rerouted = !target ? "deleted" : target.status === "SOLD" ? "sold" : "published";
      title = `Phone photos for ${target ? target.title : `deleted draft #${targetId}`}`.slice(0, 200);
    } else if (existing) {
      return { machine: existing, added: false };
    }
    const slug = await uniqueSlug(title, async (s) => !!(await tx.machine.findUnique({ where: { slug: s } })));
    const machine = await tx.machine.create({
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
    return { machine, added: false, rerouted };
  });
}

/** A new draft made for a capture that was meant for another listing says why in its title. */
function rerouteReason(m: Machine): Found["rerouted"] {
  return m.title.startsWith("Phone photos for deleted draft") ? "deleted" : "published";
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
