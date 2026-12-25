import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { MachineImage } from "@/types";

export const dynamic = "force-dynamic";

/** A draft as the phone's "Add photos to a draft" list shows it. */
export type DraftChoice = {
  id: number;
  title: string;
  manufacturer: string;
  model: string | null;
  serialNumber: string | null;
  photos: number;
  hasNameplate: boolean;
  /** Cover photo's Cloudinary id, for the small picture in the list. */
  cover: string | null;
  dateListed: string;
  updatedAt: string;
};

/** Every draft listing, newest change first, for the phone to pick one and shoot onto it. */
export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Signed out" }, { status: 401 });

  const rows = await prisma.machine.findMany({
    where: { status: "DRAFT" },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      title: true,
      manufacturer: true,
      model: true,
      serialNumber: true,
      images: true,
      dateListed: true,
      updatedAt: true,
    },
  });

  const drafts: DraftChoice[] = rows.map((m) => {
    const images = [...((m.images as MachineImage[] | null) ?? [])].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    const cover = images.find((i) => i.primary) ?? images.find((i) => i.role !== "nameplate") ?? images[0];
    return {
      id: m.id,
      title: m.title,
      manufacturer: m.manufacturer,
      model: m.model,
      serialNumber: m.serialNumber,
      photos: images.length,
      hasNameplate: images.some((i) => i.role === "nameplate"),
      cover: cover?.cloudinaryId ?? null,
      dateListed: m.dateListed.toISOString(),
      updatedAt: m.updatedAt.toISOString(),
    };
  });

  return NextResponse.json({ drafts }, { headers: { "Cache-Control": "no-store" } });
}
