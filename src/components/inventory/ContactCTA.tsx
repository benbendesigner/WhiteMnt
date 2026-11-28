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

export default function ContactCTA({ machineId, machineName }: Props) {
  const [state, action, pending] = useActionState(submitContactInquiry, initial);

  if (state.success) {
    return (
      <div className="rounded-xl border border-border bg-muted/30 p-8 text-center">
        <CheckCircleIcon className="mx-auto size-10 text-primary" />
        <p className="mt-3 text-lg font-semibold text-foreground">Message sent!</p>
        <p className="mt-1 text-sm text-muted-foreground">
          We&apos;ll get back to you about the {machineName} shortly.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border bg-card p-5 ring-1 ring-foreground/5 sm:p-6">
      <h2 className="text-lg font-semibold text-foreground">Request a quote</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Tell us where it ships and we&apos;ll quote it with freight.
      </p>

      <form action={action} className="mt-4 space-y-3">
        {state.message && (
          <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {state.message}
          </p>
        )}
        <input type="hidden" name="machineId" value={machineId} />
        <input type="hidden" name="machineName" value={machineName} />

        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="Name"
            id="name"
            name="name"
            required
            autoComplete="name"
            placeholder="Your name"
            error={state.errors?.name?.[0]}
          />
          <Input
            label="Company"
            id="company"
            name="company"
            autoComplete="organization"
            placeholder="Company name"
            error={state.errors?.company?.[0]}
          />
          <Input
            label="Email"
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
            error={state.errors?.email?.[0]}
          />
          <Input
            label="Phone (optional)"
            id="phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            placeholder="(555) 123-4567"
          />
          <Input
            label="Ship to (ZIP or country)"
            id="shipTo"
            name="shipTo"
            required
            autoComplete="postal-code"
            placeholder="e.g. 13502 or Mexico"
            error={state.errors?.shipTo?.[0]}
          />
          <Input
            label="Quantity (optional)"
            id="quantity"
            name="quantity"
            inputMode="numeric"
            placeholder="1"
            error={state.errors?.quantity?.[0]}
          />
        </div>

        <Textarea
          label="Message"
          id="message"
          name="message"
          rows={3}
          required
          defaultValue={`Hi, I'm interested in the ${machineName}. `}
          error={state.errors?.message?.[0]}
        />

        <Button type="submit" disabled={pending} className="w-full">
          {pending ? "Sending..." : "Request quote"}
        </Button>
      </form>
    </div>
  );
}
