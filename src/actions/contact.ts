"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getResend, CONTACT_EMAIL, CONTACT_FROM } from "@/lib/resend";
import { auth } from "@/lib/auth";

async function requireAdmin() {
  const session = await auth();
  if (!session?.user) throw new Error("Unauthorized");
}

export async function deleteInquiry(id: number) {
  await requireAdmin();
  await prisma.contactInquiry.delete({ where: { id } });
  revalidatePath("/admin/inquiries");
}

export async function setInquiryRead(id: number, read: boolean) {
  await requireAdmin();
  await prisma.contactInquiry.update({ where: { id }, data: { read } });
  revalidatePath("/admin", "layout");
}

/** Send the daily summary email now, from the admin Today page. */
export async function sendSummaryNow(): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  const { sendDailySummary } = await import("@/lib/daily-summary");
  const r = await sendDailySummary();
  return r.sent
    ? { ok: true, message: `Sent to ${(r.to ?? []).join(", ")}` }
    : { ok: false, message: `Not sent: ${r.reason}` };
}

export async function markAllInquiriesRead() {
  await requireAdmin();
  await prisma.contactInquiry.updateMany({ where: { read: false }, data: { read: true } });
  revalidatePath("/admin", "layout");
}

const schema = z.object({
  machineId: z.coerce.number().optional(),
  machineName: z.string().optional(),
  name: z.string().min(1, "Name is required"),
  email: z.string().email("Valid email required"),
  phone: z.string().optional(),
  message: z.string().min(10, "Message must be at least 10 characters"),
});

export type ContactState = {
  success: boolean;
  errors?: Record<string, string[]>;
  message?: string;
};

export async function submitContactInquiry(
  _prev: ContactState,
  formData: FormData
): Promise<ContactState> {
  const raw = Object.fromEntries(formData.entries());
  const parsed = schema.safeParse(raw);

  if (!parsed.success) {
    return { success: false, errors: parsed.error.flatten().fieldErrors };
  }

  const data = parsed.data;

  try {
    await prisma.contactInquiry.create({ data });
  } catch (err) {
    console.error("submitContactInquiry error:", err);
    return { success: false, message: "Failed to send your message. Please try again." };
  }

  const resend = getResend();
  try {
    if (!resend) {
      console.warn("submitContactInquiry: RESEND_API_KEY is not set, no email sent");
    }
    const result = await resend?.emails.send({
      from: CONTACT_FROM,
      to: CONTACT_EMAIL,
      // Hitting Reply in the inbox goes straight to the buyer.
      replyTo: data.email,
      subject: data.machineName
        ? `Inquiry about: ${data.machineName}`
        : "New contact inquiry",
      text: [
        `From: ${data.name} <${data.email}>`,
        data.phone ? `Phone: ${data.phone}` : "",
        data.machineName ? `Re: ${data.machineName}` : "",
        "",
        data.message,
      ]
        .filter(Boolean)
        .join("\n"),
    });
    if (result?.error) {
      console.error("submitContactInquiry email error:", result.error);
    }
  } catch (err) {
    // Email failure is non-fatal — inquiry is persisted in DB
    console.error("submitContactInquiry email error:", err);
  }

  return { success: true, message: "Your message has been sent!" };
}
