import Link from "next/link";
import { XIcon } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/utils";
import DeleteInquiryButton from "@/components/admin/DeleteInquiryButton";
import { MarkAllRead, ReadToggle, ReplyButton } from "@/components/admin/InquiryControls";

type View = "all" | "unread";

export default async function InquiriesPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const sp = await searchParams;
  const view: View = sp.view === "unread" ? "unread" : "all";
  const machineId = Number(sp.machine) || null;

  const [inquiries, unreadTotal, machine] = await Promise.all([
    prisma.contactInquiry.findMany({
      where: {
        ...(view === "unread" && { read: false }),
        ...(machineId && { machineId }),
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    prisma.contactInquiry.count({ where: { read: false } }),
    machineId
      ? prisma.machine.findUnique({ where: { id: machineId }, select: { id: true, title: true } })
      : null,
  ]);

  const href = (next: { view?: View; machine?: number | null }) => {
    const p = new URLSearchParams();
    const v = next.view ?? view;
    const m = next.machine === undefined ? machineId : next.machine;
    if (v === "unread") p.set("view", "unread");
    if (m) p.set("machine", String(m));
    const s = p.toString();
    return `/admin/inquiries${s ? `?${s}` : ""}`;
  };

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-bold tracking-tight text-foreground">Inquiries</h1>
          {unreadTotal > 0 && <Badge variant="destructive">{unreadTotal} unread</Badge>}
        </div>
        {unreadTotal > 0 && <MarkAllRead />}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-border bg-background p-0.5 text-sm">
          {(["all", "unread"] as const).map((v) => (
            <Link
              key={v}
              href={href({ view: v })}
              className={cn(
                "rounded-md px-3 py-1 font-medium transition-colors",
                view === v ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {v === "all" ? "All" : `Unread${unreadTotal ? ` (${unreadTotal})` : ""}`}
            </Link>
          ))}
        </div>
        {machineId && (
          <Link
            href={href({ machine: null })}
            className="flex items-center gap-1.5 rounded-full border border-border bg-background py-1 pr-2 pl-3 text-sm text-foreground hover:border-foreground/40"
          >
            <span className="max-w-[320px] truncate">Re: {machine?.title ?? `listing #${machineId}`}</span>
            <XIcon className="size-3.5 text-muted-foreground" aria-label="Show all listings" />
          </Link>
        )}
      </div>

      {inquiries.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border bg-background px-4 py-10 text-center text-sm text-muted-foreground">
          {view === "unread" ? "You're all caught up." : "No inquiries yet."}
        </p>
      ) : (
        <div className="space-y-3">
          {inquiries.map((inq) => (
            <div
              key={inq.id}
              className={cn(
                "rounded-lg border p-4",
                inq.read ? "border-border bg-card" : "border-primary/30 bg-primary/5"
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 font-semibold text-foreground">
                    {!inq.read && <span className="size-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
                    {inq.name}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    <a href={`mailto:${inq.email}`} className="transition-colors hover:text-primary">
                      {inq.email}
                    </a>
                    {inq.phone && (
                      <>
                        {" · "}
                        <a href={`tel:${inq.phone}`} className="transition-colors hover:text-primary">
                          {inq.phone}
                        </a>
                      </>
                    )}
                  </p>
                  {inq.machineName && (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Re:{" "}
                      {inq.machineId ? (
                        <Link href={`/admin/machines/${inq.machineId}`} className="underline-offset-2 hover:text-primary hover:underline">
                          {inq.machineName}
                        </Link>
                      ) : (
                        inq.machineName
                      )}
                    </p>
                  )}
                </div>
                <p className="whitespace-nowrap text-xs text-muted-foreground">
                  {new Date(inq.createdAt).toLocaleDateString()}
                </p>
              </div>
              <p className="mt-2 whitespace-pre-line text-sm text-foreground/80">{inq.message}</p>
              <div className="mt-3 flex items-center gap-1">
                <ReplyButton
                  id={inq.id}
                  read={inq.read}
                  email={inq.email}
                  subject={inq.machineName ? `Re: ${inq.machineName}` : "Your inquiry to Commission Partners"}
                />
                <ReadToggle id={inq.id} read={inq.read} />
                <div className="ml-auto">
                  <DeleteInquiryButton id={inq.id} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
