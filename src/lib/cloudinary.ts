/**
 * Shape of every listing photo on the site (cards, gallery, thumbnails),
 * width over height. The phone capture app frames shots with this too, so
 * change it here and both move together.
 */
export const PHOTO_ASPECT = { w: 4, h: 3 } as const;
export const PHOTO_ASPECT_CSS = `${PHOTO_ASPECT.w} / ${PHOTO_ASPECT.h}`;
/** Height that keeps PHOTO_ASPECT for a given width. */
export const aspectHeight = (width: number) => Math.round((width * PHOTO_ASPECT.h) / PHOTO_ASPECT.w);

export function cloudinaryUrl(
  publicId: string,
  opts: { width?: number; height?: number; crop?: string } = {}
): string {
  const transforms = [
    opts.width ? `w_${opts.width}` : "",
    opts.height ? `h_${opts.height}` : "",
    opts.crop ? `c_${opts.crop}` : "c_fill",
    "f_auto",
    "q_auto",
  ]
    .filter(Boolean)
    .join(",");

  return `https://res.cloudinary.com/${process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME}/image/upload/${transforms}/${publicId}`;
}
