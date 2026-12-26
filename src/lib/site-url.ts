/**
 * The live site's address. Links meant for buyers (copied from the admin,
 * put in emails) always point here, never at the admin or at a preview
 * deployment, whichever server builds them.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.cpwireequipment.com").replace(/\/$/, "");

/** The public page a buyer sees for one listing. */
export function publicListingUrl(slug: string): string {
  return `${SITE_URL}/inventory/${encodeURIComponent(slug)}`;
}
