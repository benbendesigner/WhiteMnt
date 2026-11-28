import { Resend } from "resend";
import { SITE_NAME } from "@/lib/constants";

let _resend: Resend | null = null;
export function getResend(): Resend | null {
  if (!process.env.RESEND_API_KEY) return null;
  return (_resend ??= new Resend(process.env.RESEND_API_KEY));
}

export const CONTACT_EMAIL = process.env.CONTACT_EMAIL_TO ?? "whitemtnrep@gmail.com";

/**
 * Sender address. resend.dev only delivers to the Resend account owner's own
 * address, so set RESEND_FROM to an address on a domain verified in Resend
 * (e.g. "Commission Partners <quotes@cpwireequipment.com>").
 */
export const CONTACT_FROM = process.env.RESEND_FROM ?? `${SITE_NAME} <noreply@resend.dev>`;
