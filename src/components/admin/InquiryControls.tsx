"use client";

import { useTransition } from "react";
import { CheckIcon, MailIcon, RotateCcwIcon } from "lucide-react";
import { markAllInquiriesRead, setInquiryRead } from "@/actions/contact";
import { Button } from "@/components/ui/Button";

export function ReadToggle({ id, read }: { id: number; read: boolean }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="ghost"
      size="xs"
      disabled={pending}
      onClick={() => startTransition(() => setInquiryRead(id, !read))}
      className="text-muted-foreground hover:text-foreground"
    >
      {read ? <RotateCcwIcon className="mr-1 size-3" /> : <CheckIcon className="mr-1 size-3" />}
      {read ? "Mark unread" : "Mark read"}
    </Button>
  );
}

/** Opens the visitor's email in the admin's mail app, and marks the inquiry read. */
export function ReplyButton({
  id,
  read,
  email,
  subject,
}: {
  id: number;
  read: boolean;
  email: string;
  subject: string;
}) {
  const [, startTransition] = useTransition();
  return (
    <Button
      size="xs"
      render={<a href={`mailto:${email}?subject=${encodeURIComponent(subject)}`} />}
      onClick={() => {
        if (!read) startTransition(() => setInquiryRead(id, true));
      }}
    >
      <MailIcon className="mr-1 size-3" />
      Reply
    </Button>
  );
}

export function MarkAllRead() {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={() => startTransition(() => markAllInquiriesRead())}
    >
      <CheckIcon className="mr-1 size-3.5" />
      Mark all read
    </Button>
  );
}
