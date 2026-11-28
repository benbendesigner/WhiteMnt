"use client";

import { useActionState } from "react";
import { submitContactInquiry, type ContactState } from "@/actions/contact";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { CheckCircleIcon } from "lucide-react";

interface Props {
  machineId: number;
  machineName: string;
}

const initial: ContactState = { success: false };

/** The short quote form shown in the listing page's Request quote window. */
export default function ContactCTA({ machineId, machineName }: Props) {
  const [state, action, pending] = useActionState(submitContactInquiry, initial);

  if (state.success) {
    return (
      <div className="py-6 text-center">
        <CheckCircleIcon className="mx-auto size-10 text-primary" />
        <p className="mt-3 text-lg font-semibold text-foreground">Request sent</p>
        <p className="mt-1 text-sm text-muted-foreground">
          We&apos;ll get back to you about the {machineName} shortly.
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="mt-5 space-y-3">
      {state.message && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {state.message}
        </p>
      )}
      <input type="hidden" name="machineId" value={machineId} />
      <input type="hidden" name="machineName" value={machineName} />

      <Input
        label="Name"
        id="quote-name"
        name="name"
        required
        autoComplete="name"
        placeholder="Your name"
        error={state.errors?.name?.[0]}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          label="Email"
          id="quote-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="you@example.com"
          error={state.errors?.email?.[0]}
        />
        <Input
          label="Phone (optional)"
          id="quote-phone"
          name="phone"
          type="tel"
          autoComplete="tel"
          placeholder="(555) 123-4567"
        />
      </div>
      <Textarea
        label="Message"
        id="quote-message"
        name="message"
        rows={3}
        required
        defaultValue={`Hi, I'm interested in the ${machineName}. `}
        error={state.errors?.message?.[0]}
      />

      <Button type="submit" disabled={pending} className="h-11 w-full">
        {pending ? "Sending..." : "Send request"}
      </Button>
    </form>
  );
}
